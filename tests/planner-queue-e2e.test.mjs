// Playwright E2E: Plan Session with a long Up Next queue (87 mass-added jobs),
// queued jobs without a recipe, pinning a job, and the phone header button.
// Run: cd tests && node --test planner-queue-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-planq-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function seedQueue(page, { withRecipeEvery = 1 } = {}) {
  await page.evaluate(async every => {
    const s = window.__modules['src/state/store.js'].store;
    const rid = s.state.recipes[0].id;
    for (let i = 0; i < 87; i++) {
      s.state.jobs.push({
        id: 'job_q' + i, title: 'Squad ' + i, modelCount: 1 + (i % 10), points: 0,
        folderId: s.state.folders[0].id, tags: [], status: 'unbuilt', queueOrder: 10 + i,
        paintIds: [], appliedRecipeIds: i % every === 0 ? [] : [rid], completedSteps: [], batchMatrix: {},
        subAssemblies: [], timeLogs: [], photos: [], notes: '', createdAt: Date.now(), updatedAt: Date.now()
      });
    }
    await s.persist();
    s.notify();
  }, withRecipeEvery);
}

test('By Time lists the whole queue, pinning a job leads the session, recipe-less jobs can get a recipe in one tap', async () => {
  const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await seedQueue(page, { withRecipeEvery: 9 }); // every 9th job (10 of them) has no recipe

  // The header Plan button is visible on a portrait iPhone (it used to need a rotate).
  const plan = page.locator('#btn-open-desk-top');
  assert.ok(await plan.isVisible(), 'Plan button visible in the portrait header');
  const headerH = await page.evaluate(() => document.querySelector('.header-inner').getBoundingClientRect().height);
  assert.ok(headerH <= 61, `header stays on one row (${headerH}px)`);
  await plan.click();

  await page.locator('#session-wizard[data-step="sheet"]').waitFor();
  await page.locator('[data-sw-mode="time"]').click();
  await page.locator('[data-sw-len="60"]').click();
  const note = await page.locator('#sw-queue-note').innerText();
  assert.match(note, /90 queued/);
  assert.match(note, /79 ready to plan/);
  assert.equal(await page.locator('.sw-queue-all .sw-needs-row').count(), 79, 'every ready queued job is listed under By Time');

  await page.locator('.sw-queue-all summary').click();
  await page.locator('[data-sw-pin="job_q40"]').click();
  assert.match((await page.locator('.sw-model-chip').first().innerText()), /Squad 40/, 'pinned job leads the session');

  // Ten recipe-less jobs: attach the recipe to all of them at once.
  await page.locator('details.sw-needs:not(.sw-queue-all) summary').click();
  await page.locator('#sw-bulk-apply').click();
  await page.waitForFunction(() => /90 ready to plan/.test(document.getElementById('sw-queue-note')?.innerText || ''));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Plan Session explains a queue with no recipe steps instead of saying nothing is queued', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.evaluate(async () => {
    const s = window.__modules['src/state/store.js'].store;
    s.state.jobs.forEach(j => { j.appliedRecipeIds = []; });
    await s.persist();
    s.notify();
  });
  await page.locator('#btn-open-desk-top').click();
  await page.locator('#session-wizard[data-step="empty"]').waitFor();
  assert.match(await page.locator('.sw-empty').innerText(), /queued jobs?, but no recipe steps/);
  await page.locator('#sw-bulk-apply').click();
  await page.locator('#session-wizard[data-step="sheet"]').waitFor();
  await context.close();
});

test('planner: a pinned job always comes first, even when other jobs share more paints', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await seedQueue(page, { withRecipeEvery: 1000 });
  const first = await page.evaluate(() => {
    const s = window.__modules['src/state/store.js'].store;
    const pl = window.__modules['src/state/sessionPlanner.js'];
    return [60, 'open'].map(m => pl.generateSessionPlan(s.state, { mode: 'time', minutes: m, pinnedJobId: 'job_q5', velocityPerModel: 100 }).items[0]?.jobId);
  });
  assert.deepEqual(first, ['job_q5', 'job_q5']);
  await context.close();
});
