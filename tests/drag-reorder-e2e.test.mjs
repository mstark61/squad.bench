// Playwright E2E: a dragged queue row never stays lifted, even when the finger
// lifts away from the handle.
// Run: cd tests && node --test drag-reorder-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const APP_URL = pathToFileURL(INDEX_HTML).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('dragging a queued task up, then letting go off the handle, drops it cleanly', async () => {
  const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.getByRole('tab', { name: /Queue/ }).or(page.getByRole('button', { name: /^Queue/ })).first().click();
  const ids = () => page.locator('[data-queue-id]').evaluateAll(els => els.map(e => e.dataset.queueId));
  const before = await ids();

  const grip = page.locator('[data-queue-grip]').nth(3);
  await grip.scrollIntoViewIfNeeded();
  await page.evaluate(() => { scrollBy(0, 150); document.querySelectorAll('.toast-item').forEach(t => t.remove()); });
  const from = await grip.boundingBox();
  const to = await page.locator('[data-queue-grip]').nth(1).boundingBox();
  const touch = await context.newCDPSession(page);
  const send = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  const end = to.y + 4;
  await send('touchStart', x, y);
  for (let i = 1; i <= 10; i++) await send('touchMove', x, y + (end - y) * i / 10);
  await send('touchMove', x + 120, end);
  await send('touchEnd');

  await page.waitForFunction(first => document.querySelectorAll('[data-queue-id]')[1].dataset.queueId === first, before[3]);
  assert.equal(await page.locator('.hq-item.dragging').count(), 0);
  assert.equal(await page.locator('.hq-item[style*="transform"]').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});
