// When the device can't save, the painter is told, and nothing saved to the
// fallback copy is lost on the next visit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const file = join(mkdtempSync(join(tmpdir(), 'squadbench-save-')), 'index.html');
writeFileSync(file, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP = pathToFileURL(file).href + '?welcome=0';

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp() {
  const page = await (await browser.newContext()).newPage();
  await page.goto(APP);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return page;
}
const rename = (page, title, block) => page.evaluate(async ([title, block]) => {
  const full = () => { throw new DOMException('full', 'QuotaExceededError'); };
  window.__put ??= IDBObjectStore.prototype.put;
  window.__set ??= Storage.prototype.setItem;
  IDBObjectStore.prototype.put = block.idb ? full : window.__put;
  Storage.prototype.setItem = block.local ? full : window.__set;
  const { store } = window.__modules['src/state/store.js'];
  store.state.jobs[0].title = title;
  await store.persist();
}, [title, block]);
const firstTitle = page => page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs[0].title);
const warnings = page => page.locator('.notice-error', { hasText: 'not being saved' });

test('a failed save warns once, and saving again clears the warning state', async () => {
  const page = await openApp();
  await rename(page, 'One', { idb: true, local: true });
  await warnings(page).waitFor();
  assert.match(await page.locator('#storage-badge').textContent(), /not saved/);
  assert.equal(await warnings(page).count(), 1);
  // Dismissed, so a second warning would show up as a new one
  await warnings(page).getByRole('button', { name: 'Dismiss' }).click();
  await rename(page, 'Two', { idb: true, local: true });
  assert.equal(await warnings(page).count(), 0);
  await rename(page, 'Three', {});
  assert.doesNotMatch(await page.locator('#storage-badge').textContent(), /not saved/);
  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.equal(await firstTitle(page), 'Three');
  await page.context().close();
});

test('work saved to the fallback copy is there after a reload', async () => {
  const page = await openApp();
  await rename(page, 'Fallback title', { idb: true });
  assert.equal(await warnings(page).count(), 0);
  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.equal(await firstTitle(page), 'Fallback title');
  await page.context().close();
});

test('a save that finishes late does not delete the fallback copy of a newer one', async () => {
  const page = await openApp();
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const put = IDBObjectStore.prototype.put;
    // The first save reaches the database; every one after it fails
    const started = new Promise(resolve => {
      IDBObjectStore.prototype.put = function (...args) {
        const request = put.apply(this, args);
        IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
        resolve();
        return request;
      };
    });
    store.state.jobs[0].title = 'First';
    const first = store.persist();
    await started;
    store.state.jobs[0].title = 'Second';
    await Promise.all([first, store.persist()]);
  });
  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.equal(await firstTitle(page), 'Second');
  await page.context().close();
});

test('an earlier save that finishes late does not say a newer failed one was saved', async () => {
  const page = await openApp();
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const full = () => { throw new DOMException('full', 'QuotaExceededError'); };
    const put = IDBObjectStore.prototype.put;
    // The first save reaches the database; the one made while it is under way fails
    const started = new Promise(resolve => {
      IDBObjectStore.prototype.put = function (...args) {
        const request = put.apply(this, args);
        // Keep its transaction open, so it finishes after the next save
        for (let i = 0; i < 3000; i++) this.count();
        IDBObjectStore.prototype.put = full;
        Storage.prototype.setItem = full;
        resolve();
        return request;
      };
    });
    const first = store.persist();
    await started;
    await Promise.all([first, store.persist()]);
  });
  assert.equal(await page.evaluate(() => window.__modules['src/state/store.js'].store.storageMode), 'Session Memory');
  await warnings(page).waitFor();
  assert.match(await page.locator('#storage-badge').textContent(), /not saved/);
  await page.context().close();
});
