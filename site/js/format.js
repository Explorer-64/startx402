const SERIES = ['--s1','--s2','--s3','--s4','--s5','--s6','--s7'];
const OTHER = '--s8';
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const tip = document.getElementById('tip');

const pct = v => Math.round(v * 100) + '%';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// A sampled wallet's payers were never enumerated; show unknown rather than a count.
// Lead with the verified figure — raw counts include catalogue-wide probers and DEX
// contracts, which are not buyers. The raw number stays available on hover.
const payerText = d => d.payers == null ? '—'
  : num(d.verified_payers != null ? d.verified_payers : d.payers) + (d.payers_partial ? '+' : '');
const payerTitle = d => {
  if (d.payers == null) return 'never enumerated — this wallet was estimated by block sampling';
  const v = d.verified_payers;
  if (v == null || v === d.payers) return `${num(d.payers)} distinct payers`;
  return `${num(d.payers)} raw payers, ${num(d.payers - v)} discounted as `
       + `catalogue-wide probers or infrastructure contracts`;
};
// Independent revenue: dollars from wallets with no traceable tie to the seller. The
// excluded buckets are named individually on hover because "82% independent" invites
// exactly one question, and self-testing vs. funded-buyer vs. DEX are different answers.
const EXCL = { self: 'paid by the seller itself', circular: 'from payers the seller funded',
               prober: 'from catalogue-wide probers', infra: 'from infrastructure contracts' };
const indepText = d => d.independent_usdc == null ? '—'
  : money(d.independent_usdc) + (d.independent_share != null && d.independent_share < 0.995
      ? ` (${Math.round(d.independent_share * 100)}%)` : '');
const indepCls = d => d.independent_share != null && d.independent_share < 0.67 ? ' down' : '';
const indepTitle = d => {
  if (d.independent_usdc == null) return 'not attributed — this wallet was estimated by block sampling';
  const parts = Object.entries(d.nonindep || {}).map(([k, v]) => `${money(v)} ${EXCL[k] || k}`);
  return parts.length
    ? `excluded: ${parts.join('; ')}`
    : 'every dollar came from an independent payer';
};
// Average transfer size. On its own it is trivia; against the seller's own advertised
// price it is the sharpest diagnostic on the page — an $0.25 listing receiving $2,120
// transfers is not selling that listing. Reported without a colour flag on purpose:
// prepaid-credit models produce large transfers legitimately (a transcription seller
// selling session blocks reads identically to a treasury shuttle), so this hands the
// reader a fact to judge rather than a verdict to trust.
const cents = v => v == null ? '—'
  : v >= 100 ? '$' + Math.round(v).toLocaleString()
  : v >= 1 ? '$' + v.toFixed(2)
  : v >= 0.01 ? '$' + v.toFixed(3)
  : '$' + v.toFixed(4);
const avgTitle = d => {
  if (d.avg_tx == null) return 'no transactions in this window';
  const parts = [`${cents(d.avg_tx)} average per transfer`];
  if (d.estimated) parts.push('transaction count is estimated by sampling');
  if (d.max_price) {
    const r = d.avg_tx / d.max_price;
    parts.push(`listed at up to ${cents(d.max_price)} per call`);
    if (r >= 5) parts.push(`${r < 10 ? r.toFixed(1) : Math.round(r).toLocaleString()}x the listed price `
      + `— either prepaid credit, or money arriving that is not per-call revenue`);
  }
  return parts.join(' · ');
};
const money = v => v >= 1000 ? '$' + Math.round(v).toLocaleString()
  : v >= 1 ? '$' + v.toFixed(2)
  : v > 0 ? '$' + v.toFixed(2) : '$0';
const compact = v => v >= 1e6 ? '$' + (v/1e6).toFixed(1) + 'M'
  : v >= 1e3 ? '$' + Math.round(v/1e3) + 'k'
  : v >= 1 ? '$' + Math.round(v) : '$' + v.toFixed(2);
const num = v => v.toLocaleString();

function showTip(e, html) {
  tip.innerHTML = html;
  tip.style.opacity = '1';
  const r = tip.getBoundingClientRect();
  let x = e.clientX + 14, y = e.clientY + 14;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
}
const hideTip = () => { tip.style.opacity = '0'; };

const FLOOR = 0.01;
const lg = v => Math.log10(Math.max(v, FLOOR));

function el(tag, attrs, kids) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in (attrs || {})) n.setAttribute(k, attrs[k]);
  (kids || []).forEach(c => n.appendChild(c));
  return n;
}
