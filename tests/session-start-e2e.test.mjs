// Playwright E2E: the Session tab with a long task list, starting a task (with and
// without a recipe), the time-up prompt and the empty state.
// Run: cd tests && node --test session-start-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-start-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
// Without the other games' sample units, the long list stays under the 100-row cap.
).replace('  addDemoGames({ folders, paints, recipes, jobs }, paintIdFor);\n', ''));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function seedTasks(page, { withRecipeEvery = 1 } = {}) {
  await page.evaluate(async every => {
    const s = window.__modules['src/state/store.js'].store;
    const rid = s.state.recipes[0].id;
    for (let i = 0; i < 87; i++) {
      s.state.jobs.push({
        id: 'job_q' + i, title: 'Squad ' + i, modelCount: 1 + (i % 10), points: 0,
        folderId: s.state.folders[0].id, tags: [], status: 'unbuilt',
        paintIds: [], appliedRecipeIds: i % every === 0 ? [] : [rid], completedSteps: [], batchMatrix: {},
        subAssemblies: [], timeLogs: [], photos: [], notes: '', createdAt: Date.now(), updatedAt: Date.now()
      });
    }
    await s.persist();
    s.notify();
  }, withRecipeEvery);
}

// Start a task that has no recipe on its own.
async function startBare(page) {
  await page.locator('.ss-color', { hasText: 'No recipe yet' }).first().locator('[data-ss-tick]').check();
  await page.locator('#ss-start-ticked').click();
}

async function open(options = { viewport: { width: 1280, height: 900 } }) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return { context, page, errors };
}
const sessionTab = page => page.locator(':is(#btn-open-desk-mobile, #btn-open-desk-tab):visible').click();

test('a long task list is all listed with a way in to each, and a task without a recipe can be started', async () => {
  const { context, page, errors } = await open({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  await seedTasks(page, { withRecipeEvery: 9 }); // every 9th job (10 of them) has a recipe
  await sessionTab(page);
  await page.locator('[data-ss-view="task"]').click();
  await page.locator('.ss-tasks').waitFor();
  assert.equal(await page.locator('.ss-tasks > li:not(.ss-more)').count(), 96, '87 added plus 9 unfinished sample tasks');
  assert.ok(await page.locator('#modal-root').isHidden(), 'a full tab, not a sheet');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing cut off on the right');

  await page.locator('[data-ss-tick="job_q0"]').check(); // job_q0 has no recipe
  await page.locator('#ss-start-ticked').click();
  await page.locator('#desk-add-step').waitFor();
  assert.ok(await page.evaluate(() => Boolean(window.__modules['src/state/store.js'].store.state.activeTimer)), 'timer keeps running');
  assert.deepEqual(errors, []);
  await context.close();
});

test('time up: timer pauses and a prompt offers more time or wrapping up', async () => {
  const { context, page, errors } = await open();
  await sessionTab(page);
  await page.locator('[data-ss-limit="30"]').click();
  await page.locator('[data-ss-view="task"]').click();
  await startBare(page);
  await page.locator('#desk-rec-box').waitFor();
  // Pretend the window just ended.
  await page.evaluate(async () => {
    const t = window.__modules['src/state/timer.js'];
    t.getSessionToolsState().countdown.endsAt = Date.now() - 1000;
    await t.checkSessionTimers(Date.now());
  });
  await page.locator('#timeup-prompt').waitFor();
  assert.ok(await page.evaluate(() => Boolean(window.__modules['src/state/store.js'].store.state.activeTimer?.pausedAt)), 'timer paused');
  await page.locator('[data-timeup-extend="15"]').click();
  const st = await page.evaluate(() => {
    const t = window.__modules['src/state/timer.js'];
    const s = window.__modules['src/state/store.js'].store;
    return { paused: Boolean(s.state.activeTimer?.pausedAt), rem: t.getSessionToolsState().countdown.endsAt - Date.now(), running: t.isQuickSessionRunning() };
  });
  assert.equal(st.paused, false, 'timer resumed');
  assert.ok(st.rem > 14 * 60000, 'countdown extended');
  assert.ok(st.running, 'session keeps going');
  assert.deepEqual(errors, []);
  await context.close();
});

test('with every task finished the Session tab says what to do next', async () => {
  const { context, page, errors } = await open();
  await page.evaluate(async () => {
    const s = window.__modules['src/state/store.js'].store;
    s.state.jobs.forEach(j => { j.status = 'done'; });
    await s.persist();
    s.notify();
  });
  await sessionTab(page);
  assert.match(await page.locator('#view-plan .empty-state').innerText(), /Nothing to paint yet/);
  await page.locator('#ss-home').click();
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.activeTab === 'catalog');
  assert.deepEqual(errors, []);
  await context.close();
});

test('the alarm bar says when it rings, and changes a running alarm', async () => {
  const { context, page, errors } = await open();
  await sessionTab(page);
  const readout = page.locator('#ss-alarm-readout');
  const tools = () => page.evaluate(() => window.__modules['src/state/timer.js'].getSessionToolsState());

  await page.locator('[data-ss-limit="30"]').click();
  assert.equal(await readout.innerText(), 'Rings 30 min after you start');
  // Typing updates the bar without rebuilding it.
  await page.evaluate(() => { document.getElementById('ss-custom-min').dataset.same = '1'; });
  await page.locator('#ss-custom-min').pressSequentially('45');
  assert.equal(await readout.innerText(), 'Rings 45 min after you start');
  assert.equal(await page.locator('#ss-custom-min').getAttribute('data-same'), '1');
  // The bar stays put while looking at a run.
  await page.locator('[data-ss-open]').first().click();
  await page.locator('[data-ss-limit="open"]').click();
  assert.equal(await readout.innerText(), '');

  // Start with no alarm, then arm one while painting: it counts from now.
  await page.locator('#ss-back').click();
  await page.locator('[data-ss-view="task"]').click();
  await startBare(page);
  await page.locator('#desk-rec-box').waitFor();
  await page.evaluate(() => window.__modules['src/views/deskMode.js'].closeDeskMode());
  await page.evaluate(() => window.__modules['src/views/sessionStart.js'].openSessionStart());
  await page.locator('[data-ss-limit="60"]').click();
  assert.match(await readout.innerText(), /^Rings at /);
  let st = await tools();
  assert.equal(st.activePlan.targetMinutes, 60);
  assert.ok(st.countdown.endsAt - Date.now() > 59 * 60000);

  await page.locator('[data-ss-limit="open"]').click();
  st = await tools();
  assert.equal(st.countdown, null);
  assert.equal(st.activePlan.openEnded, true);
  assert.equal(await readout.innerText(), '');

  // An alarm armed mid-session ends in the same time-up prompt.
  await page.locator('#ss-custom-min').fill('20');
  await page.evaluate(async () => {
    const t = window.__modules['src/state/timer.js'];
    t.getSessionToolsState().countdown.endsAt = Date.now() - 1000;
    await t.checkSessionTimers(Date.now());
  });
  await page.locator('#timeup-prompt').waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('a color\'s tasks can all be unticked and ticked again', async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 } });
  await seedTasks(page); // 87 more tasks on one recipe
  await sessionTab(page);
  await page.locator('[data-ss-view="color"]').click();
  await page.locator('[data-ss-open]').first().click();
  const ticks = () => page.locator('[data-run-row]').evaluateAll(els => [els.filter(e => e.checked).length, els.length]);
  const [, total] = await ticks();
  assert.equal(await page.locator('#ss-all').textContent(), 'Unselect all');
  await page.locator('#ss-all').click();
  assert.deepEqual(await ticks(), [0, total]);
  assert.ok(await page.locator('#ss-run').isDisabled(), 'nothing to start');
  assert.equal(await page.locator('#ss-all').textContent(), 'Select all');
  await page.locator('[data-run-row]').first().check();
  assert.equal(await page.locator('#ss-all').textContent(), 'Unselect all');
  await page.locator('#ss-all').click();
  await page.locator('#ss-all').click();
  assert.deepEqual(await ticks(), [total, total]);
  assert.ok(await page.locator('#ss-run').isEnabled());
  assert.deepEqual(errors, []);
  await context.close();
});
