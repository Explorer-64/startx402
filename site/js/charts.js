/* ---------- horizontal bars, log scale ---------- */
function barChart(host, cats) {
  const rows = Object.entries(cats).sort((a, b) => b[1].usdc - a[1].usdc);
  const RH = 26, PAD_L = 132, PAD_R = 62, PAD_T = 26, PAD_B = 8;
  const W = 860, H = PAD_T + rows.length * RH + PAD_B;
  const plotW = W - PAD_L - PAD_R;
  const max = Math.max(...rows.map(r => r[1].usdc), 10);
  const lo = lg(FLOOR), hi = lg(max * 1.15);
  const x = v => PAD_L + (lg(v) - lo) / (hi - lo) * plotW;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, role: 'img',
    'aria-label': 'Total USDC inflow by category, log scale' });

  [0.01, 1, 100, 10000, 1000000].filter(t => t <= max * 1.15).forEach(t => {
    svg.appendChild(el('line', { x1: x(t), x2: x(t), y1: PAD_T - 8, y2: H - PAD_B, class: 'gridline' }));
    const lb = el('text', { x: x(t), y: PAD_T - 13, class: 'tick', 'text-anchor': 'middle' });
    lb.textContent = compact(t);
    svg.appendChild(lb);
  });

  // One hue: every bar is directly labelled, so colour would carry no information
  // here. Series colour is reserved for the trend chart, where it identifies a line.
  const color = cssv('--s1');

  rows.forEach(([name, d], i) => {
    const y = PAD_T + i * RH;
    const w = Math.max(x(d.usdc) - PAD_L, d.usdc > 0 ? 2 : 0);

    const lbl = el('text', { x: PAD_L - 10, y: y + RH / 2 + 4, class: 'catlabel', 'text-anchor': 'end' });
    lbl.textContent = name;
    svg.appendChild(lbl);

    const bar = el('rect', { x: PAD_L, y: y + 5, width: w, height: RH - 12, rx: 4, fill: color });
    bar.style.cursor = 'default';
    bar.addEventListener('mousemove', e => showTip(e,
      `<div class="t">${name}</div>
       <div class="r">${money(d.usdc)} settled / 7d</div>
       ${d.independent_usdc != null ? `<div class="r">${money(d.independent_usdc)} from independent payers</div>` : ''}
       <div class="r">${num(d.txs)} txs · ${cents(d.avg_tx)} avg · ${payerText(d)} payers</div>
       <div class="r">${d.active}/${d.wallets} wallets active</div>
       ${d.top_share != null ? `<div class="r">top wallet = ${pct(d.top_share)} of category</div>` : ''}`));
    bar.addEventListener('mouseleave', hideTip);
    svg.appendChild(bar);

    const val = el('text', { x: PAD_L + w + 8, y: y + RH / 2 + 4, class: 'barlabel' });
    val.textContent = money(d.usdc);
    svg.appendChild(val);
  });

  host.innerHTML = '';
  host.appendChild(svg);
}

/* ---------- headline: total vs contestable ----------
   Two series only. The whole board is dominated by one incumbent and by wallets whose
   volume is estimated rather than enumerated; plotting the total alone hides the fact
   that everything underneath it moves differently. */
function headlineChart(host, legendHost, hintEl, scans) {
  host.innerHTML = ''; legendHost.innerHTML = '';

  // x402 leads; inflow is drawn behind it as a reference, because the GAP between them is
  // the finding. Inflow is every dollar arriving at a payTo address — swaps, invoices,
  // personal transfers — and for most large wallets it is almost entirely not x402
  // (one took $123,616 in a week of which $53 came through its x402 route).
  const totals = scans.map(s => s.totals.usdc);
  const hasX = scans.some(s => s.totals.x402_usdc);
  const x402 = scans.map(s => s.totals.x402_usdc || 0);
  const hasIndep = scans.some(s => s.totals.independent_usdc);
  const indep = scans.map(s => s.totals.independent_usdc || 0);
  const contest = scans.map(s => {
    const rows = s.top_wallets || [];
    const real = rows.filter(r => !r.estimated);
    // On the independent basis an unattributed wallet contributed nothing to the total,
    // so it must be subtracted as nothing — deducting its gross would remove money that
    // was never added.
    const base = r => !hasIndep ? r.usdc : (r.independent_usdc || 0);
    const leader = real.length ? Math.max(...real.map(base)) : 0;
    const sampled = rows.filter(r => r.estimated).reduce((t, r) => t + base(r), 0);
    const gross = hasIndep ? s.totals.independent_usdc : s.totals.usdc;
    return Math.max(gross - sampled - leader, 0);
  });

  hintEl.textContent = scans.length < 2
    ? 'A trend needs at least two scans.'
    : (hasX
        ? 'USDC per 7-day window. "Paid via x402" counts only transfers settled by a gasless '
          + 'EIP-3009 authorization — the mechanism x402 pays through. "All inflow" is every '
          + 'dollar arriving at these addresses, most of which was never paid for a listing. '
          + 'The remaining lines are subsets of ALL INFLOW, not of x402: "independent" drops '
          + 'dollars sent by the seller itself, by a payer it funded, by a catalogue-wide '
          + 'prober or by an infrastructure contract, and "contestable" also removes the '
          + 'largest earner and any sampled wallet.'
        : 'Settled USDC per 7-day window. "Independent" drops every dollar sent by the seller '
          + 'itself, by a payer the seller funded, by a catalogue-wide prober, or by an '
          + 'infrastructure contract. "Contestable" then also removes the single largest earner '
          + 'and any wallet estimated by sampling — what remains is money a new entrant could '
          + 'realistically compete for.');

  if (scans.length < 2) {
    const d = document.createElement('div');
    d.className = 'empty';
    d.textContent = 'Only one scan on record — run the pipeline again to start a trend.';
    host.appendChild(d);
    return;
  }

  const series = [
    ...(hasX ? [{ name: 'Paid via x402', color: cssv('--s1'), vals: x402, lead: true }] : []),
    { name: hasX ? 'All inflow (not all x402)' : 'All settled USDC',
      color: cssv(hasX ? '--s8' : '--s1'), vals: totals, faint: hasX },
    ...(hasIndep ? [{ name: 'Independent — of all inflow', color: cssv('--s3'), vals: indep, faint: hasX }] : []),
    { name: 'Contestable — of all inflow', color: cssv('--s2'), vals: contest, faint: hasX },
  ];
  series.forEach(s => {
    const sp = document.createElement('span');
    sp.innerHTML = `<i class="sw" style="background:${s.color}${s.faint ? ';opacity:.55' : ''}"></i>${s.name}`;
    if (s.faint) sp.style.opacity = '.75';
    legendHost.appendChild(sp);
  });

  const PAD_L = 62, PAD_R = 18, PAD_T = 14, PAD_B = 34;
  const W = 860, H = 300, plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;
  const max = Math.max(...totals) * 1.1;              // linear: the two series are same order
  const X = i => PAD_L + i / (scans.length - 1) * plotW;
  const Y = v => PAD_T + plotH - (v / max) * plotH;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, role: 'img',
    'aria-label': 'Total and contestable settled USDC per week' });

  const step = Math.pow(10, Math.floor(Math.log10(max))) / 2;
  for (let t = 0; t <= max; t += step) {
    svg.appendChild(el('line', { x1: PAD_L, x2: PAD_L + plotW, y1: Y(t), y2: Y(t), class: 'gridline' }));
    const lb = el('text', { x: PAD_L - 8, y: Y(t) + 4, class: 'tick', 'text-anchor': 'end' });
    lb.textContent = compact(t);
    svg.appendChild(lb);
  }
  scans.forEach((s, i) => {
    if (scans.length > 8 && i % 2) return;
    const lb = el('text', { x: X(i), y: H - 12, class: 'tick', 'text-anchor': 'middle' });
    lb.textContent = s.date.slice(5);
    svg.appendChild(lb);
  });

  // Reference lines are drawn first and thinner so the x402 line reads as the subject
  // rather than as one of four equals.
  [...series].sort((a, b) => (a.lead ? 1 : 0) - (b.lead ? 1 : 0)).forEach(s => {
    svg.appendChild(el('path', {
      d: s.vals.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(' '),
      fill: 'none', stroke: s.color, 'stroke-width': s.faint ? 1.5 : 2,
      opacity: s.faint ? 0.55 : 1,
      'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    if (s.faint) return;
    s.vals.forEach((v, i) => svg.appendChild(el('circle', {
      cx: X(i), cy: Y(v), r: 3.5, fill: s.color,
      stroke: cssv('--surface-1'), 'stroke-width': 2 })));
  });

  const cross = el('line', { x1: 0, x2: 0, y1: PAD_T, y2: PAD_T + plotH, class: 'axisline', opacity: 0 });
  svg.appendChild(cross);
  const hit = el('rect', { x: PAD_L, y: PAD_T, width: plotW, height: plotH, fill: 'transparent' });
  hit.addEventListener('mousemove', e => {
    const box = svg.getBoundingClientRect();
    let i = Math.round(((e.clientX - box.left) / box.width * W - PAD_L) / plotW * (scans.length - 1));
    i = Math.max(0, Math.min(scans.length - 1, i));
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('opacity', 1);
    showTip(e, `<div class="t">${scans[i].date}</div>` + series.map(s =>
      `<div class="r"><i class="sw" style="display:inline-block;background:${s.color}"></i> ${money(s.vals[i])}</div>`).join(''));
  });
  hit.addEventListener('mouseleave', () => { hideTip(); cross.setAttribute('opacity', 0); });
  svg.appendChild(hit);
  host.appendChild(svg);
}
