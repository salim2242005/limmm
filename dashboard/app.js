// Category-relative token radar dashboard. Reads window.RADAR (data.js, no
// network) and renders: a guided "Start here in 30 minutes" path, the
// ranked board, a detail view per protocol, filters, a risk strip, farm
// tiers, a post-launch plan, and the odds calibration table. The page
// recomputes each row's implied value from the snapshot figures in the
// same arithmetic main.ts used, so screenshots and code agree.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { view: 'guided', q: '', category: 'all', chain: 'all', risk: 'all', sort: 'implied', dir: -1, selected: null, guidedChain: 'all' };
  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) { if (n === null || n === undefined || !isFinite(n)) return 'n/a'; if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B'; if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M'; if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K'; return usd.format(n); }
  function fmtPct(n) { if (n === null || n === undefined || !isFinite(n)) return 'n/a'; return (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function fmtAge(d) { if (d === null || d === undefined) return 'unknown'; if (d >= 365) return (d / 365).toFixed(1) + 'y'; return Math.max(0, Math.round(d)) + 'd'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === 'class') node.className = attrs[k]; else if (k === 'text') node.textContent = attrs[k]; else if (k === 'html') node.innerHTML = attrs[k]; else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c === null || c === undefined) continue; if (Array.isArray(c)) c.forEach(function (x) { if (x) node.appendChild(x); }); else if (typeof c === 'string') node.appendChild(document.createTextNode(c)); else node.appendChild(c); }
    return node;
  }
  // Same arithmetic as lib/model.ts: TVL x category multiple x growth x maturity x odds.
  function impliedOf(r, m) {
    var g = Math.min(m.growth_cap, Math.max(m.growth_floor, r.change_7d === null || r.change_7d === undefined ? 0 : r.change_7d));
    var gm = 1 + (g / 100) * m.growth_weight;
    var age = r.age_days === null || r.age_days === undefined ? m.unknown_age_days : r.age_days;
    var mat = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    return Math.max(1, Math.round(r.tvl_usd * r.category_multiple * gm * mat * r.token_odds));
  }
  function riskClass(r) { return r.risk ? r.risk.level : 'low'; }
  function chains() { var s = {}; DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { s[c] = 1; }); }); return Object.keys(s).sort(); }
  function categories() { var s = {}; DATA.rows.forEach(function (r) { s[r.category || 'Uncategorised'] = 1; }); return Object.keys(s).sort(); }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.risk === 'hide-dnf' && r.risk && r.risk.do_not_farm) return false;
      if (state.risk === 'dnf-only' && !(r.risk && r.risk.do_not_farm)) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    rows.sort(function (a, b) {
      var d = 0;
      if (key === 'implied') d = a.implied_value_usd - b.implied_value_usd;
      else if (key === 'tvl') d = a.tvl_usd - b.tvl_usd;
      else if (key === 'odds') d = a.token_odds - b.token_odds;
      else if (key === 'risk') d = (a.risk ? a.risk.score : 0) - (b.risk ? b.risk.score : 0);
      else d = a.rank - b.rank;
      return d * state.dir;
    });
    return rows;
  }
  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var p = new URLSearchParams(h);
    if (p.get('view')) state.view = p.get('view');
    if (p.get('q')) state.q = p.get('q');
    if (p.get('category')) state.category = p.get('category');
    if (p.get('chain')) { state.chain = p.get('chain'); state.guidedChain = p.get('chain'); }
    if (p.get('risk')) state.risk = p.get('risk');
    if (p.get('slug')) state.selected = p.get('slug');
    if (p.get('p')) state.selected = p.get('p');
  }
  function writeHash() {
    var p = new URLSearchParams();
    p.set('view', state.view);
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('category', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.risk !== 'all') p.set('risk', state.risk);
    if (state.selected) p.set('slug', state.selected);
    history.replaceState(null, '', '#' + p.toString());
  }
  function riskBadge(r) {
    var cls = 'risk-' + riskClass(r);
    var label = r.risk ? (r.risk.level === 'do-not-farm' ? 'DO NOT FARM' : r.risk.level.toUpperCase() + ' ' + r.risk.score) : 'n/a';
    return el('span', { class: 'risk ' + cls, text: label });
  }
  function rowEl(r) {
    var check = impliedOf(r, DATA.model) === r.implied_value_usd ? '✓' : '≠';
    return el('tr', { 'data-selected': state.selected === r.slug ? 'true' : 'false', onclick: function () { state.selected = r.slug; state.view = 'board'; render(); } },
      el('td', { class: 'num', text: String(r.rank) }),
      el('td', {}, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: r.slug + ' · ' + (r.category || 'Uncategorised') }))),
      el('td', { text: (r.chains || []).slice(0, 3).join(', ') }),
      el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
      el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d < 0 ? 'neg' : 'pos'), text: fmtPct(r.change_7d) }),
      el('td', { class: 'num' }, el('span', { class: 'implied' }, el('b', { text: fmtUsd(r.implied_value_usd) }), el('span', { class: 'sub', text: check }))),
      el('td', { class: 'num', text: (r.token_odds * 100).toFixed(0) + '%' }),
      el('td', {}, riskBadge(r)),
      el('td', { class: 'num', text: '#' + r.sensitivity.rank_low + '–' + r.sensitivity.rank_high })
    );
  }
  function detailEl(r) {
    if (!r) return null;
    var m = r.model;
    var rows = [
      ['TVL', fmtUsd(r.tvl_usd)], ['Category multiple', r.category_multiple.toFixed(3) + 'x (' + (r.category || 'Uncategorised') + ' — ' + (r.multiple_basis || (r.category_peers + ' traded peers' + (r.category_fallback ? ', fallback to global' : ''))) + ')'],
      ['Growth (7d)', fmtPct(r.change_7d) + ' → x' + m.growth_multiplier.toFixed(4)], ['Maturity', 'x' + m.maturity_multiplier.toFixed(4) + ' (' + fmtAge(r.age_days) + ')'],
      ['Token odds', (r.token_odds * 100).toFixed(0) + '% — band ' + r.odds_band], ['Implied value', fmtUsd(r.implied_value_usd) + ' (recomputed on this page: ' + fmtUsd(impliedOf(r, DATA.model)) + ')']
    ];
    return el('section', { class: 'detail', 'aria-label': 'Protocol detail' },
      el('div', { class: 'detail-head' }, el('div', {}, el('div', { class: 'sub', text: 'Rank #' + r.rank + ' · ' + (r.category || 'Uncategorised') }), el('h2', { text: r.name }), el('div', { class: 'sub', text: r.slug + ' · ' + (r.chains || []).join(', ') + ' · TVL ' + fmtUsd(r.tvl_usd) + ' · 7d ' + fmtPct(r.change_7d) })),
        el('button', { class: 'close', text: 'Close', onclick: function () { state.selected = null; render(); } })),
      el('div', { class: 'detail-section' }, el('h3', { text: 'Risk strip — read this first' }), riskBadge(r),
        el('ul', { class: 'steps' }, (r.risk.flags.length ? r.risk.flags : ['No risk flag raised by the snapshot.']).map(function (f) { return el('li', { text: f }); }))),
      el('div', { class: 'detail-section' }, el('h3', { text: 'How the value is made' }),
        el('div', { class: 'equation' }, rows.map(function (x) { return el('div', {}, el('span', { text: x[0] }), el('b', { text: x[1] })); }))),
      el('div', { class: 'detail-section' }, el('h3', { text: 'What would move this rank' }),
        el('p', { text: 'TVL +20% → rank #' + r.sensitivity.tvl_plus20_rank + ' · TVL −20% → rank #' + r.sensitivity.tvl_minus20_rank + ' · 7-day growth reversed → rank #' + r.sensitivity.growth_reversed_rank + '. Rank range across the three shocks: #' + r.sensitivity.rank_low + '–' + r.sensitivity.rank_high + '.' })),
      el('div', { class: 'detail-section' }, el('h3', { text: 'Farm economics by time and capital' }),
        el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Time' }), el('th', { text: 'Capital' }), el('th', { text: 'Gas' }), el('th', { text: 'Verdict' }))),
          el('tbody', {}, r.farm_tiers.map(function (t) { return el('tr', {}, el('td', { class: 'num', text: t.hours + 'h' }), el('td', { class: 'num', text: '$' + t.capital_usd }), el('td', { class: 'num', text: '$' + t.gas_usd }), el('td', { text: t.verdict })); })))),
      el('div', { class: 'detail-section' }, el('h3', { text: 'Farm plan' }),
        el('ol', { class: 'steps' }, r.farm_steps.map(function (s) { return el('li', { text: s }); }))),
      el('div', { class: 'detail-section' }, el('h3', { text: 'Post-launch plan — our plan, not a prediction' }),
        el('ol', { class: 'steps' }, r.post_launch_plan.map(function (s) { return el('li', { text: s }); })))
    );
  }
  function calibrationEl() {
    return el('section', { class: 'panel model' }, el('h2', { text: 'Token odds: a calibration table, not a black-box score' }),
      el('p', { text: 'Each band shows, among the 758 snapshot protocols in that age × momentum band, how many record a token (CoinGecko id or symbol present). Odds = (token_n + 10 × global rate) / (n + 10), global rate ' + (DATA.global_token_rate * 100).toFixed(1) + '%. Held-out MAE splits each band by slug parity and checks one half against the other; bands with fewer than 3 protocols in a half show n/a. This is a discount from the snapshot\u2019s own prevalence, not a prediction of whether or when a token is issued.' }),
      el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Age' }), el('th', { text: 'Momentum' }), el('th', { text: 'n' }), el('th', { text: 'Token rate' }), el('th', { text: 'Odds used' }), el('th', { text: 'Held-out MAE' }))),
        el('tbody', {}, DATA.calibration.map(function (c) { return el('tr', {}, el('td', { text: c.age_band }), el('td', { text: c.momentum_band }), el('td', { class: 'num', text: String(c.n) }), el('td', { class: 'num', text: (c.token_rate * 100).toFixed(1) + '%' }), el('td', { class: 'num', text: (c.odds * 100).toFixed(1) + '%' }), el('td', { class: 'num', text: c.held_out_mae === null ? 'n/a' : c.held_out_mae.toFixed(3) })); })))));
  }
  function guidedEl() {
    var chain = state.guidedChain;
    var pool = DATA.rows.filter(function (r) { return chain === 'all' || (r.chains || []).indexOf(chain) >= 0; }).filter(function (r) { return !(r.risk && r.risk.do_not_farm); }).slice(0, 5);
    return el('section', { class: 'panel model' }, el('h2', { text: 'Start here in 30 minutes' }),
      el('p', { text: 'Do not start on the full ' + DATA.board_size + '-row board. Pick the chain you already use, do these three steps, then open the board. Every protocol here passed the risk strip.' }),
      el('div', { class: 'controls' },
        el('div', { class: 'field' }, el('label', { text: 'Chain you already use' }),
          (function () { var s = el('select', { onchange: function (e) { state.guidedChain = e.target.value; state.chain = e.target.value; render(); } }); s.appendChild(el('option', { value: 'all', text: 'Any chain' })); chains().forEach(function (c) { var o = el('option', { value: c, text: c }); if (c === chain) o.selected = true; s.appendChild(o); }); return s; })()),
        el('button', { class: 'button primary', text: 'Open the full board', onclick: function () { state.view = 'board'; render(); } })),
      el('ol', { class: 'steps' }, [
        el('li', {}, el('b', { text: '10 minutes — pick one protocol below' }), el('span', { class: 'cost', text: 'Start with rank #1 on your chain; check its risk strip first.' })),
        el('li', {}, el('b', { text: '15 minutes — set up the 1-hour tier' }), el('span', { class: 'cost', text: '$50 of capital, about $3 of gas, on the protocol\u2019s main chain.' })),
        el('li', {}, el('b', { text: '5 minutes — write the farm log' }), el('span', { class: 'cost', text: 'Wallet, dates and transactions, so the position can be repeated or unwound.' }))
      ]),
      el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: '#' }), el('th', { text: 'Protocol' }), el('th', { text: 'Implied value' }), el('th', { text: 'Odds' }), el('th', { text: 'Risk' }))),
        el('tbody', {}, pool.map(function (r) { return el('tr', { onclick: function () { state.selected = r.slug; render(); } }, el('td', { class: 'num', text: String(r.rank) }), el('td', {}, el('b', { text: r.name })), el('td', { class: 'num', text: fmtUsd(r.implied_value_usd) }), el('td', { class: 'num', text: (r.token_odds * 100).toFixed(0) + '%' }), el('td', {}, riskBadge(r))); })))));
  }
  function render() {
    writeHash();
    app.removeAttribute('aria-busy');
    app.innerHTML = '';
    var shell = el('div', { class: 'shell' });
    var top = el('div', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'TOKEN RADAR · radar-cat-1' })),
      el('div', { class: 'top-meta' }, el('span', { text: 'Snapshot ' + DATA.as_of }), el('span', { text: DATA.board_size + ' ranked · ' + DATA.watchlist_size + ' watchlist' }), el('span', { text: '758 protocols' })));
    shell.appendChild(top);
    shell.appendChild(el('div', { class: 'lede' },
      el('div', {}, el('h1', { text: 'Which pre-token protocol is worth farming — priced against its own kind.' }),
        el('p', { text: 'Each protocol is priced against traded peers in its own category, not one global TVL curve. Implied value = TVL × category multiple × growth × maturity × token odds, all from the sealed snapshot. A protocol records no token, never that it has none. Implied value is this entry\u2019s own claim, not a prediction of whether or when a token is issued.' })),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Top implied value' }), el('b', { text: fmtUsd(DATA.rows[0].implied_value_usd) })),
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Global category multiple' }), el('b', { text: DATA.global_multiple.toFixed(3) + 'x' })),
        el('div', { class: 'fact' }, el('span', { text: 'Do-not-farm rows' }), el('b', { text: String(DATA.rows.filter(function (r) { return r.risk && r.risk.do_not_farm; }).length) })))));
    // View tabs
    var tabs = el('div', { class: 'tabs' },
      el('button', { 'aria-pressed': state.view === 'guided' ? 'true' : 'false', text: 'Guided start', onclick: function () { state.view = 'guided'; render(); } }),
      el('button', { 'aria-pressed': state.view === 'board' ? 'true' : 'false', text: 'Full board', onclick: function () { state.view = 'board'; render(); } }),
      el('button', { 'aria-pressed': state.view === 'filtered' ? 'true' : 'false', text: 'Filtered', onclick: function () { state.view = 'filtered'; render(); } }));
    var controls = el('div', { class: 'controls' }, tabs);
    var mkSelect = function (label, value, options, on) {
      var s = el('select', { onchange: function (e) { on(e.target.value); } });
      options.forEach(function (o) { var opt = el('option', { value: o[0], text: o[1] }); if (o[0] === value) opt.selected = true; s.appendChild(opt); });
      return el('div', { class: 'field' }, el('label', { text: label }), s);
    };
    controls.appendChild(el('div', { class: 'field' }, el('label', { text: 'Search' }), el('input', { value: state.q, placeholder: 'Name or slug…', oninput: function (e) { state.q = e.target.value; state.view = state.view === 'guided' ? 'board' : state.view; render(); } })));
    controls.appendChild(mkSelect('Category', state.category, [['all', 'All categories']].concat(categories().map(function (c) { return [c, c]; })), function (v) { state.category = v; render(); }));
    controls.appendChild(mkSelect('Chain', state.chain, [['all', 'All chains']].concat(chains().map(function (c) { return [c, c]; })), function (v) { state.chain = v; render(); }));
    controls.appendChild(mkSelect('Risk', state.risk, [['all', 'All risk levels'], ['hide-dnf', 'Hide do-not-farm'], ['dnf-only', 'Do-not-farm only']], function (v) { state.risk = v; render(); }));
    controls.appendChild(mkSelect('Sort', state.sort, [['implied', 'Implied value'], ['rank', 'Rank'], ['tvl', 'TVL'], ['odds', 'Token odds'], ['risk', 'Risk score']], function (v) { state.sort = v; render(); }));
    shell.appendChild(controls);
    if (state.view === 'guided') shell.appendChild(guidedEl());
    var rows = filteredRows();
    var panel = el('section', { class: 'panel' },
      el('div', { class: 'table-wrap' }, el('table', {},
        el('thead', {}, el('tr', {}, el('th', { text: '#' }), el('th', { text: 'Protocol' }), el('th', { text: 'Chains' }), el('th', { text: 'TVL' }), el('th', { text: '7d' }), el('th', { text: 'Implied value' }), el('th', { text: 'Odds' }), el('th', { text: 'Risk' }), el('th', { text: 'Rank range' }))),
        el('tbody', {}, rows.length ? rows.map(rowEl) : [el('tr', {}, el('td', { colspan: '9', text: 'No protocols match this filter.' }))] ))),
      el('div', { class: 'count', text: rows.length + ' of ' + DATA.board_size + ' rows shown · click a row for its detail, farm tiers and post-launch plan' }));
    shell.appendChild(panel);
    shell.appendChild(calibrationEl());
    // Live tokens, kept apart: market values, never mixed into the ranked board.
    shell.appendChild(el('section', { class: 'panel model' }, el('h2', { text: 'Live tokens — kept apart, market values only' }),
      el('p', { text: 'These protocols already trade. They are shown by market cap so the board\u2019s pre-token rows are not mixed with them.' }),
      el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Protocol' }), el('th', { text: 'Category' }), el('th', { text: 'TVL' }), el('th', { text: 'Market cap' }))),
        el('tbody', {}, DATA.live.map(function (r) { return el('tr', {}, el('td', {}, el('b', { text: r.name })), el('td', { text: r.category || '—' }), el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }), el('td', { class: 'num', text: fmtUsd(r.mcap_usd) })); }))))));
    shell.appendChild(el('section', { class: 'panel model' }, el('h2', { text: 'Method, in full' }),
      el('p', { class: 'formula', text: 'implied = TVL × category multiple × (1 + clamped 7d growth × 0.5) × maturity × token odds. Category multiple: with 3+ traded peers, the median market-cap / TVL of the category, capped at 0.35x. With fewer peers, a peer above 1.0x is dropped as non-comparable, the rest is shrunk toward the global median ' + DATA.global_multiple.toFixed(3) + 'x with 3 pseudo-counts, then discounted 15% (1–2 peers) or 30% (no usable peer) for thin evidence; the result is capped at 0.35x. Each row shows its own basis in its detail view. Maturity = 0.6 + min(age, 1095)/1095 × 0.4. Odds = smoothed token rate of the protocol\u2019s age × momentum band (see calibration table). Source: DefiLlama snapshot ' + DATA.as_of + ', ' + DATA.source + '. Watchlist floor $' + DATA.floor_usd.toLocaleString('en-US') + '.' })));
    app.appendChild(shell);
    var sel = state.selected ? DATA.rows.find(function (r) { return r.slug === state.selected; }) : null;
    if (sel) app.appendChild(detailEl(sel));
  }
  readHash();
  render();
})();
