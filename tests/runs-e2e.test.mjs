// Playwright E2E: runs. Pick a step, every model that needs it joins, check
// them off task by task, then take the next run.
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
const checked = page => page.locator('[data-run-row]:checked').evaluateAll(els => els.map(e => e.dataset.runRow.split('::')[0]));

async function finishStep(page) {
  await clearToasts(page);
  await page.locator('#desk-check-step').click();
}

test('a run gathers every unfinished task needing the step, queued or not', async () => {
  const { context, page, errors } = await open();
  await page.locator('[data-ss-pick="job_1"][aria-label]').click();
  assert.deepEqual(await checked(page), ['job_1', 'job_beta']);
  // The captain still needs the shade first: shown, marked, left out until added.
  const captain = page.locator('.ss-row', { hasText: 'Captain in Terminator' });
  assert.match(await captain.innerText(), /recess shade not done/);
  assert.match(await page.locator('.ss-total').innerText(), /^13 models, 2 tasks/);
  await captain.locator('input').check();
  assert.match(await page.locator('.ss-total').innerText(), /^14 models, 3 tasks/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('checking models off moves along the run, then offers the next one', async () => {
  const { context, page, errors } = await open();
  await page.locator('[data-ss-pick="job_1"][aria-label]').click();
  await page.locator('#ss-run').click();
  await page.locator('.desk-run-line').waitFor();
  assert.equal(await page.locator('.desk-run-line').innerText(), 'Run: 0 of 13 models');

  await finishStep(page);
  await page.waitForFunction(() => document.querySelector('.desk-hero-model-title')?.textContent === 'Squad Beta');
  // Moving on logs the time to the task just painted, which is what the model type averages learn from.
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

test('with less time than the run needs, the quickest task comes right after your pick', async () => {
  const { context, page, errors } = await open();
  await page.locator('[data-ss-limit="30"]').click();
  await page.locator('[data-ss-pick="job_1"][aria-label]').click();
  await page.locator('.ss-row', { hasText: 'Captain in Terminator' }).locator('input').check();
  assert.match(await page.locator('.ss-page').innerText(), /More than your 30 min/);
  await page.locator('#ss-run').click();
  await page.locator('.desk-run-line').waitFor();
  const order = await page.evaluate(() => window.__modules['src/state/timer.js'].getSessionToolsState().activePlan.items.map(i => i.jobId));
  assert.deepEqual(order, ['job_1', 'job_2', 'job_beta']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a task estimate from its model type sets the run time', async () => {
  const { context, page, errors } = await open();
  await page.locator('[data-ss-pick="job_1"][aria-label]').click();
  const minutes = async () => Number((await page.locator('.ss-total').innerText()).match(/about (.+)/)[1].replace(/^(?:(\d+) hr ?)?(?:(\d+) min)?$/, (_, h, m) => (Number(h) || 0) * 60 + (Number(m) || 0)));
  const before = await minutes();
  await page.locator('#ss-back').click();
  await page.evaluate(() => {
    const s = window.__modules['src/state/store.js'].store;
    for (const id of ['job_1', 'job_beta']) s.state.jobs.find(j => j.id === id).estimatePerModel = 450;
  });
  await page.locator('[data-ss-pick="job_1"][aria-label]').click();
  assert.ok(await minutes() > before * 5);
  assert.deepEqual(errors, []);
  await context.close();
});
