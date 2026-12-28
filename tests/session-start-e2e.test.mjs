// Playwright E2E: the Session tab with a long queue, starting a task (with and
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

test('a long queue is all listed with a way in to each, and a task without a recipe can be started', async () => {
  const { context, page, errors } = await open({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  await seedQueue(page, { withRecipeEvery: 9 }); // every 9th job (10 of them) has a recipe
  await sessionTab(page);
  await page.locator('.ss-tasks').waitFor();
  assert.equal(await page.locator('.ss-tasks > li:not(.ss-more)').count(), 96, '87 added plus 9 unfinished sample tasks');
  assert.ok(await page.locator('#modal-root').isHidden(), 'a full tab, not a sheet');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing cut off on the right');

  await page.locator('[data-ss-start="job_q0"]').click(); // job_q0 has no recipe
  await page.locator('#desk-add-step').waitFor();
  assert.ok(await page.evaluate(() => Boolean(window.__modules['src/state/store.js'].store.state.activeTimer)), 'timer keeps running');
  assert.deepEqual(errors, []);
  await context.close();
});

test('time up: timer pauses and a prompt offers more time or wrapping up', async () => {
  const { context, page, errors } = await open();
  await sessionTab(page);
  await page.locator('[data-ss-limit="30"]').click();
  await page.locator('[data-ss-start]').first().click();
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
    return { paused: Boolean(s.state.activeTimer?.pausedAt), rem: t.getCountdownRemainingMs(), running: t.isQuickSessionRunning() };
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

test('Paint Table: color-first Paint Pot Deck, live Run Sheet, Bench Alarm readout, and out-of-stock substitute', async () => {
  const { context, page, errors } = await open();
  await sessionTab(page);
  await page.locator('.ss-pot').first().waitFor();

  // Desktop pre-loads the top batch paint pot into the live Run Sheet for 1-tap launch.
  assert.match(await page.locator('.ss-pot').first().textContent(), /Batch/);
  assert.ok(await page.locator('.ss-stage .ss-run-slab').isVisible());
  assert.ok(await page.locator('#ss-run').isEnabled());

  // Bench Alarm starts Off and shows real clock time when armed (preset or custom).
  assert.equal((await page.locator('#ss-alarm-readout').textContent()).trim(), 'Off');
  await page.locator('[data-ss-limit="60"]').click();
  assert.match(await page.locator('#ss-alarm-readout').textContent(), /^Rings at /);
  await page.fill('#ss-custom-min', '45');
  assert.match(await page.locator('#ss-alarm-readout').textContent(), /^Rings at /);
  await page.locator('[data-ss-limit="open"]').click();
  assert.equal((await page.locator('#ss-alarm-readout').textContent()).trim(), 'Off');

  // Picking a mix paint pot switches the Run Sheet live and renders mix component chips.
  const mixPot = page.locator('.ss-pot', { hasText: 'Mix' }).first();
  await mixPot.click();
  assert.ok(await page.locator('.ss-mix-chip').count() >= 2);

  // Out-of-stock paint displays warning with closest in-stock substitute from rack.
  await page.evaluate(async () => {
    const s = window.__modules['src/state/store.js'].store;
    const red = s.state.paints.find(p => /Mephiston Red/i.test(p.name));
    if (red) red.stock = 'out';
    await s.persist();
    s.notify();
  });
  await page.locator('.ss-pot', { hasText: 'Mephiston Red' }).first().click();
  assert.match(await page.locator('.ss-warn').textContent(), /out of stock/i);
  assert.match(await page.locator('.ss-warn').textContent(), /Closest on hand:/);

  assert.deepEqual(errors, []);
  await context.close();
});

