// End-to-end test of Tasks > Goals in the real app (iPhone-sized).
// Run: cd tests && node --test goals-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
// Serve a copy that exposes the app's modules on window so the test can read state.
const workDir = mkdtempSync(join(tmpdir(), 'squadbench-goals-'));
const testHtml = join(workDir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
// Start without the sample goals: these tests add their own.
).replace('    goals,\n    shoppingExtras', '    shoppingExtras'));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openApp() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('[data-nav-tab="catalog"]:visible').first().click();
  await page.waitForSelector('[data-home-sub="goals"]');
  return { page, errors, context };
}

test('goals timeline: entry card, empty state, add, detail, edit, delete', async () => {
  const { page, errors, context } = await openApp();
  // Goals is the third segment on Tasks, and Tools no longer has a Goals card
  const segs = await page.locator('.home-seg-wrap .seg-btn').allTextContents();
  assert.match(segs.join('|'), /^Tasks\s*\d+\|Goals$/);
  await page.locator('[data-home-sub="goals"]').click();
  await page.waitForSelector('.goals-wrap');
  assert.match(await page.locator('.goals-wrap .empty-state').textContent(), /No goals yet/);

  // New points goal, dated by default
  await page.locator('.empty-state [data-goal-new]').click();
  await page.waitForSelector('#g-name');
  await page.fill('#g-name', 'Marines to 500 pts');
  await page.locator('[data-gtype="points"]').click();
  await page.fill('#g-target', '500');
  await page.locator('[data-gsave]').click();
  await page.waitForSelector('.goal-card');
  const saved = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.goals);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].type, 'points');
  assert.equal(saved[0].target, 500);
  assert.match(saved[0].due, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(await page.locator('.goal-card').first().textContent(), /Marines to 500 pts/);
  assert.match(await page.locator('.goal-stats').textContent(), /Active goals/);

  // Open-ended single-task goal using the first open task
  await page.locator('.goal-sub [data-goal-new]').click();
  await page.waitForSelector('#g-name');
  await page.fill('#g-name', 'Finish a squad');
  await page.locator('[data-gdated="0"]').click();
  await page.locator('input[name="g-taskIds"]').first().check();
  await page.locator('[data-gsave]').click();
  await page.waitForFunction(() => document.querySelectorAll('.goal-card').length === 2);

  // Open-ended filter hides the dated goal
  await page.locator('[data-goal-filter="open"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.goal-card').length === 1);
  await page.locator('[data-goal-filter="all"]').click();

  // Detail, then edit the name
  await page.locator('.goal-card', { hasText: 'Marines to 500 pts' }).click();
  await page.waitForSelector('[data-goal-edit]');
  assert.match(await page.locator('#modal-body').textContent(), /Forecast/);
  await page.locator('[data-goal-edit]').click();
  await page.fill('#g-name', 'Marines to 600 pts');
  await page.fill('#g-target', '600');
  await page.locator('[data-gsave]').click();
  await page.waitForFunction(() => /Marines to 600 pts/.test(document.querySelector('.goals-wrap').textContent));

  // Delete
  await page.locator('.goal-card', { hasText: 'Marines to 600 pts' }).click();
  await page.locator('[data-goal-edit]').click();
  await page.locator('[data-gdelete]').click();
  await page.locator('#modal-body button', { hasText: /^Delete$/ }).last().click();
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.goals.length === 1);

  // Switching back to Tasks works, and Tools has no Goals card
  await page.locator('[data-home-sub="jobs"]').click();
  await page.waitForSelector('.home-jobs-col');
  assert.equal(await page.locator('.goals-wrap').count(), 0);
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  assert.equal(await page.locator('#tool-goals').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('goals timeline: an overdue goal shows the banner and a nudge only on demand', async () => {
  const { page, errors, context } = await openApp();
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const d = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
    const s = new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10);
    store.state.goals = [{ id: 'goal_t', name: 'Paint the warband', type: 'count', color: '#f59e0b', start: s, due: d, target: 50, taskIds: [], recipeIds: [], paintIds: [], folderId: '', createdAt: Date.now(), updatedAt: Date.now() }];
    await store.persist();
    store.notify();
  });
  await page.locator('[data-home-sub="goals"]').click();
  await page.waitForSelector('.goal-banner');
  assert.match(await page.locator('.goal-banner').textContent(), /Paint the warband/);
  // Nothing opens by itself
  await page.waitForTimeout(1500);
  assert.ok(await page.evaluate(() => document.getElementById('modal-root').classList.contains('hidden')), 'no pop-up');
  await page.locator('[data-goal-nudge]').click();
  await page.waitForFunction(() => document.getElementById('modal-title')?.textContent === 'A small heads up');
  assert.match(await page.locator('#modal-body').textContent(), /past its date/);
  await page.locator('[data-nudge-later]').click();
  await page.waitForFunction(() => document.getElementById('modal-root').classList.contains('hidden'));
  // "See why" brings it back after "later"
  await page.locator('[data-goal-nudge]').click();
  await page.waitForFunction(() => document.getElementById('modal-title')?.textContent === 'A small heads up');
  assert.deepEqual(errors, []);
  await context.close();
});

test('goals timeline: finishing the tasks of a goal marks it done', async () => {
  const { page, errors, context } = await openApp();
  const title = await page.evaluate(async () => {
    const { store, setJobStatus } = window.__modules['src/state/store.js'];
    const job = store.state.jobs.find(j => j.status !== 'done');
    store.state.goals = [{ id: 'goal_d', name: 'Wrap this up', type: 'task', color: '#38bdf8', start: new Date().toISOString().slice(0, 10), due: '', target: 0, taskIds: [job.id], recipeIds: [], paintIds: [], folderId: '', createdAt: Date.now(), updatedAt: Date.now() }];
    setJobStatus(job, 'done');
    await store.persist();
    store.notify();
    return job.title;
  });
  assert.ok(title);
  await page.locator('[data-home-sub="goals"]').click();
  await page.waitForSelector('.goal-card');
  assert.match(await page.locator('.goal-card').textContent(), /Done/);
  const completedAt = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.goals[0].completedAt);
  assert.match(completedAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(errors, []);
  await context.close();
});
