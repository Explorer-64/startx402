/* ---------- daily category panels ---------- */
function dailyMultiples(host, daily, scans, rangeKey) {
  host.innerHTML = '';
  const totalDays = daily.days.length;
  const nDays = rangeDays(rangeKey, totalDays);
  const start = totalDays - nDays;
  const win = maWindow(nDays);
  const maLbl = `${win}d avg`;
  const latest = scans[scans.length - 1];

  const names = Object.keys(daily.categories).sort((a, b) => {
    const sa = daily.categories[a].usdc.reduce((s, v) => s + v, 0);
    const sb = daily.categories[b].usdc.reduce((s, v) => s + v, 0);
    return sb - sa;
  });

  const s1 = cssv('--s1'), s8 = cssv('--s8'), surface = cssv('--surface-1');
  const W = 168, H = 58, P = 4, plotH = H - 2 * P;

  names.forEach(name => {
    const full = daily.categories[name];
    if (!full.usdc.some(v => v > 0)) return;

    const { series, labels } = sliceSeries(full, daily.days, start, totalDays);
    const totalSum = series.usdc.reduce((a, b) => a + b, 0);
    const ch = changeStats(series.usdc);
    const sampled = (latest.top_wallets || []).some(r => r.estimated && r.category === name);

    const card = document.createElement('div');
    card.className = 'card';

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'cn';
    titleBtn.textContent = name;
    titleBtn.title = name;
    titleBtn.setAttribute('aria-expanded', 'false');
    titleBtn.addEventListener('click', () => openExpand(name, titleBtn));

    const cv = document.createElement('div');
    cv.className = 'cv';
    cv.textContent = compact(totalSum);
    const cr = document.createElement('div');
    cr.className = 'cr';
    cr.textContent = rangeTotalLabel(rangeKey, totalDays);
    const cd = document.createElement('div');
    cd.className = 'cd ' + ch.cls;
    cd.textContent = ch.txt;
    if (ch.title) cd.title = ch.title;

    card.appendChild(titleBtn);
    card.appendChild(cv);
    card.appendChild(cr);
    card.appendChild(cd);

    const plotW = W - 2 * P;
    let bucketSize = 1;
    if (plotW / labels.length < 1.5)
      bucketSize = Math.ceil(labels.length / Math.floor(plotW / 1.5));
    const bd = bucketData(labels, series, bucketSize);
    const maT = trailingMA(bd.totals, Math.min(win, bd.totals.length));
    const maE = trailingMA(bd.ext, Math.min(win, bd.ext.length));

    const dir = ch.txt === 'spike' ? 'spike pattern' : ch.txt || 'flat';
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, role: 'img',
      'aria-label': `${name}, ${rangeTotalLabel(rangeKey, totalDays)}, ${dir}, ${maLbl}${bd.bucketSize > 1 ? ', ' + bd.bucketSize + '-day bars' : ''}` });

    drawStackedBars(svg, {
      totals: bd.totals, ext: bd.ext, other: bd.other,
      plotL: P, plotT: P, plotW, plotH, gap: 2, surface, s1, s8,
    });
    const max = Math.max(...bd.totals, 0.001);
    drawMALines(svg, maT, maE, P, P, plotW, plotH, max, s1, s8, bd.totals.length);
    card.appendChild(svg);

    const ml = document.createElement('div');
    ml.className = 'malbl';
    ml.textContent = maLbl + (bd.bucketSize > 1 ? ` · ${bd.bucketSize}-day bars` : '');
    card.appendChild(ml);

    if (sampled) {
      const w = document.createElement('div');
      w.className = 'warn';
      w.textContent = 'includes sampled wallet — shape unreliable';
      card.appendChild(w);
    }

    const peakI = series.usdc.indexOf(Math.max(...series.usdc));
    const tail = Math.min(7, labels.length);
    const lk = leadKey(series);
    const lead = series[lk] || [];
    const leadName = lk === 'x402' ? 'paid via x402' : 'external';
    card.addEventListener('mousemove', e => {
      const peak = series.usdc[peakI];
      const leadSum = lead.reduce((a, b) => a + (b || 0), 0);
      const totSum = series.usdc.reduce((a, b) => a + b, 0);
      showTip(e,
        `<div class="t">${name} · ${maLbl}${bd.bucketSize > 1 ? ' · ' + bd.bucketSize + '-day bars' : ''}</div>` +
        `<div class="r">${rangeTotalLabel(rangeKey, totalDays)}: ${money(totalSum)} inflow</div>` +
        `<div class="r">peak ${money(peak)} on ${labels[peakI]}</div>` +
        `<div class="r">${money(leadSum)} ${leadName} — ${pct(leadSum / Math.max(totSum, 1e-9))} of it</div>` +
        `<div class="r" style="opacity:.6;margin-top:4px">last ${tail} days · inflow (${leadName})</div>` +
        labels.slice(-tail).map((d, i) => {
          const j = labels.length - tail + i;
          return `<div class="r">${d} — ${money(series.usdc[j])} (${money(lead[j] || 0)})</div>`;
        }).join(''));
    });
    card.addEventListener('mouseleave', hideTip);
    host.appendChild(card);
  });
}

/* ---------- weekly fallback (daily unavailable) ---------- */
function weeklyMultiples(host, scans) {
  host.innerHTML = '';
  const labels = scans.map(s => s.date);
  const latest = scans[scans.length - 1];
  const names = Object.keys(latest.categories)
    .sort((a, b) => (latest.categories[b].usdc || 0) - (latest.categories[a].usdc || 0));
  const n = Math.min(4, Math.max(1, Math.floor(labels.length / 3)));

  names.forEach(name => {
    const vals = scans.map(s => (s.categories[name] || { usdc: 0 }).usdc);
    const ext = scans.map(s => (s.categories[name] || {}).independent_usdc ?? null);
    const hasExt = ext.every(v => v != null);
    const extVals = hasExt ? ext : null;
    if (!vals.some(v => v > 0)) return;

    const totalSum = vals.reduce((a, b) => a + b, 0);
    const first = vals.slice(0, n).reduce((a, b) => a + b, 0) / n;
    const last = vals.slice(-n).reduce((a, b) => a + b, 0) / n;
    let cls = 'nc', txt = 'no baseline';
    if (labels.length >= 3) {
      if (first > 0) {
        const ch = (last - first) / first * 100;
        cls = ch > 25 ? 'up' : ch < -25 ? 'down' : 'nc';
        txt = (ch >= 0 ? '+' : '') + (Math.abs(ch) >= 1000 ? Math.round(ch / 100) / 10 + 'k' : Math.round(ch)) + '%';
      } else if (last > 0) { cls = 'up'; txt = 'new'; }
    }

    const W = 168, H = 58, P = 4;
    const max = Math.max(...vals);
    const lo = Math.min(...vals);
    const rng = (max - lo) || 1;
    const X = i => P + i / Math.max(vals.length - 1, 1) * (W - 2 * P);
    const Y = v => H - P - (v - lo) / rng * (H - 2 * P);

    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `<div class="cn" style="cursor:default">${name}</div>
      <div class="cv">${compact(totalSum)}</div>
      <div class="cr">weekly total</div>
      <div class="cd ${cls}">${txt}</div>`;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, role: 'img',
      'aria-label': `${name} weekly trend, ${txt}` });
    const path = vs => vs.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(' ');
    if (extVals && extVals.some((v, i) => Math.abs(v - vals[i]) > 0.005)) {
      svg.appendChild(el('path', { d: path(vals), fill: 'none', stroke: cssv('--s8'),
        'stroke-width': 1.5, opacity: 0.55 }));
      svg.appendChild(el('path', { d: path(extVals), fill: 'none', stroke: cssv('--s1'), 'stroke-width': 2 }));
    } else {
      svg.appendChild(el('path', { d: path(vals), fill: 'none', stroke: cssv('--s1'), 'stroke-width': 2 }));
    }
    card.appendChild(svg);
    host.appendChild(card);
  });
}

/* ---------- range control ---------- */
function syncRangeUI(rangeKey, totalDays) {
  const bar = document.getElementById('rangebar');
  if (!bar) return;
  document.getElementById('rangeall').textContent = 'All';
  bar.querySelectorAll('button').forEach(btn => {
    btn.setAttribute('aria-pressed', btn.dataset.range === rangeKey ? 'true' : 'false');
  });
}

function bindRangeBar(onChange) {
  const bar = document.getElementById('rangebar');
  bar.querySelectorAll('button').forEach(btn => {
    btn.onclick = () => {
      const r = btn.dataset.range;
      onChange(r);
    };
  });
}
