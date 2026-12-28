// Tasks: the folder strip shows each army's progress and filters the list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
// Same app, with the module table exposed so the test can read the store.
const testHtml = join(mkdtempSync(join(tmpdir(), 'squadbench-army-')), 'index.html');
writeFileSync(testHtml, readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP = pathToFileURL(testHtml).href + '?welcome=0';

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(viewport) {
  const page = await (await browser.newContext({ viewport })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return { page, errors };
}

const state = page => page.evaluate(() => {
  const { jobs, folders } = window.__modules['src/state/store.js'].store.state;
  return folders.map(f => ({ id: f.id, total: jobs.filter(j => j.folderId === f.id).length, done: jobs.filter(j => j.folderId === f.id && j.status === 'done').length }));
});
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('each folder pill counts finished tasks, filters the list and keeps focus', async () => {
  const { page, errors } = await openApp({ width: 1280, height: 900 });
  for (const f of await state(page)) {
    const meta = await page.locator(`.army-pill[data-home-folder="${f.id}"] .army-pill-meta`).textContent();
    assert.equal(meta, f.total ? `${f.done}/${f.total} done` : 'Empty');
  }
  const pick = (await state(page)).find(f => f.total);
  const pill = page.locator(`.army-pill[data-home-folder="${pick.id}"]`);
  await pill.click();
  assert.equal(await pill.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.home-jobs-col .task-row').count(), pick.total);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.homeFolder), pick.id);
  await page.click('.army-pill[data-home-folder="all"]');
  assert.equal(await page.locator('.home-jobs-col .task-row').count(), await page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs.length));
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('on a phone the strip scrolls, stays where it was, and hides on the Goals tab', async () => {
  const { page, errors } = await openApp({ width: 390, height: 844 });
  assert.ok(await page.$eval('.army-strip', el => el.scrollWidth > el.clientWidth));
  assert.equal(await overflow(page), 0);
  const last = page.locator('.army-pill').last();
  await last.click();
  const scrolled = await page.$eval('.army-strip', el => el.scrollLeft);
  assert.ok(scrolled > 0);
  await page.click('[data-home-sub="goals"]');
  assert.equal(await page.locator('.army-strip').isVisible(), false);
  await page.click('[data-home-sub="jobs"]');
  assert.equal(await page.$eval('.army-strip', el => el.scrollLeft), scrolled);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('on a wide screen every folder is visible without scrolling, and Edit folders opens', async () => {
  const { page } = await openApp({ width: 1280, height: 900 });
  assert.ok(await page.$eval('.army-strip', el => el.scrollWidth <= el.clientWidth));
  assert.equal(await overflow(page), 0);
  await page.click('.army-manage');
  await page.locator('.fm').waitFor();
  await page.context().close();
});

test('Session narrows the Task list with the same strip', async () => {
  const { page, errors } = await openApp({ width: 390, height: 844 });
  await page.click('.mobile-nav-btn#btn-open-desk-mobile');
  await page.click('[data-ss-view="task"]');
  const open = (await state(page)).filter(f => f.total > f.done);
  assert.deepEqual(await page.locator('#view-plan .army-pill').evaluateAll(els => els.map(e => e.dataset.ssFolder)), ['all', ...open.map(f => f.id)]);
  const last = open[open.length - 1];
  await page.click(`[data-ss-folder="${last.id}"]`);
  assert.equal(await page.locator('.ss-tasks > li').count(), last.total - last.done);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.ssFolder), last.id);
  assert.ok(await page.$eval('#view-plan .army-strip', el => el.scrollLeft) > 0);
  await page.fill('#ss-search', 'zzzz');
  assert.equal(await page.locator('.ss-tasks > li').count(), 0);
  assert.equal(await page.locator('#view-plan .army-pill.active').getAttribute('data-ss-folder'), last.id);
  await page.fill('#ss-search', '');
  await page.click('[data-ss-folder="all"]');
  assert.ok(await page.locator('.ss-tasks > li').count() > last.total - last.done);
  assert.equal(await overflow(page), 0);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('a saved 90 minute alarm carries over into the other-minutes box', async () => {
  const { page } = await openApp({ width: 390, height: 844 });
  await page.evaluate(() => localStorage.setItem('squadbench_session_wizard_v1', JSON.stringify({ lastMinutes: 90 })));
  await page.click('.mobile-nav-btn#btn-open-desk-mobile');
  assert.equal(await page.inputValue('#ss-custom-min'), '90');
  assert.equal(await page.locator('[data-ss-limit="90"]').count(), 0);
  await page.context().close();
});
