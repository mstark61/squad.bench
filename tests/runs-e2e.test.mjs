// Playwright E2E: runs. Pick a color or task, every model that needs it
// joins, check them off task by task, then take the next run.
// Run: cd tests && node --test runs-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const dir = mkdtempSync(join(tmpdir(), 'squadbench-runs-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

const clearToasts = page => page.evaluate(() => document.querySelectorAll('.toast-item').forEach(t => t.remove()));

// A second squad on the sample recipe, off the queue, ready for the same step.
async function open() {
  const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.evaluate(async () => {
    const s = window.__modules['src/state/store.js'].store;
    const a = s.state.jobs.find(j => j.id === 'job_1');
    s.state.jobs.push({ ...structuredClone(a), id: 'job_beta', title: 'Squad Beta', modelCount: 10, inQueue: false,
      completedSteps: ['st_u1', 'st_u2', 'st_u3'], batchMatrix: { st_u4: [0, 1] }, timeLogs: [], queueOrder: 40 });
    await s.persist();
    s.notify();
  });
  await clearToasts(page);
  await page.locator(':is(#btn-open-desk-mobile, #btn-open-desk-tab):visible').click();
  return { context, page, errors };
}
const job = (page, id) => page.evaluate(i => window.__modules['src/state/store.js'].store.state.jobs.find(j => j.id === i), id);
// Job 1's next color: tap the name to choose tasks.
const openMix = page => page.locator('[data-ss-open]', { hasText: 'Calgar Blue + Bold Titanium White' }).click();
// Opening a task and playing its next color leads with that task.
async function playTask(page) {
  await page.locator('[data-ss-view="task"]').click();
  await page.locator('[data-ss-group="task:job_1"]').click();
  await page.locator('.ss-steps [data-ss-play]').first().click();
}
const checked = page => page.locator('[data-run-row]:checked').evaluateAll(els => els.map(e => e.dataset.runRow.split('::')[0]));

async function finishStep(page) {
  await clearToasts(page);
  await page.locator('#desk-check-step').click();
}

test('a run gathers every unfinished task needing the step, queued or not', async () => {
  const { context, page, errors } = await open();
  await openMix(page);
  assert.deepEqual(await checked(page), ['job_1', 'job_beta']);
  // The captain still needs the shade first: shown, marked, left out until added.
  const captain = page.locator('.ss-row', { hasText: 'Captain in Terminator' });
  assert.match(await captain.innerText(), /recess shade not done/);
  assert.equal(await page.locator('#ss-run').innerText(), 'Start painting · 13 models');
  await captain.locator('input').check();
  assert.equal(await page.locator('#ss-run').innerText(), 'Start painting · 14 models');
  assert.deepEqual(errors, []);
  await context.close();
});

test('checking models off moves along the run, then offers the next one', async () => {
  const { context, page, errors } = await open();
  await playTask(page);
  await page.locator('.desk-run-line').waitFor();
  assert.equal(await page.locator('.desk-run-line').innerText(), 'Run: 0 of 13 models');

  await finishStep(page);
  await page.waitForFunction(() => document.querySelector('.desk-hero-model-title')?.textContent === 'Squad Beta');
  // Moving on logs the time to the task just painted, which is what the time per model graph reads.
  assert.equal((await job(page, 'job_1')).timeLogs.filter(l => l.source === 'timer' && l.startedAt).length, 1);
  assert.ok((await job(page, 'job_1')).completedSteps.includes('st_u4'));
  assert.equal(await page.evaluate(() => window.__modules['src/state/store.js'].store.state.activeTimer.jobId), 'job_beta');

  await finishStep(page);
  await page.locator('.desk-run-next').waitFor();
  assert.ok((await job(page, 'job_beta')).completedSteps.includes('st_u4'));
  // No prompt: Done counts every model, including ones already ticked.
  assert.equal((await job(page, 'job_1')).batchMatrix.st_u4.length, 5);
  assert.equal((await job(page, 'job_beta')).batchMatrix.st_u4.length, 10);
  assert.match(await page.locator('.desk-run-next').innerText(), /Run done: 13 models/);

  await clearToasts(page);
  await page.locator('[data-desk-next-run]').first().click();
  await page.waitForFunction(() => /^Run: 0 of/.test(document.querySelector('.desk-run-line')?.textContent || ''));
  assert.deepEqual(errors, []);
  await context.close();
});

test('the biggest task goes first, whatever the time limit', async () => {
  const { context, page, errors } = await open();
  await page.locator('[data-ss-limit="30"]').click();
  await openMix(page);
  await page.locator('.ss-row', { hasText: 'Captain in Terminator' }).locator('input').check();
  assert.doesNotMatch(await page.locator('.ss-page').innerText(), /about \d+ min|More than your/);
  await page.locator('#ss-run').click();
  await page.locator('.desk-run-line').waitFor();
  const order = await page.evaluate(() => window.__modules['src/state/timer.js'].getSessionToolsState().activePlan.items.map(i => i.jobId));
  assert.deepEqual(order, ['job_beta', 'job_1', 'job_2']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('one tap on a color starts every ready task, and only those', async () => {
  const { context, page, errors } = await open();
  await page.getByRole('button', { name: 'Start Calgar Blue + Bold Titanium White, 13 models' }).click();
  await page.locator('.desk-run-line').waitFor();
  const items = await page.evaluate(() => window.__modules['src/state/timer.js'].getSessionToolsState().activePlan.items.map(i => i.jobId));
  assert.deepEqual(items, ['job_beta', 'job_1'], 'the captain still needs an earlier step');
  assert.ok(await page.evaluate(() => Boolean(window.__modules['src/state/store.js'].store.state.activeTimer)));
  assert.deepEqual(errors, []);
  await context.close();
});

test('colors can be found by part or by search, and the choice of list is remembered', async () => {
  const { context, page, errors } = await open();
  const names = () => page.locator('[data-ss-open] .task-name').allInnerTexts();

  await page.fill('#ss-search', 'mephiston eye');
  assert.ok((await names()).every(n => /Mephiston/.test(n)));
  await page.fill('#ss-search', 'zzzz');
  assert.match(await page.locator('#ss-list').innerText(), /Nothing matches/);
  await page.fill('#ss-search', '');

  assert.equal(await page.locator('[data-ss-view="part"]').count(), 0, 'no picking by part');
  await page.locator('[data-ss-view="task"]').click();

  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('#btn-open-desk-mobile').click();
  assert.equal(await page.locator('[data-ss-view="task"]').getAttribute('aria-checked'), 'true');
  // Someone who last picked by part opens on Color.
  await page.evaluate(() => localStorage.setItem('squadbench_session_view', 'part'));
  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('#btn-open-desk-mobile').click();
  assert.equal(await page.locator('[data-ss-view="color"]').getAttribute('aria-checked'), 'true');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await context.close();
});

test('ticked tasks start together and the session keeps to them', async () => {
  const { context, page, errors } = await open();
  await page.locator('[data-ss-view="task"]').click();
  assert.equal(await page.locator('[data-ss-tick]:checked').count(), 0, 'nothing ticked to begin with');
  assert.ok(await page.locator('#ss-start-ticked').isDisabled());

  await page.locator('[data-ss-tick="job_1"]').check();
  await page.locator('[data-ss-tick="job_beta"]').check();
  // Ticks stay while the folder and the search change.
  await page.locator('[data-ss-folder]').nth(2).click();
  await page.fill('#ss-search', 'zzzz');
  await page.fill('#ss-search', '');
  await page.locator('[data-ss-folder="all"]').click();
  assert.equal(await page.locator('[data-ss-tick]:checked').count(), 2);
  assert.equal(await page.locator('#ss-start-ticked').innerText(), 'Start painting · 2 tasks');
  await page.locator('#ss-clear').click();
  assert.equal(await page.locator('[data-ss-tick]:checked').count(), 0);
  await page.locator('[data-ss-tick="job_1"]').check();
  await page.locator('[data-ss-tick="job_beta"]').check();

  await page.locator('#ss-start-ticked').click();
  await page.locator('.desk-run-line').waitFor();
  const plan = () => page.evaluate(() => window.__modules['src/state/timer.js'].getSessionToolsState().activePlan);
  const jobs = async () => [...new Set((await plan()).items.map(i => i.jobId))].sort();
  assert.deepEqual(await jobs(), ['job_1', 'job_beta']);
  for (let i = 0; i < 6 && !(await page.locator('.desk-run-next').count()); i++) {
    const before = await page.locator('.desk-run-line').innerText();
    await finishStep(page);
    await page.waitForFunction(t => document.querySelector('.desk-run-next') || document.querySelector('.desk-run-line')?.textContent.trim() !== t, before.trim());
  }
  assert.match(await page.locator('.desk-run-next').innerText(), /of your 2 tasks/);
  await clearToasts(page);
  await page.locator('[data-desk-next-run]').first().click();
  await page.locator('.desk-run-line').waitFor();
  assert.deepEqual(await jobs(), ['job_1', 'job_beta'], 'no other task joins the next color');
  assert.deepEqual(errors, []);
  await context.close();
});
