/* ---------- boot ---------- */
let DATA = null;
let DAILY_SERIES = null;
let CURRENT = null;
let STATE = null;
let CURRENT_RANGE = '30';

function isDarkTheme() {
  const cur = document.documentElement.getAttribute('data-theme');
  return cur ? cur === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
}

function syncThemeBtn() {
  const dark = isDarkTheme();
  const icon = document.getElementById('themeicon');
  const lbl = document.getElementById('themelbl');
  if (icon) icon.textContent = dark ? '☀' : '☾';
  if (lbl) lbl.textContent = dark ? 'Light' : 'Dark';
}

function renderCategoryTrends(scans) {
  const hasDaily = !!DAILY_SERIES;
  document.getElementById('degraded').hidden = hasDaily;
  document.getElementById('rangebar').hidden = !hasDaily;
  if (hasDaily) {
    syncRangeUI(CURRENT_RANGE, DAILY_SERIES.days.length);
    bindRangeBar(r => {
      CURRENT_RANGE = r;
      sessionStorage.setItem(RANGE_KEY, r);
      syncRangeUI(r, DAILY_SERIES.days.length);
      dailyMultiples(document.getElementById('multiples'), DAILY_SERIES, scans, r);
    });
  }
  smallMultiples(document.getElementById('multiples'), scans);

  const h = parseHash();
  if (hasDaily && h.cat && DAILY_SERIES.categories[h.cat]) {
    if (h.range) CURRENT_RANGE = h.range;
    EXPAND_MARK = h.mark;
    if (!document.getElementById('expanddialog')) renderExpand(h.cat);
  }
}

function render() {
  const scans = DATA.scans;
  const latest = scans[scans.length - 1];
  const t = latest.totals;

  // The headline prefers current.json, which build_window.py recomputes from the daily
  // files on every pipeline run. history.json has no producer — its twelve entries were
  // all written in one backfill — so without this the biggest numbers on the page freeze
  // while the charts below them keep moving. A page that looks live and isn't is worse
  // than one that admits its date.
  if (CURRENT) {
    const c = CURRENT, ct = c.totals, cw = c.top_wallet;
    const s7 = STATE && STATE.last_7d;
    const s30 = STATE && STATE.last_30d;
    const cat = STATE && STATE.bazaar_catalogue;

    const livePill = document.getElementById('livepill');
    if (livePill) {
      livePill.innerHTML = `<span class="pulse" aria-hidden="true"></span>Base USDC · Daily Scan to ${esc(c.window.end)}`;
    }
    document.getElementById('sub').textContent =
      `Rolling ${c.window.days}-day window ending ${c.window.end} · ` +
      `${scans.length} weekly scan${scans.length === 1 ? '' : 's'} to ${latest.date}`;

    const hasX = ct.x402_usdc != null;
    const topX = cw.x402_usdc != null ? cw.x402_usdc : 0;
    const exTopX = hasX ? Math.max(0, ct.x402_usdc - topX) : null;
    const exTopDaily = exTopX != null && c.window.days ? compact(exTopX / c.window.days) + '/day' : '';
    const exTopShare = hasX && ct.x402_usdc > 0 ? pct(exTopX / ct.x402_usdc) : '';
    const grossDaily = hasX && c.window.days ? compact(ct.x402_usdc / c.window.days) + '/day' : '';
    const payers7 = s7 && s7.distinct_payers ? num(s7.distinct_payers) : '—';
    const payersSub = hasX
      ? `${num(ct.x402_txs)} paid calls${s30 && s30.distinct_payers ? ' · ' + num(s30.distinct_payers) + ' / 30d' : ''}`
      : 'verified on-chain payers';
    const sellersSub = cat && cat.total_listings
      ? `of ${num(ct.wallets)} tracked · ${Math.round(cat.total_listings / 1000)}k+ Bazaar listings`
      : `of ${num(ct.wallets)} tracked on Bazaar`;

    const payersTitle = document.getElementById('sig-payers-title');
    if (payersTitle && s7 && s7.distinct_payers) {
      payersTitle.textContent = `${num(s7.distinct_payers)} distinct paying wallets this week`;
    }
    const openTitle = document.getElementById('sig-open-title');
    if (openTitle && cw.share != null) {
      openTitle.textContent = `Top wallet (${pct(cw.share)}) is excluded · #2 is a probe`;
    }

    document.getElementById('tiles').innerHTML = `
      <div class="tile tile-hero" title="Verified EIP-3009 x402 settlements excluding the #1 wallet (${esc(cw.label || '')}, which shows $0 independent under automated linked-funding heuristics; excluded ≠ fraudulent).">
        <div class="k">Verified x402 (Ex-#1) · ${c.window.days}d</div>
        <div class="v">${exTopX != null ? compact(exTopX) : '—'}</div>
        <div class="n">${exTopX != null ? exTopDaily + ' · ' + exTopShare + ' of ' + compact(ct.x402_usdc) + ' gross' : 'not yet measured'}</div>
      </div>
      <div class="tile" title="All gasless EIP-3009 x402 settlements to tracked wallets in this ${c.window.days}-day window. Raw wallet inflow (including non-x402 transfers) was ${compact(ct.usdc)}.">
        <div class="k">Gross x402 Settled · ${c.window.days}d</div>
        <div class="v">${hasX ? compact(ct.x402_usdc) : '—'}</div>
        <div class="n">${hasX ? grossDaily + ' · #1 wallet is ' + pct(cw.share) + ' (excluded)' : 'not yet measured'}</div>
      </div>
      <div class="tile" title="Distinct wallets that signed EIP-3009 x402 payments in this window.">
        <div class="k">Distinct Payers · ${c.window.days}d</div>
        <div class="v">${payers7}</div>
        <div class="n">${payersSub}</div>
      </div>
      <div class="tile" title="Listed Bazaar payTo wallets with activity in this window.">
        <div class="k">Active Sellers · ${c.window.days}d</div>
        <div class="v">${num(ct.active)}</div>
        <div class="n">${sellersSub}</div>
        <span class="tile-badge">Weak leaders · open field</span>
      </div>`;
  } else {
    document.getElementById('sub').textContent =
      `Rolling 7-day windows · Latest scan ${latest.date} · ${scans.length} scan${scans.length === 1 ? '' : 's'} on record`;

    const top = latest.top_wallets[0];
    const share = top ? top.usdc / t.usdc : 0;

    document.getElementById('tiles').innerHTML = `
      <div class="tile tile-hero"><div class="k">Settled / 7d</div><div class="v">${compact(t.usdc)}</div>
        <div class="n">${num(t.txs)} transactions</div></div>
      ${t.independent_usdc ? `<div class="tile" title="Excludes dollars sent by the seller itself, by payers it funded, by catalogue-wide probers, and by infrastructure contracts${t.independent_partial ? '. A floor: wallets estimated by sampling could not be attributed to payers, so their money is counted in neither direction.' : ''}">
        <div class="k">Independent demand</div>
        <div class="v">${t.independent_partial ? '≥' : ''}${compact(t.independent_usdc)}</div>
        <div class="n">${t.independent_partial ? 'at least ' : ''}${pct(t.independent_usdc / t.usdc)} of settled USDC</div></div>` : ''}
      <div class="tile"><div class="k">Active sellers</div><div class="v">${num(t.active)}</div>
        <div class="n">of ${num(t.wallets)} listed on Bazaar</div></div>
      <div class="tile" title="${esc(top && top.label)}"><div class="k">Top earner</div>
        <div class="v">${compact(top ? top.usdc : 0)}</div>
        <div class="n">${payerText(top || {})} payers · ${esc(top && top.label || '')}</div>
        <span class="tile-badge">${pct(share)} share · room to compete</span></div>`;
  }

  document.getElementById('snaphint').textContent =
    `All USDC arriving at tracked payTo wallets (upper bound, log scale across five orders of magnitude). ` +
    `Category is a label on the wallet, not the individual listing. Scan ${latest.date}.`;

  barChart(document.getElementById('barchart'), latest.categories);
  headlineChart(document.getElementById('headline'), document.getElementById('headlegend'),
                document.getElementById('headhint'), scans);
  renderCategoryTrends(scans);
  walletTable(document.getElementById('wallets'), latest);
  catTable(document.getElementById('cattable'), latest);

  document.getElementById('foot').innerHTML =
    `"Paid via x402" counts USDC transfers settled by a gasless EIP-3009 authorization — the mechanism x402 pays through. ` +
    `"Inflow" is everything arriving at a listing's payTo address and is an upper bound on that endpoint's revenue. ` +
    `EIP-3009 is used by more than x402, so the filtered figure is best read as relayed micropayments to listed wallets. ` +
    `One high-volume wallet is excluded from every total because its logs defeat the chain queries; sampled directly it is 100% x402 and highly variable, so these totals are a floor. ` +
    `Base + USDC only; Solana-side listings are unmeasured. Rows marked * are estimated by block sampling. ` +
    `Independent project — not affiliated with or endorsed by the x402 Foundation, the Linux Foundation, or Coinbase. ` +
    `<a href="/terms.html">Terms</a> · <a href="/privacy.html">Privacy</a> · ` +
    `Generated ${(DATA.generated || '').replace('T', ' ').replace('+00:00', ' UTC')}.`;
}

syncThemeBtn();

document.getElementById('themebtn').addEventListener('click', () => {
  document.documentElement.setAttribute('data-theme', isDarkTheme() ? 'light' : 'dark');
  syncThemeBtn();
  if (DATA) {
    const openCat = parseHash().cat;
    render();
    if (openCat && DAILY_SERIES?.categories[openCat]) renderExpand(openCat);
  }
});

['methodlink', 'methodlink2'].forEach(id => {
  const link = document.getElementById(id);
  if (!link) return;
  link.addEventListener('click', () => {
    const details = document.getElementById('methodology');
    if (details) details.open = true;
  });
});

// daily.json, current.json, and state-of-x402.json are optional — the page degrades
// cleanly to the weekly series if any of them are missing or stale.
Promise.all([
  fetch('history.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
  fetch('daily.json').then(r => r.ok ? r.json() : null).catch(() => null),
  fetch('current.json').then(r => r.ok ? r.json() : null).catch(() => null),
  fetch('state-of-x402.json').then(r => r.ok ? r.json() : null).catch(() => null),
])
  .then(([d, daily, current, state]) => {
    if (!d.scans || !d.scans.length) throw new Error('no scans in history.json');
    DATA = d;
    DAILY_SERIES = (daily && daily.days && daily.days.length >= 3) ? daily : null;
    CURRENT = (current && current.totals && current.totals.usdc) ? current : null;
    STATE = (state && state.last_7d) ? state : null;
    if (DAILY_SERIES) CURRENT_RANGE = initialRange(DAILY_SERIES.days.length);
    render();
  })
  .catch(e => {
    document.getElementById('sub').textContent =
      'Could not load history.json (' + e.message + '). Serve this folder over HTTP — opening the file directly blocks the fetch.';
  });

window.addEventListener('hashchange', () => {
  if (!DATA) return;
  const h = parseHash();
  if (!h.cat) {
    if (document.getElementById('expanddialog')) closeExpand();
    return;
  }
  if (!DAILY_SERIES || !DAILY_SERIES.categories[h.cat]) return;
  if (h.range) CURRENT_RANGE = h.range;
  EXPAND_MARK = h.mark;
  renderExpand(h.cat);
});
