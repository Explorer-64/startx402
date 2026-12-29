/* ---------- expand modal ---------- */
let EXPAND_TRIGGER = null;
let EXPAND_MARK = 'bars';
let FOCUS_TRAP = null;

function trapFocus(root) {
  const nodes = () => [...root.querySelectorAll(FOCUSABLE)].filter(n => !n.disabled && n.offsetParent !== null);
  FOCUS_TRAP = e => {
    if (e.key !== 'Tab') return;
    const list = nodes();
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  root.addEventListener('keydown', FOCUS_TRAP);
}

function releaseFocusTrap(root) {
  if (FOCUS_TRAP) { root.removeEventListener('keydown', FOCUS_TRAP); FOCUS_TRAP = null; }
}

function openExpand(name, trigger) {
  EXPAND_TRIGGER = trigger;
  const h = parseHash();
  EXPAND_MARK = h.cat === name ? h.mark : 'bars';
  writeHash(name, CURRENT_RANGE, EXPAND_MARK);
  renderExpand(name);
}

function closeExpand() {
  sessionStorage.setItem(RANGE_KEY, CURRENT_RANGE);
  clearHash();
  const root = document.getElementById('modalroot');
  const modal = root.querySelector('.modal');
  if (modal) releaseFocusTrap(modal);
  root.innerHTML = '';
  document.body.style.overflow = '';
  if (EXPAND_TRIGGER) { EXPAND_TRIGGER.focus(); EXPAND_TRIGGER = null; }
  if (DAILY_SERIES) {
    syncRangeUI(CURRENT_RANGE, DAILY_SERIES.days.length);
    dailyMultiples(document.getElementById('multiples'), DAILY_SERIES, DATA.scans, CURRENT_RANGE);
  }
}

function renderExpand(name) {
  const daily = DAILY_SERIES;
  const scans = DATA.scans;
  const latest = scans[scans.length - 1];
  const root = document.getElementById('modalroot');
  const oldModal = root.querySelector('.modal');
  if (oldModal) releaseFocusTrap(oldModal);
  root.innerHTML = '';
  const totalDays = daily.days.length;
  const nDays = rangeDays(CURRENT_RANGE, totalDays);
  const start = totalDays - nDays;
  const full = daily.categories[name];
  const { series, labels } = sliceSeries(full, daily.days, start, totalDays);
  const win = maWindow(nDays);
  const totalSum = series.usdc.reduce((a, b) => a + b, 0);
  const sampled = (latest.top_wallets || []).some(r => r.estimated && r.category === name);
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.addEventListener('click', e => { if (e.target === backdrop) closeExpand(); });

  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.id = 'expanddialog';

  const head = document.createElement('div');
  head.className = 'modal-head';
  const h2 = document.createElement('h2');
  h2.id = 'expandtitle';
  h2.textContent = name;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', closeExpand);
  head.appendChild(h2);
  head.appendChild(closeBtn);
  modal.appendChild(head);
  modal.setAttribute('aria-labelledby', 'expandtitle');

  const rangeRow = document.createElement('div');
  rangeRow.className = 'rangebar';
  ['7', '14', '30', 'all'].forEach(r => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.range = r;
    b.textContent = r === 'all' ? 'All' : r + 'd';
    b.setAttribute('aria-pressed', r === CURRENT_RANGE ? 'true' : 'false');
    b.onclick = () => {
      CURRENT_RANGE = r;
      writeHash(name, r, EXPAND_MARK);
      renderExpand(name);
    };
    rangeRow.appendChild(b);
  });
  modal.appendChild(rangeRow);

  const summary = document.createElement('p');
  summary.className = 'hint';
  summary.style.marginTop = '0';
  summary.textContent = `${money(totalSum)} · ${rangeTotalLabel(CURRENT_RANGE, totalDays)}`;
  modal.appendChild(summary);

  // What this bucket actually contains, placed before the chart on purpose: several
  // category names are misleading (a fuel-price feed sits in verification-trust, an
  // invoice generator in image-tools), and a reader should know that before reading a
  // number rather than after acting on it.
  const notes = (DAILY_SERIES && DAILY_SERIES.category_notes) || {};
  const note = notes[name];
  if (note) {
    const box = document.createElement('div');
    box.className = 'catnote';
    box.innerHTML = `<p>${esc(note.what)}</p>`
      + (note.caveat ? `<p class="cav"><strong>Caveat.</strong> ${esc(note.caveat)}</p>` : '')
      + (DAILY_SERIES.category_notes_general
          ? `<p class="gen">${esc(DAILY_SERIES.category_notes_general)}</p>` : '');
    modal.appendChild(box);
  }

  const markRow = document.createElement('div');
  markRow.className = 'marktoggle';
  ['bars', 'lines'].forEach(m => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-pressed', EXPAND_MARK === m ? 'true' : 'false');
    b.textContent = m === 'bars' ? 'Bars' : 'Lines (log)';
    b.onclick = () => {
      EXPAND_MARK = m;
      writeHash(name, CURRENT_RANGE, EXPAND_MARK);
      renderExpand(name);
    };
    markRow.appendChild(b);
  });
  modal.appendChild(markRow);

  const chartBox = document.createElement('div');
  chartBox.className = 'chartbox';
  const PAD_L = 52, PAD_R = 12, PAD_T = 14, PAD_B = 34;
  const W = Math.max(860, chartBox.clientWidth || 860);
  const H = 320, plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;
  // x402 gets --s7 here because --s1 is the external class in this view.
  const s7 = cssv('--s7'), s8 = cssv('--s8');

  let bucketSize = 1;
  if (plotW / labels.length < 1.5)
    bucketSize = Math.ceil(labels.length / Math.floor(plotW / 1.5));
  const bd = bucketData(labels, series, bucketSize);
  const maT = trailingMA(bd.totals, Math.min(win, bd.totals.length));
  const maLbl = `${win}d avg`;
  const swatch = c => `<i class="sw" style="display:inline-block;background:${c}"></i>`;
  const lineSwatch = c => `<i class="sw" style="display:inline-block;height:2px;vertical-align:middle;background:${c}"></i>`;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, minWidth: 320, role: 'img',
    'aria-label': `${name} ${EXPAND_MARK === 'lines' ? 'log lines' : 'stacked bars'}, ${rangeTotalLabel(CURRENT_RANGE, totalDays)}` });

  const cross = el('line', { x1: 0, x2: 0, y1: PAD_T, y2: PAD_T + plotH, class: 'axisline', opacity: 0 });
  svg.appendChild(cross);

  if (EXPAND_MARK === 'bars') {
    const max = Math.max(...bd.totals, 0.001);
    const Y = v => PAD_T + plotH - (v / max) * plotH;
    const step = Math.pow(10, Math.floor(Math.log10(max)));
    for (let t = 0; t <= max; t += step) {
      svg.appendChild(el('line', { x1: PAD_L, x2: PAD_L + plotW, y1: Y(t), y2: Y(t), class: 'gridline' }));
      const lb = el('text', { x: PAD_L - 6, y: Y(t) + 4, class: 'tick', 'text-anchor': 'end' });
      lb.textContent = compact(t);
      svg.appendChild(lb);
    }
    const tickStep = Math.max(1, Math.floor(bd.labels.length / 8));
    bd.labels.forEach((d, i) => {
      if (i % tickStep && i !== bd.labels.length - 1) return;
      const x = PAD_L + (i + 0.5) / bd.labels.length * plotW;
      const lb = el('text', { x, y: H - 10, class: 'tick', 'text-anchor': 'middle' });
      lb.textContent = d.slice(5);
      svg.appendChild(lb);
    });
    drawClassBars(svg, {
      totals: bd.totals, classes: bd.classes, plotL: PAD_L, plotT: PAD_T, plotW, plotH,
    });
    // Only the inflow average: an x402 line would be one more colour the tooltip's class
    // list does not explain. The x402 share is still given in the tooltip as a figure.
    drawMALines(svg, maT, [], PAD_L, PAD_T, plotW, plotH, max, s7, s8, bd.totals.length);

    const hit = el('rect', { x: PAD_L, y: PAD_T, width: plotW, height: plotH, fill: 'transparent' });
    hit.addEventListener('mousemove', e => {
      const box = svg.getBoundingClientRect();
      let i = Math.floor(((e.clientX - box.left) / box.width * W - PAD_L) / plotW * bd.labels.length);
      i = Math.max(0, Math.min(bd.labels.length - 1, i));
      const x = PAD_L + (i + 0.5) / bd.labels.length * plotW;
      cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('opacity', 1);
      const t = bd.totals[i], ex = bd.ext[i];
      const lName = leadKey(series) === 'x402' ? 'paid via x402' : 'external';
      showTip(e, `<div class="t">${bd.labels[i]}</div><div class="r">${money(t)} inflow</div>` +
        `<div class="r">${money(ex)} ${lName} (${pct(ex / Math.max(t, 1e-9))})</div>` +
        (maT[i] != null ? `<div class="r">${lineSwatch(s8)} ${maLbl} ${money(maT[i])}</div>` : '') +
        `<div class="r" style="opacity:.6;margin-top:4px">demand classes below split the INFLOW, not the x402 subset</div>` +
        CLASSES.map((k, ci) => {
          const v = bd.classes[k][i] || 0;
          return `<div class="r">${swatch(cssv(CLASS_CSS[ci]))} ${CLASS_NAMES[k]} ${money(v)} (${pct(v / Math.max(t, 1e-9))})</div>`;
        }).join('') +
        (bucketSize > 1 ? `<div class="r">${bucketSize}-day bucket</div>` : ''));
    });
    hit.addEventListener('mouseleave', () => { hideTip(); cross.setAttribute('opacity', 0); });
    svg.appendChild(hit);
  } else {
    const pos = bd.totals.filter(v => v > 0);
    const floor = pos.length ? Math.min(...pos) / 3 : 0.01;
    const lo = Math.log10(floor), hi = Math.log10(Math.max(...bd.totals, floor) * 1.1);
    const tf = v => Math.log10(Math.max(v, floor));
    const Y = v => PAD_T + plotH - (tf(v) - lo) / (hi - lo) * plotH;
    const X = i => PAD_L + (i + 0.5) / bd.totals.length * plotW;
    for (let p = Math.floor(lo); p <= Math.ceil(hi); p++) {
      const y = Y(Math.pow(10, p));
      svg.appendChild(el('line', { x1: PAD_L, x2: PAD_L + plotW, y1: y, y2: y, class: 'gridline' }));
      const lb = el('text', { x: PAD_L - 6, y: y + 4, class: 'tick', 'text-anchor': 'end' });
      lb.textContent = compact(Math.pow(10, p));
      svg.appendChild(lb);
    }
    const logLbl = el('text', { x: PAD_L + plotW, y: PAD_T + 10, class: 'tick', 'text-anchor': 'end' });
    logLbl.textContent = 'log';
    svg.appendChild(logLbl);
    const tickStep = Math.max(1, Math.floor(bd.labels.length / 8));
    bd.labels.forEach((d, i) => {
      if (i % tickStep && i !== bd.labels.length - 1) return;
      const lb = el('text', { x: X(i), y: H - 10, class: 'tick', 'text-anchor': 'middle' });
      lb.textContent = d.slice(5);
      svg.appendChild(lb);
    });
    const line = (vals, color) => {
      svg.appendChild(el('path', {
        d: vals.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(' '),
        fill: 'none', stroke: color, 'stroke-width': 2,
      }));
    };
    line(bd.totals, s8);
    line(bd.ext, s7);

    const hit = el('rect', { x: PAD_L, y: PAD_T, width: plotW, height: plotH, fill: 'transparent' });
    hit.addEventListener('mousemove', e => {
      let i = Math.floor(((e.clientX - svg.getBoundingClientRect().left) / svg.getBoundingClientRect().width * W - PAD_L) / plotW * bd.totals.length);
      i = Math.max(0, Math.min(bd.totals.length - 1, i));
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('opacity', 1);
      const t = bd.totals[i];
      showTip(e, `<div class="t">${bd.labels[i]}</div><div class="r">${lineSwatch(s8)} ${money(t)} inflow (log scale)</div>` +
        `<div class="r">${lineSwatch(s7)} ${money(bd.ext[i])} ${leadKey(series) === 'x402' ? 'paid via x402' : 'external'}</div>`);
    });
    hit.addEventListener('mouseleave', () => { hideTip(); cross.setAttribute('opacity', 0); });
    svg.appendChild(hit);
  }

  chartBox.appendChild(svg);
  modal.appendChild(chartBox);

  const comp = document.createElement('div');
  comp.className = 'compstrip';
  comp.innerHTML = '<h3>Class composition — selected range</h3>';
  const sums = {};
  CLASSES.forEach(k => { sums[k] = series[k].reduce((a, b) => a + b, 0); });
  const bar = document.createElement('div');
  bar.className = 'stripbar';
  CLASSES.forEach((k, i) => {
    if (sums[k] <= 0) return;
    const seg = document.createElement('span');
    seg.style.width = pct(sums[k] / Math.max(totalSum, 1e-9));
    seg.style.background = cssv(CLASS_CSS[i]);
    bar.appendChild(seg);
  });
  comp.appendChild(bar);
  const rows = document.createElement('div');
  rows.className = 'striprow';
  CLASSES.forEach((k, i) => {
    if (sums[k] <= 0) return;
    rows.innerHTML += `<span><i class="sw" style="background:${cssv(CLASS_CSS[i])}"></i>${CLASS_NAMES[k]} ${money(sums[k])} (${pct(sums[k] / Math.max(totalSum, 1e-9))})</span>`;
  });
  comp.appendChild(rows);
  modal.appendChild(comp);

  const wallets = (latest.top_wallets || []).filter(w => w.category === name);
  if (wallets.length) {
    const wh = document.createElement('h3');
    wh.style.fontSize = '13px';
    wh.style.color = 'var(--text-secondary)';
    wh.style.margin = '18px 0 8px';
    wh.textContent = 'Top wallets — latest weekly scan (7 days), not the selected range';
    modal.appendChild(wh);
    const scroll = document.createElement('div');
    scroll.className = 'scroll';
    const tbl = document.createElement('table');
    categoryWalletTable(tbl, latest, name);
    scroll.appendChild(tbl);
    modal.appendChild(scroll);
  }

  if (sampled) {
    const w = document.createElement('p');
    w.className = 'modal-warn';
    w.textContent = 'This category includes a wallet estimated by block sampling — daily shape may be unreliable.';
    modal.appendChild(w);
  }
  if (daily.note) {
    const note = document.createElement('p');
    note.className = 'modal-note';
    note.textContent = daily.note;
    modal.appendChild(note);
  }

  backdrop.appendChild(modal);
  root.appendChild(backdrop);
  document.body.style.overflow = 'hidden';
  trapFocus(modal);
  modal.addEventListener('keydown', e => { if (e.key === 'Escape') closeExpand(); });
  closeBtn.focus();
}

function categoryWalletTable(host, scan, category) {
  const rows = scan.top_wallets.filter(r => r.category === category).slice(0, 25);
  host.innerHTML = `<thead><tr>
      <th>Wallet</th><th title="Every USDC transfer arriving at this address, x402 or not.">Inflow / 7d</th>
      <th title="Of that inflow, the part sent by wallets independent of the seller">Independent</th>
      <th>Txs</th>
      <th title="Settled USDC divided by transfers">Avg / tx</th>
      <th title="Distinct paying wallets">Payers</th>
      <th>Endpoints</th>
    </tr></thead><tbody>${rows.map(r => `
      <tr>
        <td title="${r.wallet}">${r.wallet.slice(0, 10)}…<div class="desc">${(r.label || '').replace(/</g, '&lt;')}</div></td>
        <td class="num">${money(r.usdc)}${r.estimated ? ' *' : ''}</td>
        <td class="num${indepCls(r)}" title="${indepTitle(r)}">${indepText(r)}${r.self_paid ? ' ⟳' : ''}</td>
        <td class="num">${num(r.txs)}</td>
        <td class="num" title="${avgTitle(r)}">${cents(r.avg_tx)}</td>
        <td class="num" title="${payerTitle(r)}">${payerText(r)}</td>
        <td class="num">${num(r.endpoints)}</td>
      </tr>`).join('')}</tbody>`;
}
