/* ---------- small multiples: legacy name kept for render() ---------- */
function smallMultiples(host, scans) {
  if (DAILY_SERIES) {
    dailyMultiples(host, DAILY_SERIES, scans, CURRENT_RANGE);
    return;
  }
  weeklyMultiples(host, scans);
}

/* ---------- tables ---------- */
const FLAG_LABEL = { circular: 'linked-funding', self: 'self-paid', infra: 'infra', prober: 'prober' };
function indepFlag(r) {
  if (r.independent_share == null || r.independent_share >= 0.67 || !r.nonindep) return '';
  const top = Object.entries(r.nonindep).sort((a, b) => b[1] - a[1])[0];
  if (!top) return '';
  return `<span class="flag-pill">${FLAG_LABEL[top[0]] || top[0]}</span>`;
}

function walletTable(host, scan) {
  // Ranked by x402 where available, with unflagged (>=67% independent) wallets first
  // so wallets excluded under automated heuristics are never crowned #1 earner.
  const hasX = scan.top_wallets.some(r => r.x402_usdc);
  const byVol = (a, b) => hasX ? (b.x402_usdc || 0) - (a.x402_usdc || 0) : b.usdc - a.usdc;
  const all = [...scan.top_wallets].sort(byVol).slice(0, 25);
  const isFlagged = r => r.independent_share != null && r.independent_share < 0.67;
  const unflagged = all.filter(r => !isFlagged(r));
  const flagged = all.filter(isFlagged);
  const cols = hasX ? 9 : 8;
  const rowHtml = r => `
      <tr>
        <td title="${r.wallet}">${r.wallet.slice(0, 10)}…<div class="desc">${(r.label || '').replace(/</g, '&lt;')}</div></td>
        <td>${r.category}</td>
        ${hasX ? `<td class="num" title="${r.usdc > 0 ? Math.round((r.x402_usdc || 0) / r.usdc * 100) : 0}% of this wallet's inflow was paid through an x402 route">${money(r.x402_usdc || 0)}</td>` : ''}
        <td class="num" style="${hasX ? 'opacity:.7' : ''}">${money(r.usdc)}${r.estimated ? ' *' : ''}</td>
        <td class="num${indepCls(r)}" title="${indepTitle(r)}">${indepText(r)}${r.self_paid ? ' ⟳' : ''}${indepFlag(r)}</td>
        <td class="num">${num(r.txs)}</td>
        <td class="num" title="${avgTitle(r)}">${cents(r.avg_tx)}</td>
        <td class="num" title="${payerTitle(r)}">${payerText(r)}${r.paid_by_infra ? ' &#9888;' : ''}</td>
        <td class="num">${num(r.endpoints)}</td>
      </tr>`;
  const divider = flagged.length
    ? `<tr><td colspan="${cols}" style="background:var(--plane);color:var(--muted);font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;padding:9px 10px">Flagged under automated heuristics (&lt;67% independent · excluded ≠ fraudulent)</td></tr>`
    : '';
  host.innerHTML = `<thead><tr>
      <th>Wallet</th><th>Category</th>
      ${hasX ? '<th title="Transfers settled by a gasless EIP-3009 authorization — actually paid through an x402 route.">x402 / 7d</th>' : ''}
      <th title="Every USDC transfer arriving at this address, x402 or not.">Inflow / 7d</th>
      <th title="Of that USDC, the part sent by wallets independent of the seller. Hover a value for what was excluded and why.">Independent</th>
      <th>Txs</th>
      <th title="Settled USDC divided by transfers. Hover a value to compare it against the price the seller advertises.">Avg / tx</th>
      <th title="Distinct paying wallets, excluding catalogue-wide probers and infrastructure contracts. Hover a value for the raw count.">Payers</th>
      <th>Endpoints</th>
    </tr></thead><tbody>${unflagged.map(rowHtml).join('')}${divider}${flagged.map(rowHtml).join('')}</tbody>`;
}

function catTable(host, scan) {
  const rows = Object.entries(scan.categories).sort((a, b) => b[1].usdc - a[1].usdc);
  host.innerHTML = `<thead><tr>
      <th>Category</th><th>USDC / 7d</th>
      <th title="Of that USDC, the part sent by wallets independent of the seller">Independent</th>
      <th>Txs</th>
      <th title="Settled USDC divided by transfers — the category's typical payment size">Avg / tx</th>
      <th title="Distinct paying wallets, excluding catalogue-wide probers and infrastructure contracts. Hover a value for the raw count.">Payers</th>
      <th title="Share of the category's USDC going to its single biggest wallet">1-wallet share</th>
      <th>Active</th><th>Wallets</th>
    </tr></thead><tbody>${rows.map(([n, d], i) => {
      const conc = d.top_share == null ? '—' : pct(d.top_share);
      const heavy = d.top_share != null && d.top_share >= 0.9;
      // A category holding a sampled wallet has no attribution for that wallet's money, so
      // its independent figure is a floor, not a share. Shown as "≥" and never flagged
      // red — unmeasured must not read as measured-and-bad.
      const ish = d.usdc > 0 && !d.independent_partial && d.independent_usdc != null
        ? d.independent_usdc / d.usdc : null;
      return `
      <tr>
        <td>${n}</td>
        <td class="num">${money(d.usdc)}</td>
        <td class="num${ish != null && ish < 0.67 ? ' down' : ''}"
            title="${d.independent_partial
              ? 'a floor only — this category contains a wallet whose volume was estimated by sampling and could not be attributed to payers'
              : ish == null ? 'not attributed'
              : Math.round(ish * 100) + '% of the USDC in this category came from independent payers'}">${
          d.independent_usdc == null ? '—'
            : (d.independent_partial ? '&ge;' : '') + money(d.independent_usdc)}</td>
        <td class="num">${num(d.txs)}</td>
        <td class="num" title="${avgTitle(d)}">${cents(d.avg_tx)}</td>
        <td class="num" title="${payerTitle(d)}">${payerText(d)}</td>
        <td class="num"${d.top_label ? ` title="${(d.top_label || '').replace(/</g, '&lt;').replace(/"/g, '&quot;')}"` : ''}
            style="${heavy ? 'font-weight:600' : ''}">${conc}</td>
        <td class="num">${num(d.active)}</td>
        <td class="num">${num(d.wallets)}</td>
      </tr>`; }).join('')}</tbody>`;
}
