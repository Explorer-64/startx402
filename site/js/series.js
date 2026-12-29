const CLASSES = ['external', 'rail', 'self_test', 'unknown_founder', 'infra'];
const CLASS_CSS = ['--s1', '--s2', '--s3', '--s4', '--s5'];
const CLASS_NAMES = {
  external: 'external', rail: 'rail', self_test: 'self_test',
  unknown_founder: 'unknown founder', infra: 'infra',
};
const RANGE_KEY = 'x402-dashboard-range';
const FOCUSABLE = 'button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])';

function parseHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const r = p.get('range');
  return {
    cat: p.get('cat'),
    range: r === 'all' ? 'all' : r ? String(parseInt(r, 10)) : null,
    mark: p.get('mark') === 'lines' ? 'lines' : 'bars',
  };
}

function writeHash(cat, range, mark) {
  const p = new URLSearchParams();
  if (cat) p.set('cat', cat);
  if (range) p.set('range', range === 'all' ? 'all' : range + 'd');
  if (mark === 'lines') p.set('mark', 'lines');
  location.hash = p.toString();
}

function clearHash() { history.replaceState(null, '', location.pathname + location.search); }

function initialRange(totalDays) {
  const h = parseHash();
  if (h.range && (h.range === 'all' || ['7', '14', '30'].includes(h.range))) return h.range;
  const stored = sessionStorage.getItem(RANGE_KEY);
  if (stored && (stored === 'all' || ['7', '14', '30'].includes(stored))) return stored;
  return '30';
}

function rangeDays(rangeKey, totalDays) {
  return rangeKey === 'all' ? totalDays : Math.min(parseInt(rangeKey, 10), totalDays);
}

function rangeTotalLabel(rangeKey, totalDays) {
  const n = rangeDays(rangeKey, totalDays);
  return `${n}-day total`;
}

function maWindow(n) {
  if (n <= 14) return 3;
  if (n <= 45) return 7;
  return 14;
}

function trailingMA(vals, win) {
  const out = new Array(vals.length).fill(null);
  for (let i = win - 1; i < vals.length; i++) {
    let s = 0;
    for (let j = i - win + 1; j <= i; j++) s += vals[j];
    out[i] = s / win;
  }
  return out;
}


function sliceSeries(series, labels, start, end) {
  const sl = {};
  for (const k of ['usdc', 'x402', ...CLASSES]) {
    if (series[k]) sl[k] = series[k].slice(start, end);
  }
  return { series: sl, labels: labels.slice(start, end) };
}

function changeStats(totals) {
  const n = totals.length;
  if (n <= 6) return { txt: '', cls: 'nc', title: '' };
  const third = Math.max(1, Math.floor(n / 3));
  const first = totals.slice(0, third).reduce((a, b) => a + b, 0);
  const mid = totals.slice(third, 2 * third).reduce((a, b) => a + b, 0);
  const last = totals.slice(-third).reduce((a, b) => a + b, 0);
  if ((first === 0 || last === 0) && mid > 0)
    return { txt: 'spike', cls: 'nc', title: 'First or last third is zero while the middle is not — any percentage would be misleading' };
  if (first > 0) {
    const ch = (last - first) / first * 100;
    const cls = ch > 25 ? 'up' : ch < -25 ? 'down' : 'nc';
    const txt = (ch >= 0 ? '+' : '') + (Math.abs(ch) >= 1000 ? Math.round(ch / 100) / 10 + 'k' : Math.round(ch)) + '%';
    return { txt, cls, title: `Compares sum of first ${third} days vs last ${third} days of the selected range` };
  }
  if (last > 0) return { txt: 'new', cls: 'up', title: 'No activity in the first third of the range' };
  return { txt: 'no baseline', cls: 'nc', title: '' };
}

// The solid part of each bar is what was actually paid through an x402 route; the faint
// part above it is the rest of the money that arrived at the same addresses. A day that
// predates the EIP-3009 filter has no x402 figure at all — falling back to `external`
// there is deliberate, because charting an unmeasured day as zero would draw a flat run
// that reads as "no activity" when it means "not measured".
function leadKey(series) {
  return series.x402 && series.x402.every(v => v != null) ? 'x402' : 'external';
}

function bucketData(labels, series, bucketSize) {
  const lead = series[leadKey(series)] || [];
  if (bucketSize <= 1) {
    const totals = series.usdc;
    const ext = lead;
    const other = totals.map((v, i) => Math.max(v - (ext[i] || 0), 0));
    const classes = Object.fromEntries(CLASSES.map(k => [k, series[k] || []]));
    return { labels, totals, ext, other, classes, bucketSize: 1 };
  }
  const bl = [], totals = [], ext = [], other = [];
  const classes = Object.fromEntries(CLASSES.map(k => [k, []]));
  for (let i = 0; i < labels.length; i += bucketSize) {
    const chunk = series.usdc.slice(i, i + bucketSize);
    const chunkE = lead.slice(i, i + bucketSize);
    bl.push(labels[i] + (bucketSize > 1 ? '…' + labels[Math.min(i + bucketSize - 1, labels.length - 1)].slice(5) : ''));
    totals.push(chunk.reduce((a, b) => a + b, 0));
    ext.push(chunkE.reduce((a, b) => a + (b || 0), 0));
    other.push(Math.max(totals[totals.length - 1] - ext[ext.length - 1], 0));
    CLASSES.forEach(k => classes[k].push(
      (series[k] || []).slice(i, i + bucketSize).reduce((a, b) => a + (b || 0), 0)));
  }
  return { labels: bl, totals, ext, other, classes, bucketSize };
}

function drawStackedBars(svg, opts) {
  const { totals, ext, other, plotL, plotT, plotW, plotH, gap, surface, s1, s8 } = opts;
  const n = totals.length;
  const max = Math.max(...totals, 0.001);
  const barW = plotW / n;
  const yBase = plotT + plotH;

  for (let i = 0; i < n; i++) {
    const e = ext[i], o = other[i];
    if (e + o <= 0) continue;
    const x = plotL + i * barW;
    const bw = Math.max(barW * 0.88, 0.5);
    const xOff = x + (barW - bw) / 2;
    const eh = (e / max) * plotH;
    const oh = (o / max) * plotH;
    const g = e > 0 && o > 0 ? gap : 0;
    if (e > 0) {
      svg.appendChild(el('rect', {
        x: xOff, y: yBase - eh, width: bw, height: Math.max(eh, 0.5), fill: s1,
      }));
    }
    if (g > 0) {
      svg.appendChild(el('rect', {
        x: xOff, y: yBase - eh - g, width: bw, height: g, fill: surface,
      }));
    }
    if (o > 0) {
      svg.appendChild(el('rect', {
        x: xOff, y: yBase - eh - g - Math.max(oh, 0.5), width: bw,
        height: Math.max(oh, 0.5), fill: s8, opacity: 0.55,
      }));
    }
  }
  return max;
}

// One segment per demand class, in CLASS_CSS colours, stacked so the tooltip's top row is
// the bar's top segment. The classes partition the inflow exactly, so bar heights match
// drawStackedBars; only the split differs, and it is the split the tooltip lists.
function drawClassBars(svg, opts) {
  const { totals, classes, plotL, plotT, plotW, plotH } = opts;
  const n = totals.length;
  const max = Math.max(...totals, 0.001);
  const barW = plotW / n;
  const bw = Math.max(barW * 0.88, 0.5);
  const order = CLASSES.map((k, ci) => ({ k, c: cssv(CLASS_CSS[ci]) })).reverse();
  for (let i = 0; i < n; i++) {
    const xOff = plotL + i * barW + (barW - bw) / 2;
    let y = plotT + plotH;
    order.forEach(({ k, c }) => {
      const v = classes[k][i] || 0;
      if (v <= 0) return;
      const h = (v / max) * plotH;
      y -= h;
      svg.appendChild(el('rect', { x: xOff, y, width: bw, height: Math.max(h, 0.5), fill: c }));
    });
  }
}

function drawMALines(svg, maT, maE, plotL, plotT, plotW, plotH, max, s1, s8, n) {
  const X = i => plotL + (i + 0.5) / n * plotW;
  const Y = v => plotT + plotH - (v / max) * plotH;
  const line = (vals, color, sw) => {
    const pts = vals.map((v, i) => v == null ? null : `${X(i)},${Y(v)}`).filter(Boolean);
    if (pts.length < 2) return;
    svg.appendChild(el('path', {
      d: 'M' + pts.join(' L'), fill: 'none', stroke: color,
      'stroke-width': sw, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
    }));
  };
  line(maT, s8, 1.5);
  line(maE, s1, 2);
}
