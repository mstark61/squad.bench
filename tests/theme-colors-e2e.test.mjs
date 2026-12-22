// Theme checks in the real app: text stays readable in every theme, shared
// borders and corners draw, and looping animations stop for Reduce Motion.
// Run: cd tests && node --test theme-colors-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const html = readFileSync(INDEX_HTML, 'utf8');
const APP_URL = pathToFileURL(INDEX_HTML).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openApp(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return page;
}

test('every CSS variable used without a fallback is defined', () => {
  const defined = new Set([...html.matchAll(/(--[\w-]+)["']?\s*:/g)].map(m => m[1]));
  for (const m of html.matchAll(/setProperty\(['"](--[\w-]+)/g)) defined.add(m[1]);
  const missing = new Set([...html.matchAll(/var\((--[\w-]+)\s*\)/g)].map(m => m[1]).filter(v => !defined.has(v)));
  assert.deepEqual([...missing], []);
});

test('status text has at least 4.5:1 contrast in all nine themes', async () => {
  const page = await openApp();
  const results = await page.evaluate(() => {
    const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    // Paints the layers in order, so transparent and color-mix() values resolve to what is seen.
    const paint = (...layers) => {
      ctx.clearRect(0, 0, 1, 1);
      for (const c of layers) { ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); }
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lum = rgb => {
      const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const host = document.createElement('div');
    host.style.background = 'var(--bg-surface)';
    host.innerHTML = `
      <div class="toast-item toast-success">Saved</div>
      <div class="toast-item toast-error">Failed</div>
      <div class="sw-strategy-callout">Tip</div>
      <span class="sw-badge top">#1</span>
      <div class="bulk-select-bar">Text</div>
      <strong class="bulk-select-bar" style="color:var(--accent-text)">2 selected</strong>
      <p style="color:var(--ok-t)">12</p>
      <p style="color:var(--vio-t)">500</p>`;
    // Transitions would report a color part-way between two themes.
    host.querySelectorAll('*').forEach(el => { el.style.transition = 'none'; });
    document.body.append(host);
    const out = [];
    for (const theme of window.__SB_THEMES) {
      window.__sbApplyTheme(theme.id);
      const page = getComputedStyle(host).backgroundColor;
      for (const el of host.children) {
        const cs = getComputedStyle(el);
        const a = lum(paint(page, cs.backgroundColor));
        const b = lum(paint(page, cs.backgroundColor, cs.color));
        out.push({ theme: theme.id, el: `${el.className || el.getAttribute('style')}`, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) });
      }
    }
    host.remove();
    return out;
  });
  assert.equal(results.length, 9 * 8);
  assert.deepEqual(results.filter(r => r.ratio < 4.5), []);
  await page.context().close();
});

test('stats and banners do not hardcode light-on-dark text colors', () => {
  // Light text is fine only on the dark photo badges, which set their own background.
  const bad = html.split('\n').filter(line =>
    /[^-]color:\s*#(a7f3d0|fecdd3|34d399|d8b4fe|93c5fd|fef3c7)\b/i.test(line)
    && !/background:rgba\(0,0,0,0\.75\)/.test(line)
    && !/\.ra-h-in_stock/.test(line));
  assert.deepEqual(bad, []);
});

test('palette tools and the photo viewport draw their borders and corners', async () => {
  const page = await openApp();
  const styles = await page.evaluate(() =>
    ['pv-toolbar', 'pv-stage', 'pal-swatch-card', 'pal-value-bar', 'pg-seg', 'pal-saved-card'].map(cls => {
      const el = document.createElement('div');
      el.className = cls;
      document.body.append(el);
      const cs = getComputedStyle(el);
      const r = { cls, border: cs.borderTopWidth, radius: cs.borderTopLeftRadius, bg: cs.backgroundColor };
      el.remove();
      return r;
    }));
  for (const s of styles) {
    assert.equal(s.border, '1px', `${s.cls} border`);
    assert.notEqual(s.radius, '0px', `${s.cls} corners`);
    assert.notEqual(s.bg, 'rgba(0, 0, 0, 0)', `${s.cls} background`);
  }
  await page.context().close();
});

test('pulsing dots stop when Reduce Motion is on', async () => {
  for (const [reducedMotion, running] of [['no-preference', true], ['reduce', false]]) {
    const page = await openApp({ reducedMotion });
    const names = await page.evaluate(() => ['pulse-dot', 'desk-rec-dot live'].map(cls => {
      const el = document.createElement('span');
      el.className = cls;
      document.body.append(el);
      const name = getComputedStyle(el).animationName;
      el.remove();
      return name;
    }));
    assert.deepEqual(names.map(n => n !== 'none'), [running, running], reducedMotion);
    await page.context().close();
  }
});
