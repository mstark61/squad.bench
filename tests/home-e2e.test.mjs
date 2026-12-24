// Home screen: Up Next, the queue (Later, drag, arrow keys) and the folder rail.
// Run: cd tests && npm install && npx playwright install chromium && node --test home-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-home-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openApp(viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    store.state.folders = [{ id: 'f1', name: '40K / Ultramarines' }, { id: 'f2', name: 'Terrain' }];
    store.state.jobs = ['Alpha', 'Bravo', 'Charlie'].map((title, i) => ({
      id: title, title, folderId: i === 2 ? 'f2' : 'f1', status: 'not_ready', inQueue: true, queueOrder: i + 1,
      paintIds: [], appliedRecipeIds: [], completedSteps: [], timeLogs: [], photos: []
    }));
    await store.persist();
    store.notify();
  });
  return { context, page, errors };
}

const queue = page => page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs
  .filter(j => j.inQueue !== false).sort((a, b) => a.queueOrder - b.queueOrder).map(j => j.id));

test('Later, dragging and arrow keys reorder the queue, and Up Next follows', async () => {
  const { context, page, errors } = await openApp({ width: 1440, height: 900 });
  await page.locator('#home-later').click();
  assert.deepEqual(await queue(page), ['Bravo', 'Charlie', 'Alpha']);
  assert.equal(await page.locator('.home-next h2').textContent(), 'Bravo');

  const grip = await page.locator('[data-hq-id="Alpha"] .hq-grip').boundingBox();
  const target = await page.locator('[data-hq-id="Charlie"]').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + 5, target.y + 5, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.jobs.find(j => j.id === 'Alpha').queueOrder === 2);
  assert.deepEqual(await queue(page), ['Bravo', 'Alpha', 'Charlie']);

  await page.locator('[data-hq-id="Charlie"] .hq-grip').focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.jobs.find(j => j.id === 'Charlie').queueOrder === 2);
  assert.deepEqual(await queue(page), ['Bravo', 'Charlie', 'Alpha']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the folder rail filters tasks, and a phone reaches the queue from the Queue bar', async () => {
  const wide = await openApp({ width: 1440, height: 900 });
  await wide.page.locator('.home-rail [data-home-folder="f2"]').click();
  assert.deepEqual(await wide.page.locator('.home-row h3').allTextContents(), ['Charlie']);
  await wide.context.close();

  const phone = await openApp({ width: 390, height: 844 });
  assert.equal(await phone.page.locator('#home-queue-sidekick').isVisible(), false);
  await phone.page.locator('#home-qbar').click();
  assert.equal(await phone.page.locator('#home-queue-sidekick .hq-item:visible').count(), 3);
  assert.ok(await phone.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert.deepEqual([...wide.errors, ...phone.errors], []);
  await phone.context.close();
});

test('wide screens open Goals from the header and return with the back link', async () => {
  const { context, page, errors } = await openApp({ width: 1440, height: 900 });
  await page.locator('#btn-goals').click();
  await page.locator('.goals-wrap').waitFor();
  assert.ok(await page.locator('.home-next').isVisible(), 'Up Next stays beside Goals');
  await page.locator('#home-goals-back').click();
  assert.equal(await page.locator('.goals-wrap').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});
