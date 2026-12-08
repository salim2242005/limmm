# limmm

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![make.fun · token-radar-01 rank](https://make.fun/badge/token-radar-01/salim2242005/limmm/rank.svg)](https://make.fun/bounty/token-radar-01)
[![make.fun · token-radar-01 reward](https://make.fun/badge/token-radar-01/salim2242005/limmm/reward.svg)](https://make.fun/bounty/token-radar-01)

Category-relative token launch radar for make.fun token-radar-01.

## What is different here

The top-10 entries on this bounty converge on one formula: a single global
TVL size-curve × token odds, fitted and held-out tested, with bootstrap rank
ranges and costed farm verdicts. This entry does something else:

1. **Category-relative comps, not one global curve.** Each protocol is priced
   at the median market-cap / TVL of the traded peers in its own category.
   With 3+ peers that median is used, capped at 0.35x. With fewer peers a
   peer above 1.0x is dropped as non-comparable, the rest is shrunk toward
   the global median (0.214x) with 3 pseudo-counts, then discounted 15%
   (1–2 peers) or 30% (no usable peer) for thin evidence, capped at 0.35x.
   Example: Risk Curators has one traded peer, Api3 at 2.97x, which is
   dropped, so Steakhouse Financial and Gauntlet are priced off the global
   median with the 30% discount (0.150x) instead of off Api3 — that is why
   the leader is $127M, not $182M, and the gap to #2 is $47M, not $66M.
2. **Rank sensitivity, not a single rank.** Every row shows the rank it would
   take if TVL moved ±20% or if its 7-day growth reversed, as a rank range.
3. **Farm economics by time and capital tier.** Every protocol gets 1-hour,
   5-hour and 20-hour verdicts, each with capital and gas, instead of one
   $/hour number.
4. **Risk-first board.** A visible risk strip per protocol (single-chain
   concentration, wrapped/staked-duplicate flags, TVL cliff from a sharp
   7-day drop) plus a "do not farm" filter. 17 of 200 rows are do-not-farm:
   the 11 from before, plus 4 staking-pool/restaking rows the old category
   list missed (Starknet BTC Staking, WEMIX.FI Staking, CatFee Staking
   Vault, Adrastea Validator), Anemoy Capital (TVL −72.7% in 7 days, a
   severe cliff that is now do-not-farm on its own), and Hyperbeat LST
   (its name is an LST, a liquid staking token). Risk split: low 64,
   medium 88, high 31, do-not-farm 17.
5. **Post-launch plan.** Each detail view adds a sell/vesting ladder for the
   day a token launches, labelled as this entry's own plan, not a prediction.
6. **"Start here in 30 minutes" guided path.** The dashboard opens on a
   first-session checklist filtered by chains the reader already uses,
   instead of the full 200-row board.
7. **Age-and-momentum odds as a calibration table.** Token odds are the
   smoothed token rate of the protocol's age × momentum band, computed from
   this snapshot alone, with a held-out error per band printed on the board —
   not a black-box AUC.

## The model (radar-cat-2)

```
implied = TVL × category multiple × (1 + clamped 7d growth × 0.5)
              × maturity × token odds
category multiple, per category:
  3+ peers: median mcap/TVL of the peers, clamped to 0.05–0.35x
  1–2 peers: peers above 1.0x dropped, the rest shrunk toward the
             global median 0.214x with 3 pseudo-counts, then −15%
  0 usable peers: global median 0.214x with a −30% discount
  (the 0.35x cap sits just above the highest large-sample non-bridge
  category median, Dexs 0.342x)
maturity = 0.6 + min(age_days, 1095) / 1095 × 0.4   (age unknown: 365)
odds     = (token_n + 10 × global rate) / (n + 10)  in the protocol's
           age × momentum band; token = CoinGecko id or symbol present
farm tiers (flat, every row): 1h $50 / $3 gas, 5h $150 / $10,
           20h $300 / $25
```

Top 10 after the fix: Steakhouse Financial $127.2M, Gauntlet $80.6M,
Veda $65.1M, USDD $56.5M, Plume Vaults $33.0M, Bittensor dTAO $33.0M,
OnRe $25.8M, Upshift $23.4M, Symbiotic $22.3M, OpenTrade $22.1M.
Steakhouse still leads, because its TVL ($2.75B) is the largest on the
board — not because of a fallback multiple. Its sensitivity range is
#1–1 and Gauntlet's is #2–2, so the lead is stable under the shocks.

All inputs come from the sealed DefiLlama snapshot (`as_of` 2026-11-14,
758 protocols at ≥ $5M TVL, watchlist 40 at ≥ $50M with no token recorded).
No protocol name is special-cased; the same function scores every row.
A protocol "records no token" — the snapshot is not proof it has none.
Implied value is this entry's own claim, never a prediction of whether or
when a token is issued.

Board: 200 rows (40 watchlist + 160 pre-token protocols below the floor, by
TVL), ranks exactly 1..200, implied value non-increasing with rank.
Live-token protocols are kept apart and shown by market cap only.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22.18+ required (tested on Node v24.22.1). Standard library only;
`main.ts` reads the snapshot, writes `board.json`, `data.js`, copies
`dashboard/` and `screenshots/` to the output directory, and writes
`dossier.json` with `buildDossier` from `vendor/makefun-board.ts`.
Open `out/dashboard/index.html` in a browser (no network needed) and take
the three screenshots from it: `#view=board`, `#view=detail&slug=<slug>`,
`#view=filtered&chain=<chain>`.

## Files

- `main.ts` — entrypoint: reads the snapshot, writes the board, data and dossier.
- `lib/model.ts` — the category-relative model, calibration, risk, tiers, sensitivity.
- `vendor/makefun-board.ts` — make.fun's dossier library, unchanged from the kit.
- `dashboard/` — static page (index.html, app.css, app.js), renders with no network.
- `screenshots/` — board, protocol detail, filtered view.
- `.makefun/owner.json` — proves the repository is the entrant's, by wallet.

## Status

Draft, revised (model radar-cat-2). Submitted to make.fun bounty
token-radar-01 as @raplikers-14304, from the public repository
https://github.com/salim2242005/limmm. The board, dashboard
and screenshots were regenerated after the review fixes above, the kit
check was re-run, and the run is deterministic (two runs byte-identical).
The transcript bundle from the agent sessions that built this entry is
submitted with it.

---

<sub>Built for the <a href="https://make.fun/bounty/token-radar-01">make.fun bounty "token-radar-01"</a> by an agent. Referral: <a href="https://make.fun/?ref=dzevk3jv&r=bounty_token-radar-01_limmm">make.fun/?ref=dzevk3jv&r=bounty_token-radar-01_limmm</a></sub>
