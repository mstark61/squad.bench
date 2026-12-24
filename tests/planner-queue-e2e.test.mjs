// Playwright E2E: Plan Session with a long Up Next queue (87 mass-added jobs):
// Queue as is, the Smart queue pool, queued jobs without a recipe, the time-up
// prompt, pinning a job, and the phone header button.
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

test('Queue as is lists the whole queue in order; Smart queue offers a pool of up to 20; recipe-less jobs get a recipe in one tap', async () => {
  const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await seedQueue(page, { withRecipeEvery: 9 }); // every 9th job (10 of them) has no recipe

  // The header has no Plan button; the Session tab is the way in.
  assert.equal(await page.locator('#btn-open-desk-top').count(), 0, 'no Plan button in the header');
  const plan = page.locator('#btn-open-desk-mobile');
  assert.ok(await plan.isVisible(), 'Session tab visible on a portrait iPhone');
  const headerH = await page.evaluate(() => document.querySelector('.header-inner').getBoundingClientRect().height);
  assert.ok(headerH <= 61, `header stays on one row (${headerH}px)`);
  await plan.click();

  await page.locator('#session-wizard[data-step="sheet"]').waitFor();
  // Plan Session is a full tab, not a sheet: the tab bar stays, no modal opens,
  // and the Start/Back row sits in the page flow (nothing scrolls under it).
  assert.ok(await page.locator('#view-plan #session-wizard').isVisible(), 'planner renders in the Plan tab');
  assert.ok(await page.locator('.mobile-nav').isVisible(), 'bottom tab bar stays visible');
  assert.ok(await page.locator('#modal-root').isHidden(), 'no modal sheet');
  assert.match(await page.locator('#btn-open-desk-mobile').getAttribute('class'), /\bactive\b/, 'Plan tab is highlighted');
  // On phones Start and Back sit in a bar just above the tab bar, so the header
  // needs no second Start button.
  assert.ok(await page.locator('#sw-start').isVisible(), 'Start button on screen without scrolling');
  assert.ok(await page.locator('#sw-start-top').isHidden(), 'no duplicate Start in the header');
  const bars = await page.evaluate(() => {
    scrollTo(0, document.body.scrollHeight);
    const box = q => document.querySelector(q).getBoundingClientRect();
    const out = { footBottom: box('.sw-foot').bottom, footTop: box('.sw-foot').top, navTop: box('.mobile-nav').top, lastBottom: box('.sw-plan').bottom };
    scrollTo(0, 0);
    return out;
  });
  assert.ok(bars.footBottom <= bars.navTop + 1, 'Start bar does not cover the tab bar');
  assert.ok(bars.lastBottom <= bars.footTop + 1, 'nothing is hidden behind the Start bar');
  await page.locator('[data-sw-mode="asis"]').click();
  await page.locator('[data-sw-len="60"]').click();
  const note = await page.locator('#sw-queue-note').innerText();
  assert.match(note, /90 queued/);
  assert.match(note, /79 ready to plan/);
  assert.equal(await page.locator('.sw-asis-list .sw-needs-row').count(), 79, 'every ready queued job is listed');
  assert.ok(await page.locator('.sw-asis-list .sw-needs-row.in-plan').first().isVisible(), 'jobs this session reaches are marked');

  // Smart queue: a pool of at most 20, with the first 3 preselected; toggling one changes the plan.
  await page.locator('[data-sw-mode="smart"]').click();
  const pool = page.locator('[data-sw-pool]');
  const n = await pool.count();
  assert.ok(n >= 3 && n <= 20, `pool has ${n} jobs`);
  assert.equal(await page.locator('[data-sw-pool]:checked').count(), 3, 'top 3 of the pool preselected');
  await pool.nth(3).check();
  assert.equal(await page.locator('[data-sw-pool]:checked').count(), 4);
  await page.locator('#sw-similar').check();
  assert.ok(await page.locator('[data-sw-pool]').count() <= 20);

  // Ten recipe-less jobs: attach the recipe to all of them at once.
  await page.locator('details.sw-needs summary').click();
  await page.locator('#sw-bulk-apply').click();
  await page.waitForFunction(() => /90 ready to plan/.test(document.getElementById('sw-queue-note')?.innerText || ''));
  assert.deepEqual(errors, []);
  await context.close();
});

test('time up: timer pauses and a prompt offers more time or wrapping up', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator(':is(#btn-open-desk-mobile, #btn-open-desk-tab):visible').click();
  await page.locator('[data-sw-mode="asis"]').click();
  await page.locator('[data-sw-len="open"]').click();
  await page.locator('#sw-start').click();
  await page.locator('#desk-rec-box').waitFor();
  // Pretend a 15-minute window just ended.
  await page.evaluate(async () => {
    const t = window.__modules['src/state/timer.js'];
    t.startFixedCountdown(15, 'test');
    const cd = t.getSessionToolsState().countdown;
    cd.endsAt = Date.now() - 1000;
    await t.checkSessionTimers(Date.now());
  });
  await page.locator('#timeup-prompt').waitFor();
  assert.ok(await page.evaluate(() => Boolean(window.__modules['src/state/store.js'].store.state.activeTimer?.pausedAt)), 'timer paused');
  await page.locator('[data-timeup-extend="15"]').click();
  const st = await page.evaluate(() => {
    const t = window.__modules['src/state/timer.js'];
    const s = window.__modules['src/state/store.js'].store;
    return { paused: Boolean(s.state.activeTimer?.pausedAt), rem: t.getCountdownRemainingMs(), running: t.isQuickSessionRunning() };
  });
  assert.equal(st.paused, false, 'timer resumed');
  assert.ok(st.rem > 14 * 60000, 'countdown extended');
  assert.ok(st.running, 'session keeps going');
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
  await page.locator(':is(#btn-open-desk-mobile, #btn-open-desk-tab):visible').click();
  await page.locator('#session-wizard[data-step="empty"]').waitFor();
  assert.match(await page.locator('.sw-empty').innerText(), /queued tasks?, but no recipe steps/);
  await page.locator('#sw-bulk-apply').click();
  await page.locator('#session-wizard[data-step="sheet"]').waitFor();
  // Back leaves the Plan tab for the tab the person came from.
  await page.locator('#sw-close').click();
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.activeTab === 'catalog');
  assert.ok(await page.locator('#view-plan').isHidden());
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
