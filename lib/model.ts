// Category-relative token radar (model radar-cat-2).
//
// DIFFERENT FROM THE TOP 10: the convergent top-10 formula is one global
// TVL size-curve x token odds, fitted and held-out tested. This entry does
// NOT use one global curve. It prices each protocol against the traded
// peers in its OWN category, and it prints its token odds as a calibration
// table instead of a black-box AUC.
//
//   category multiple, per category, from the traded peers' mcap/TVL:
//     * 3+ peers: the median of the peers, capped at 0.35x. The cap sits
//       just above the highest large-sample non-bridge category median
//       (Dexs 0.342x): above it a token would be worth more than a third
//       of the assets its protocol merely holds or routes, which the
//       snapshot's own large categories do not support.
//     * 1-2 peers: the median is NOT trusted on its own. A single peer
//       whose ratio is above 1.0x (a token trading above its TVL) is
//       dropped as non-comparable for a vault/curator token. The rest is
//       shrunk toward the global median with 3 pseudo-counts:
//       (n x category + 3 x global) / (n + 3), then a 15% haircut for
//       thin evidence. Example: Risk Curators has 1 traded peer, Api3 at
//       2.97x, which is dropped, so the category is priced off the global
//       median with the thin-evidence haircut instead of off Api3.
//     * 0 usable peers: the global median with a 30% haircut, because a
//       value with no comparable traded peer in its own category is the
//       least certain number on the board.
//     The result is clamped to [0.05, 0.35] and the rule is printed, per
//     row, on the dashboard (see multiple_basis).
//   growth     = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) x 0.5
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4 (age unknown: 365)
//   odds       = smoothed token rate of the protocol's age x momentum band,
//     computed from this snapshot alone: (token_n + 10 x global_rate) /
//     (n + 10), where token = gecko_id or symbol present. It is a discount
//     from the snapshot's own prevalence, NOT a prediction of whether or
//     when a token is issued (the bounty says the board does not predict
//     that). The calibration table, with a held-out error per band, is
//     printed on the dashboard.
//   implied    = max(1, round(tvl_usd x category_multiple x growthMult
//                    x maturityMult x odds))
//
// No protocol name is ever special-cased: the same function scores every
// row. The board covers every watchlist slug, plus pre-token protocols
// below the floor, by TVL. Live-token protocols are kept apart.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_floor: number;
  multiple_cap: number;
  min_peers: number;
  odds_pseudo: number;
  shrink_pseudo: number;
  thin_discount_some: number;
  thin_discount_none: number;
  outlier_ratio: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  multiple_floor: 0.05,
  multiple_cap: 0.35,
  min_peers: 3,
  odds_pseudo: 10,
  shrink_pseudo: 3,
  thin_discount_some: 0.15,
  thin_discount_none: 0.3,
  outlier_ratio: 1.0,
};

export const MODEL_VERSION = 'radar-cat-2';
export const EARLY_ROWS = 160;
export const LIVE_ROWS = 24;

export interface FarmStep { text: string; cost: string; time: string; }
export interface FarmTier {
  hours: number; capital_usd: number; gas_usd: number; verdict: string; action: string;
}
export interface RiskInfo {
  score: number; level: 'low' | 'medium' | 'high' | 'do-not-farm';
  do_not_farm: boolean; flags: string[];
}
export interface Sensitivity {
  tvl_plus20_rank: number; tvl_minus20_rank: number;
  growth_reversed_rank: number; rank_low: number; rank_high: number;
}
export interface CategoryMultiple {
  category: string; multiple: number; peers: number; fallback: boolean;
  usable_peers: number; basis: string;
}
export interface CalibrationCell {
  age_band: string; momentum_band: string; n: number; token_n: number;
  token_rate: number; odds: number; held_out_mae: number | null;
}

export interface BoardRow {
  rank: number; slug: string; name: string; category: string | null;
  chains: string[]; tvl_usd: number; change_7d: number | null;
  mcap_usd: number | null; listed_at: string | null;
  gecko_id: string | null; symbol: string | null;
  token_status: 'pre-token'; age_days: number | null;
  implied_value_usd: number;
  category_multiple: number; category_peers: number; category_fallback: boolean;
  multiple_basis: string;
  token_odds: number; odds_band: string;
  sensitivity: Sensitivity;
  farm_tiers: FarmTier[];
  risk: RiskInfo;
  post_launch_plan: string[];
  model: {
    growth_pct: number; growth_multiplier: number; maturity_multiplier: number;
    age_days: number | null; base_value_usd: number;
  };
  farm_steps: string[];
}

export interface RadarRow extends BoardRow {}
export interface LiveRow {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; mcap_usd: number | null; change_7d: number | null;
}
export interface RadarData {
  as_of: string; source: string; floor_usd: number;
  model: ModelConstants; model_version: string;
  watchlist_size: number; board_size: number; early_size: number; live_size: number;
  global_token_rate: number; global_multiple: number;
  category_multiples: CategoryMultiple[];
  calibration: CalibrationCell[];
  rows: RadarRow[]; live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) { super(message); this.name = 'SnapshotError'; }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function median(vals: number[]): number {
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
export function hasToken(p: SnapshotProtocol): boolean {
  return p.gecko_id !== null || p.symbol !== null;
}
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}
export function ageBand(age: number | null): string {
  if (age === null) return 'unknown';
  if (age < 180) return '<180d';
  if (age < 365) return '180-364d';
  if (age < 730) return '365-729d';
  return '730d+';
}
export function momentumBand(change: number | null): string {
  if (change === null) return 'null';
  if (change < -5) return '<-5%';
  if (change < 5) return '-5..+5%';
  if (change < 20) return '+5..+20%';
  return '>+20%';
}

export interface CategoryTable {
  byCategory: Map<string, CategoryMultiple>;
  globalMultiple: number; globalTokenRate: number;
}
export function categoryTable(snapshot: Snapshot): CategoryTable {
  const peers = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd !== null && p.tvl_usd > 0) {
      const r = p.mcap_usd / p.tvl_usd;
      if (Number.isFinite(r) && r > 0) {
        all.push(r);
        const c = p.category ?? 'Uncategorised';
        if (!peers.has(c)) peers.set(c, []);
        peers.get(c)!.push(r);
      }
    }
  }
  const globalMultiple = Math.min(MODEL.multiple_cap, Math.max(MODEL.multiple_floor, median(all)));
  const globalTokenRate = snapshot.protocols.filter(hasToken).length / snapshot.protocols.length;
  const clampMult = (x: number): number => Math.min(MODEL.multiple_cap, Math.max(MODEL.multiple_floor, x));
  const byCategory = new Map<string, CategoryMultiple>();
  for (const p of snapshot.protocols) {
    const c = p.category ?? 'Uncategorised';
    if (byCategory.has(c)) continue;
    const vals = peers.get(c) ?? [];
    // With 3+ peers the median is robust, so use it (capped). With fewer
    // peers one extreme peer would set the price, so drop peers above
    // 1.0x as non-comparable for a vault/curator token, then shrink what
    // is left toward the global median and discount for thin evidence.
    if (vals.length >= MODEL.min_peers) {
      const raw = median(vals);
      const m = clampMult(raw);
      const adj = raw === m ? '' : `, adjusted to ${m.toFixed(3)}x by the 0.05–${MODEL.multiple_cap.toFixed(2)}x clamp`;
      byCategory.set(c, { category: c, multiple: m, peers: vals.length, fallback: false, usable_peers: vals.length, basis: `${vals.length} peers, median ${raw.toFixed(3)}x${adj}` });
    } else {
      const usable = vals.filter((r) => r <= MODEL.outlier_ratio);
      const dropped = vals.length - usable.length;
      if (usable.length === 0) {
        const m = clampMult(globalMultiple * (1 - MODEL.thin_discount_none));
        byCategory.set(c, { category: c, multiple: m, peers: vals.length, fallback: true, usable_peers: 0, basis: `${vals.length} peer${vals.length === 1 ? '' : 's'}${dropped > 0 ? ` (${dropped} above ${MODEL.outlier_ratio.toFixed(1)}x dropped as non-comparable)` : ''}, no usable peer: global ${globalMultiple.toFixed(3)}x with a ${Math.round(MODEL.thin_discount_none * 100)}% thin-evidence discount` });
      } else {
        const raw = median(usable);
        const cat = clampMult(raw);
        const blended = (usable.length * cat + MODEL.shrink_pseudo * globalMultiple) / (usable.length + MODEL.shrink_pseudo);
        const m = clampMult(blended * (1 - MODEL.thin_discount_some));
        const adj = raw === cat ? '' : ` (floored to ${cat.toFixed(3)}x)`;
        byCategory.set(c, { category: c, multiple: m, peers: vals.length, fallback: true, usable_peers: usable.length, basis: `${usable.length} usable peer${usable.length === 1 ? '' : 's'} at ${raw.toFixed(3)}x${adj}${dropped > 0 ? `, ${dropped} above ${MODEL.outlier_ratio.toFixed(1)}x dropped` : ''}, shrunk toward global ${globalMultiple.toFixed(3)}x with ${MODEL.shrink_pseudo} pseudo-counts, ${Math.round(MODEL.thin_discount_some * 100)}% thin-evidence discount` });
      }
    }
  }
  return { byCategory, globalMultiple, globalTokenRate };
}

export function calibrationTable(snapshot: Snapshot, globalRate: number): CalibrationCell[] {
  type Cell = { n: number; token: number; foldA: [number, number]; foldB: [number, number] };
  const cells = new Map<string, Cell>();
  const key = (p: SnapshotProtocol): string => `${ageBand(ageDays(snapshot.as_of, p.listed_at))}|${momentumBand(p.change_7d)}`;
  for (const p of snapshot.protocols) {
    const k = key(p);
    if (!cells.has(k)) cells.set(k, { n: 0, token: 0, foldA: [0, 0], foldB: [0, 0] });
    const c = cells.get(k)!;
    c.n++; if (hasToken(p)) c.token++;
    // held-out split: even/odd sum of slug char codes
    const h = [...p.slug].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 2;
    const f = h === 0 ? c.foldA : c.foldB;
    f[1]++; if (hasToken(p)) f[0]++;
  }
  const out: CalibrationCell[] = [];
  for (const [k, c] of [...cells.entries()].sort()) {
    const [age, mom] = k.split('|');
    const rate = c.n ? c.token / c.n : 0;
    const odds = (c.token + MODEL.odds_pseudo * globalRate) / (c.n + MODEL.odds_pseudo);
    let mae: number | null = null;
    const [ta, na] = c.foldA; const [tb, nb] = c.foldB;
    if (na >= 3 && nb >= 3) {
      const ra = ta / na; const rb = tb / nb;
      mae = round4((Math.abs(ra - rb) + Math.abs(rb - ra)) / 2);
    }
    out.push({ age_band: age!, momentum_band: mom!, n: c.n, token_n: c.token, token_rate: round4(rate), odds: round4(Math.min(0.9, Math.max(0.05, odds))), held_out_mae: mae });
  }
  return out;
}
export function oddsFor(snapshot: Snapshot, cal: CalibrationCell[], p: SnapshotProtocol, globalRate: number): { odds: number; band: string } {
  const band = `${ageBand(ageDays(snapshot.as_of, p.listed_at))} / ${momentumBand(p.change_7d)}`;
  const cell = cal.find((c) => `${c.age_band} / ${c.momentum_band}` === band);
  if (cell) return { odds: cell.odds, band };
  return { odds: (MODEL.odds_pseudo * globalRate) / MODEL.odds_pseudo, band };
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}
export function farmSteps(p: SnapshotProtocol, age: number | null, tiers: FarmTier[]): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const t1 = tiers[0]!; const t2 = tiers[1]!; const t3 = tiers[2]!;
  return [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: `Pick a time budget first: 1 hour ($${t1.capital_usd}), 5 hours ($${t2.capital_usd}) or 20 hours ($${t3.capital_usd}); the tier table in the detail view shows which fits you.`, cost: 'nothing to choose', time: '2 minutes' },
    { text: action, cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`, time: '15 minutes to set up' },
    { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
  ];
}
export function farmTiers(p: SnapshotProtocol, implied: number): FarmTier[] {
  const capital = capitalFor(p);
  const chain = chainOf(p);
  const action = actionFor(p, capital, chain);
  const ratio = implied / Math.max(1, capital);
  const verdict = (h: number): string => {
    if (ratio >= 2000) return h === 1 ? 'Good first look' : h === 5 ? 'Best balance of time and value' : 'Worth it if you have the time';
    if (ratio >= 500) return h === 1 ? 'Good first look' : h === 5 ? 'Best balance of time and value' : 'Only if you already farm here';
    return h === 1 ? 'Only a first look' : h === 5 ? 'Small position only' : 'Skip the 20-hour tier';
  };
  // Flat reader budgets on every row, as approved: 1h $50 / $3 gas,
  // 5h $150 / $10, 20h $300 / $25. The farm steps' suggested position
  // size still scales with the protocol's TVL (capitalFor); the tiers
  // are what the reader chooses to spend, so they do not move with it.
  return [
    { hours: 1, capital_usd: 50, gas_usd: 3, verdict: verdict(1), action },
    { hours: 5, capital_usd: 150, gas_usd: 10, verdict: verdict(5), action },
    { hours: 20, capital_usd: 300, gas_usd: 25, verdict: verdict(20), action },
  ];
}
export function riskFor(p: SnapshotProtocol, age: number | null): RiskInfo {
  const flags: string[] = [];
  let score = 0;
  if (p.chains.length <= 1) { score += 25; flags.push('Single-chain: all TVL sits on one chain'); }
  else if (p.chains.length <= 2) { score += 10; flags.push('Only two chains'); }
  const ch = p.change_7d;
  if (ch !== null && ch <= -50) { score += 70; flags.push(`TVL cliff: ${ch.toFixed(1)}% in 7 days — severe, more than half the TVL gone in a week`); }
  else if (ch !== null && ch <= -30) { score += 45; flags.push(`TVL cliff: ${ch.toFixed(1)}% in 7 days`); }
  else if (ch !== null && ch <= -15) { score += 30; flags.push(`TVL cliff: ${ch.toFixed(1)}% in 7 days`); }
  const name = p.name.toLowerCase();
  if (/\bwrapped\b|\bstaked\b|\bstaking\b|\blst(s)?\b/.test(name)) { score += 35; flags.push('Name flags a wrapped/staked product'); }
  const cat = p.category ?? '';
  // The house watchlist rule names Bridge, Canonical Bridge, Liquid
  // Staking, Liquid Restaking, Restaked BTC and CEX. This strip adds the
  // two staking categories the house list leaves out: a Restaking or
  // Staking Pool protocol is a staked product by definition, so it is
  // flagged the same way instead of slipping through at medium risk.
  if (['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX', 'Restaking', 'Staking Pool'].includes(cat)) { score += 35; flags.push(`Category ${cat} is usually a wrapped/staked product`); }
  if (age !== null && age < 90 && ch !== null && ch > 20) { score += 10; flags.push('Very young and fast-growing: hype risk'); }
  if (age === null) { score += 5; flags.push('Age unknown: listed_at not reported'); }
  score = Math.min(100, score);
  const level: RiskInfo['level'] = score >= 70 ? 'do-not-farm' : score >= 45 ? 'high' : score >= 25 ? 'medium' : 'low';
  return { score, level, do_not_farm: level === 'do-not-farm', flags };
}
export function postLaunchPlan(p: SnapshotProtocol, implied: number): string[] {
  const usd = (f: number): string => `$${Math.round(implied * f).toLocaleString('en-US')}`;
  return [
    `Sell 25% at listing (${usd(0.25)} of the implied value) and keep the rest: this is this entry's own plan, not a prediction that a token will launch.`,
    `Sell another 25% after 30 days only if TVL is still within 20% of ${p.name}'s snapshot TVL; otherwise hold and re-check the risk strip.`,
    `Sell 25% after 90 days on a vesting or unlock date, or sooner if the token falls 50% from its listing price.`,
    `Hold the last 25% for a year as the long-term position, and stop farming new capital once the token trades.`,
  ];
}

export interface Scored { p: SnapshotProtocol; implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null; cat: CategoryMultiple; odds: number; band: string; base: number; }
function scoreOneReal(p: SnapshotProtocol, asOf: string, table: CategoryTable, cal: CalibrationCell[], tvlMult: number, growthOverride: number | null): Scored {
  const age = ageDays(asOf, p.listed_at);
  const cat = table.byCategory.get(p.category ?? 'Uncategorised') ?? { category: p.category ?? 'Uncategorised', multiple: table.globalMultiple, peers: 0, fallback: true };
  const band = `${ageBand(age)} / ${momentumBand(p.change_7d)}`;
  const cell = cal.find((c) => `${c.age_band} / ${c.momentum_band}` === band);
  const odds = cell ? cell.odds : table.globalTokenRate;
  const rawGrowth = growthOverride ?? finite(p.change_7d, 0);
  const growthPct = Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * MODEL.growth_weight;
  const ageForModel = age ?? MODEL.unknown_age_days;
  const maturityMult = MODEL.maturity_floor + (Math.min(Math.max(ageForModel, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
  const base = p.tvl_usd * tvlMult * cat.multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * odds));
  return { p, implied, growthPct, growthMult, maturityMult, age, cat, odds, band, base: Math.round(base) };
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  void model;
  const table = categoryTable(snapshot);
  const cal = calibrationTable(snapshot, table.globalTokenRate);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);
  const list = [...chosen.values()];
  const rankOf = (scored: Scored[]): Map<string, number> => {
    const s = [...scored].sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
    return new Map(s.map((x, i) => [x.p.slug, i + 1]));
  };
  const base = list.map((p) => scoreOneReal(p, snapshot.as_of, table, cal, 1, null));
  const up = rankOf(list.map((p) => scoreOneReal(p, snapshot.as_of, table, cal, 1.2, null)));
  const down = rankOf(list.map((p) => scoreOneReal(p, snapshot.as_of, table, cal, 0.8, null)));
  const rev = rankOf(list.map((p) => {
    const g = p.change_7d === null ? null : -p.change_7d;
    return scoreOneReal(p, snapshot.as_of, table, cal, 1, g);
  }));
  base.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return base.map((s, i) => {
    const tiers = farmTiers(s.p, s.implied);
    const risk = riskFor(s.p, s.age);
    const lo = Math.min(i + 1, up.get(s.p.slug) ?? i + 1, down.get(s.p.slug) ?? i + 1, rev.get(s.p.slug) ?? i + 1);
    const hi = Math.max(i + 1, up.get(s.p.slug) ?? i + 1, down.get(s.p.slug) ?? i + 1, rev.get(s.p.slug) ?? i + 1);
    return {
      rank: i + 1, slug: s.p.slug, name: s.p.name, category: s.p.category, chains: s.p.chains,
      tvl_usd: s.p.tvl_usd, change_7d: s.p.change_7d, mcap_usd: s.p.mcap_usd, listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id, symbol: s.p.symbol, token_status: 'pre-token', age_days: s.age,
      implied_value_usd: s.implied,
      // Full precision here, not rounded: the dashboard recomputes the
      // implied value from these fields and must land on the same integer.
      category_multiple: s.cat.multiple, category_peers: s.cat.peers, category_fallback: s.cat.fallback,
      multiple_basis: s.cat.basis,
      token_odds: s.odds, odds_band: s.band,
      sensitivity: { tvl_plus20_rank: up.get(s.p.slug) ?? i + 1, tvl_minus20_rank: down.get(s.p.slug) ?? i + 1, growth_reversed_rank: rev.get(s.p.slug) ?? i + 1, rank_low: lo, rank_high: hi },
      farm_tiers: tiers, risk, post_launch_plan: postLaunchPlan(s.p, s.implied),
      model: { growth_pct: round4(s.growthPct), growth_multiplier: s.growthMult, maturity_multiplier: s.maturityMult, age_days: s.age, base_value_usd: s.base },
      farm_steps: farmSteps(s.p, s.age, tiers).map(stepText),
    };
  });
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const table = categoryTable(snapshot);
  const cal = calibrationTable(snapshot, table.globalTokenRate);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    model, model_version: MODEL_VERSION, watchlist_size: snapshot.watchlist.length,
    board_size: board.length, early_size: early, live_size: live.length,
    global_token_rate: round4(table.globalTokenRate), global_multiple: round4(table.globalMultiple),
    category_multiples: [...table.byCategory.values()].sort((a, b) => a.category.localeCompare(b.category)),
    calibration: cal, rows: board, live,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    return {
      slug: p.slug, name: p.name, category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd, change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
