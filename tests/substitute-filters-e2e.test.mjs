// Playwright E2E: the brand and color distance filters on the substitutes window.
// Run: cd tests && node --test substitute-filters-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const dir = mkdtempSync(join(tmpdir(), 'squadbench-sub-filters-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('brand and color distance narrow the substitutes, and survive adding a paint', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const paint = (id, brand, hex) => ({ id, brand, name: id, paintType: 'Base', hex, stock: 'out' });
    store.state.paints = [paint('source_red', 'Vallejo', '#a01016'), paint('twin_red', 'Army Painter', '#a01118'), paint('far_blue', 'Vallejo', '#204060')];
    await store.persist();
    store.notify();
  });
  await page.locator('[data-nav-tab="paints"]:visible').first().click();
  await page.click('[data-paint-subtab="shopping"]');
  await page.click('#view-paints [data-equiv-paint="source_red"]');

  const rack = page.locator('#eq-results section').nth(0);
  const catalog = page.locator('#eq-results section').nth(1);
  const names = section => section.locator('.pr-name').allInnerTexts();
  const brands = async section => [...new Set((await section.locator('.pr-sub').allInnerTexts()).map(t => t.split(' · ')[0]))];
  const slide = value => page.locator('#eq-distance').fill(String(value));

  // Nothing is filtered to start with.
  assert.deepEqual(await names(rack), ['twin_red', 'far_blue']);
  assert.equal(await page.inputValue('#eq-brand'), '');
  assert.equal(await page.innerText('#eq-distance-label'), 'Any');
  assert.equal(await catalog.locator('.eq-row').count(), 8);

  await slide(10);
  assert.equal(await page.innerText('#eq-distance-label'), '90% match or better');
  assert.deepEqual(await names(rack), ['twin_red']);
  for (const t of await catalog.locator('.eq-score strong').allInnerTexts()) assert.ok(parseInt(t, 10) >= 90, t);

  await page.selectOption('#eq-brand', 'Vallejo');
  assert.match(await rack.innerText(), /Nothing this close/);
  await slide(41);
  assert.deepEqual(await names(rack), ['far_blue']);
  assert.deepEqual(await brands(catalog), ['Vallejo']);

  await page.selectOption('#eq-brand', 'Citadel / Warhammer');
  assert.match(await rack.innerText(), /No other Citadel \/ Warhammer paints in your rack/);
  assert.deepEqual(await brands(catalog), ['Citadel / Warhammer']);

  // Adding a match redraws the window; the filters stay as they were.
  await slide(20);
  await catalog.locator('[data-eq-add-rack]').first().click();
  await rack.locator('.eq-row').first().waitFor();
  assert.equal(await page.inputValue('#eq-brand'), 'Citadel / Warhammer');
  assert.equal(await page.inputValue('#eq-distance'), '20');
  assert.equal(await catalog.locator('.badge.stock-in_stock').count(), 1);

  // Opening the window again starts clean.
  await page.click('#modal-close');
  await page.click('#view-paints [data-equiv-paint="source_red"]');
  assert.equal(await page.inputValue('#eq-brand'), '');
  assert.equal(await page.innerText('#eq-distance-label'), 'Any');
  assert.deepEqual(errors, []);
  await page.close();
});
