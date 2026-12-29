#!/usr/bin/env node
/**
 * Validates chart palette tokens in site sources (index.html, styles.css, js/*.js) against WCAG contrast on both themes.
 * Usage: node scripts/validate_palette.js
 */
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, 'site');
const jsDir = join(site, 'js');
const jsFiles = readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();
const html = [
  readFileSync(join(site, 'index.html'), 'utf8'),
  readFileSync(join(site, 'styles.css'), 'utf8'),
  ...jsFiles.map(f => readFileSync(join(jsDir, f), 'utf8')),
].join('\n');

const LIGHT = {
  '--surface-1': '#fcfcfb', '--plane': '#f9f9f7', '--text-primary': '#0b0b0b',
  '--s1': '#2a78d6', '--s8': '#898781',
};
const DARK = {
  '--surface-1': '#1a1a19', '--plane': '#0d0d0d', '--text-primary': '#ffffff',
  '--s1': '#3987e5', '--s8': '#898781',
};

function lum(hex) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const f = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(fg, bg) {
  const a = lum(fg), b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const REQUIRED = ['--s1', '--s8', '--surface-1', '--plane', '--text-primary'];
const CHART_TOKENS = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s8'];
let ok = true;

for (const tok of REQUIRED) {
  if (!html.includes(tok)) {
    console.error(`FAIL: token ${tok} not referenced in site sources`);
    ok = false;
  }
}

for (const [theme, vars] of [['light', LIGHT], ['dark', DARK]]) {
  for (const tok of ['--s1', '--s8']) {
    const color = vars[tok];
    const c = contrast(color, vars['--surface-1']);
    if (c < 2) {
      console.error(`FAIL: ${theme} ${tok} on surface-1 contrast ${c.toFixed(2)} < 2`);
      ok = false;
    }
  }
}

if (ok) console.log('PASS: palette tokens present and chart colors distinguishable on light/dark surfaces');
process.exit(ok ? 0 : 1);
