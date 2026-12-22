// Playwright E2E: Design A1 workflow — Jobs + Sidekick Up Next Queue,
// 1-Sheet Plan Session (By Time Smart & By Job), At the Desk (Model-First Hero,
// persistent Paint Runs, top red-dot recording box), and 3-button End modal.
// Run: cd tests && node --test session-tools-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-session-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

const planState = page => page.evaluate(() => {
  const t = window.__modules['src/state/timer.js'];
  const s = window.__modules['src/state/store.js'].store;
  const st = t.getSessionToolsState();
  return {
    running: t.isQuickSessionRunning(),
    plan: st.activePlan,
    countdown: st.countdown,
    remMs: t.getCountdownRemainingMs(),
    activeTimer: s.state.activeTimer,
    deskOpen: s.deskState.open,
    deskJobId: s.deskState.jobId
  };
});

test('Design A1 Desktop: Sidekick Queue, 1-Sheet Plan Session (By Time & By Job), At the Desk, and 3-button End modal', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  // Desktop shows Sidekick Up Next Queue beside Jobs; no duplicate #btn-start-session
  await page.locator('#home-queue-sidekick').waitFor();
  assert.equal(await page.locator('#btn-start-session').count(), 0, 'no duplicate Start Session banner');
  assert.ok(await page.locator('#home-queue-sidekick .hq-item').count() >= 2, 'queued jobs shown in Sidekick');

  // Single ▶ Plan Session button opens the 1-Sheet Plan Session modal (By Time & By Job only)
  await page.locator(':is(#btn-open-desk-mobile, #btn-open-desk-tab):visible').click();
  await page.locator('#session-wizard[data-step="sheet"]').waitFor();
  assert.equal(await page.locator('[data-sw-mode]').count(), 2, 'Queue as is and Smart queue');
  assert.equal(await page.locator('[data-sw-mode="time"], [data-sw-mode="job"], [data-sw-mode="paint"]').count(), 0, 'old modes removed');
  assert.deepEqual(await page.locator('[data-sw-len]').evaluateAll(els => els.map(e => e.dataset.swLen)), ['30', '60', '90', 'open'], '30/60/90/Open length pills');

  // Toggle 60 min and verify Paint Runs preview updates live on the same sheet
  await page.locator('[data-sw-len="60"]').click();
  await page.locator('[data-sw-mode="asis"]').click();
  await page.locator('.sw-run-compact').first().waitFor();
  assert.ok(await page.locator('.sw-asis-list .sw-needs-row').count() >= 2, 'Queue listed');

  // Switch to Smart queue (pool with checkboxes) and back
  await page.locator('[data-sw-mode="smart"]').click();
  await page.locator('#sw-similar').waitFor();
  await page.locator('[data-sw-mode="asis"]').click();

  await page.locator('#sw-start').click();
  await page.locator('#desk-rec-box').waitFor();
  await page.locator('#desk-paint-runs-panel').waitFor();
  await page.locator('.desk-hero-model-title').waitFor();
  const overlayGeo = await page.evaluate(() => {
    const el = document.querySelector('.desk-overlay');
    const r = el.getBoundingClientRect();
    return { pos: getComputedStyle(el).position, top: Math.round(r.top), height: Math.round(r.height), vh: window.innerHeight };
  });
  assert.equal(overlayGeo.pos, 'fixed', 'At the Desk overlay must be position: fixed');
  assert.equal(overlayGeo.top, 0, 'At the Desk overlay must start at top of viewport');
  assert.ok(overlayGeo.height >= overlayGeo.vh - 2, 'At the Desk overlay must fill the viewport');

  const st = await planState(page);
  assert.equal(st.running, true);
  assert.equal(st.deskOpen, true);
  assert.ok(st.plan.items.length >= 1);
  assert.ok(await page.locator('#desk-paint-runs-panel .desk-run-card').count() >= 1, 'persistent Paint Runs visible');
  assert.equal(await page.locator('#desk-pull-paints-btn').count(), 0);
  assert.equal(await page.locator('#desk-thumb-skip').count(), 0, 'clean single-button bottom bar');

  // Complete a step via Done · Next Step
  const firstStepKey = st.plan.items[0].stepKey;
  await page.locator('#desk-check-step').click();
  await page.waitForFunction(key => {
    const { store } = window.__modules['src/state/store.js'];
    return store.state.jobs.some(j => (j.completedSteps || []).includes(key));
  }, firstStepKey);

  // Pause & Resume timer in the top recording box
  await page.locator('#desk-timer-pause').click();
  await page.locator('#desk-timer-resume').waitFor();
  await page.locator('#desk-timer-resume').click();
  await page.locator('#desk-timer-pause').waitFor();

  // Click End & Log -> 3-button End At the Desk Session modal
  await page.locator('#desk-end-btn').click();
  await page.locator('#desk-end-modal').waitFor();
  assert.equal(await page.locator('#desk-end-modal .desk-end-actions button').count(), 3, 'exactly 3 End modal buttons');

  // Keep Painting closes modal and stays At the Desk
  await page.locator('#desk-end-keep').click();
  await page.waitForFunction(() => !document.getElementById('desk-end-modal'));
  assert.equal((await planState(page)).deskOpen, true);

  // End & Log Time logs time and returns Home
  const logsBefore = await page.evaluate(() =>
    window.__modules['src/state/store.js'].store.state.jobs.reduce((n, j) => n + (j.timeLogs || []).length, 0)
  );
  await page.locator('#desk-end-btn').click();
  await page.locator('#desk-end-save').click();
  await page.waitForFunction(() => !window.__modules['src/state/store.js'].store.deskState.open);
  const logsAfter = await page.evaluate(() =>
    window.__modules['src/state/store.js'].store.state.jobs.reduce((n, j) => n + (j.timeLogs || []).length, 0)
  );
  assert.ok(logsAfter > logsBefore, 'End & Log Time recorded a time log');
  assert.equal((await planState(page)).running, false);

  assert.deepEqual(errors, []);
  await context.close();
});

test('Design A1 Phone: Tasks | Queue toggle and End & Discard Time from End modal', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  // Phone segmented switch toggles between Jobs and Up Next
  await page.locator('[data-home-sub="queue"]').click();
  assert.ok(await page.locator('#home-queue-sidekick').isVisible(), 'Queue visible on phone when toggled');
  await page.locator('[data-home-sub="jobs"]').click();

  // Open Plan Session from the phone bottom nav, pick Open-ended, start, then End & Discard Time
  await page.locator('#btn-open-desk-mobile').click();
  await page.locator('[data-sw-len="open"]').click();
  await page.locator('#sw-start').click();
  await page.locator('#desk-rec-box').waitFor();

  const logsBefore = await page.evaluate(() =>
    window.__modules['src/state/store.js'].store.state.jobs.reduce((n, j) => n + (j.timeLogs || []).length, 0)
  );
  await page.locator('#desk-end-btn').click();
  assert.equal((await page.locator('#desk-end-discard').innerText()).trim(), 'End & Discard Time');
  await page.locator('#desk-end-discard').click();
  await page.waitForFunction(() => !window.__modules['src/state/store.js'].store.deskState.open);
  const logsAfter = await page.evaluate(() =>
    window.__modules['src/state/store.js'].store.state.jobs.reduce((n, j) => n + (j.timeLogs || []).length, 0)
  );
  assert.equal(logsAfter, logsBefore, 'End & Discard Time does not log a session');
  assert.equal((await planState(page)).running, false);

  assert.deepEqual(errors, []);
  await context.close();
});
