// End-to-end test of the barcode scanner, using a fake camera that films a real EAN-13.
// Run: cd tests && npm install && npx playwright install chromium && node --test barcode-scan-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const VIDEO = join(here, 'fixtures', 'ean13-5011921141531.y4m');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.gz': 'application/gzip' };

let server, base, browser;
before(async () => {
  server = createServer((req, res) => {
    let p = join(root, decodeURIComponent(req.url.split('?')[0]));
    if (p.endsWith('/')) p = join(p, 'index.html');
    if (!p.startsWith(root) || !existsSync(p) || !statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' });
    res.end(readFileSync(p));
  }).listen(0);
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${VIDEO}`]
  });
});
after(async () => { await browser?.close(); server?.close(); });

async function openScanner() {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, permissions: ['camera'], serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { delete window.BarcodeDetector; }); // force the bundled decoder
  await page.goto(base);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('[data-nav-tab="paints"]:visible').first().click();
  await page.locator('[aria-label="More ways to add paints"]').click();
  await page.locator('#btn-scan-barcodes').click();
  return { page, errors };
}

test('scanning an unknown pot asks which paint, then remembers the barcode', async () => {
  const { page, errors } = await openScanner();
  // The resolver appears once the fake camera's barcode is decoded.
  await page.locator('#bc-search').waitFor({ timeout: 20000 });
  assert.match(await page.locator('#bc-panel').innerText(), /5011921141531/);
  await page.locator('#bc-search').fill('Mephiston Red');
  await page.locator('[data-bc-pick="0"]').first().click();
  await page.locator('#bc-log .card').first().waitFor();
  assert.match(await page.locator('#bc-log').innerText(), /(Added to rack|Already in rack): Mephiston Red/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('squadbench-barcodes')));
  assert.ok(saved['5011921141531']);
  assert.deepEqual(errors, []);
});

test('typing a barcode that is already on a rack paint restocks it without asking', async () => {
  const { page } = await openScanner();
  await page.locator('#bc-search').waitFor({ timeout: 20000 });
  await page.locator('#bc-search').fill('Abaddon Black');
  await page.locator('[data-bc-pick="0"]').first().click();
  await page.locator('#bc-log .card').first().waitFor();
  await page.locator('#bc-manual-input').fill('5011921141531');
  await page.locator('#bc-manual button[type=submit]').click();
  await page.locator('#bc-log .card').nth(1).waitFor();
  assert.match(await page.locator('#bc-log').innerText(), /Already in rack: Abaddon Black/);
  assert.equal(await page.locator('#bc-search').count(), 0);
});

test('closing the scanner releases the camera', async () => {
  const { page } = await openScanner();
  await page.locator('#bc-video').waitFor();
  await page.waitForFunction(() => document.getElementById('bc-video').srcObject?.active);
  await page.evaluate(() => { window.__tracks = document.getElementById('bc-video').srcObject.getTracks(); });
  await page.locator('#bc-done').click();
  assert.equal(await page.evaluate(() => window.__tracks.every(t => t.readyState === 'ended')), true);
});
