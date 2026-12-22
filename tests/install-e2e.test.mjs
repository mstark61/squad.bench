// Playwright E2E: Tools › Add to Home Screen (same steps sheet on iOS and Android,
// hidden when installed or on desktop) and the old one-time pop-up is gone.
// Run: cd tests && node --test install-e2e.test.mjs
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

const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

async function openTools(ctxOpts, init) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...ctxOpts });
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('.mobile-nav-btn[data-nav-tab="tools"]').click();
  return page;
}

test('iOS: no pop-up, Tools entry opens the Share steps sheet', async () => {
  const page = await openTools({ userAgent: IOS_UA });
  await page.waitForTimeout(4500);
  assert.equal(await page.locator('#pwa-ios-tip').count(), 0);
  await page.locator('#tool-install').click();
  assert.match(await page.locator('#modal-body').innerText(), /Add to Home Screen/);
});

test('Android: same instructions-only entry, no native prompt', async () => {
  const page = await openTools({ userAgent: ANDROID_UA });
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = async () => { window.__prompted = true; };
    window.dispatchEvent(e);
  });
  await page.locator('#tool-install').click();
  assert.match(await page.locator('#modal-body').innerText(), /Install app|Add to Home screen/);
  assert.equal(await page.evaluate(() => window.__prompted), undefined);
});

test('desktop: entry is hidden', async () => {
  const page = await openTools({});
  assert.equal(await page.locator('#tool-install').count(), 0);
});

test('hidden when already installed (standalone)', async () => {
  const page = await openTools({ userAgent: IOS_UA }, () => {
    Object.defineProperty(navigator, 'standalone', { value: true });
  });
  assert.equal(await page.locator('#tool-install').count(), 0);
});
