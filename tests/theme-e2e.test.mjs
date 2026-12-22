// Playwright E2E: Tools › Theme opens a sheet, picking a scheme changes the
// colors only (and is remembered), and the default is the Slate Amber scheme.
// Run: cd tests && node --test theme-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let APP_URL, server, browser;
before(async () => {
  const html = readFileSync(INDEX_HTML);
  server = createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  APP_URL = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const cssVar = (page, name) => page.evaluate(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

test('default is Slate Amber; Tools › Theme switches schemes and remembers the choice', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.equal(await cssVar(page, '--accent'), '#f0a020');
  assert.equal(await cssVar(page, '--bg-canvas'), '#0a0c0f');

  await page.locator('.mobile-nav-btn[data-nav-tab="tools"]').click();
  await page.locator('#tool-theme').click();
  const ids = await page.locator('#modal-body [data-theme-id]').evaluateAll(els => els.map(e => e.dataset.themeId));
  assert.deepEqual(ids, ['default', 'dark-amber', 'dark-sage', 'dark-clay', 'dark-steel', 'light-amber', 'light-sage', 'light-clay', 'light-steel']);

  await page.locator('[data-theme-id="light-sage"]').click();
  assert.equal(await page.locator('[data-theme-id="light-sage"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await cssVar(page, '--accent'), '#47723f');
  assert.equal(await page.evaluate(() => localStorage.getItem('squadbench_theme_v1')), 'light-sage');

  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.equal(await cssVar(page, '--accent'), '#47723f');

  await page.locator('.mobile-nav-btn[data-nav-tab="tools"]').click();
  await page.locator('#tool-theme').click();
  await page.locator('[data-theme-id="default"]').click();
  assert.equal(await cssVar(page, '--accent'), '#f0a020');
  await page.close();
});
