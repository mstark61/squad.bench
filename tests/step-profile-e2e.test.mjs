// Playwright E2E tests for Phase 1: Step time profile
// Run: cd tests && node --test step-profile-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-step-profile-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('timer pause/resume and step completion sampling', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  // Open Job 2 (Captain in Terminator Armour, 1 model, Ultramarines recipe)
  await page.locator('[data-open-job="job_2"]').first().click();
  await page.locator('[data-jm-tab="time"]').click();
  await page.locator('#jm-timer-start').waitFor();

  // Start timer, pause, resume, then backdate startedAt by 12 min with a 4 min pause (net 8 min)
  await page.locator('#jm-timer-start').click();
  await page.locator('#jm-timer-pause').waitFor();
  await page.locator('#jm-timer-pause').click();
  await page.locator('#jm-timer-resume').waitFor();
  await page.locator('#jm-timer-resume').click();
  await page.locator('#jm-timer-pause').waitFor();

  await page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    const now = Date.now();
    store.state.activeTimer.startedAt = now - 12 * 60000;
    store.state.activeTimer.pauses = [{ start: now - 8 * 60000, end: now - 4 * 60000 }];
  });

  // Tick first step (st_u1) -> should record ~8m sample and stepDoneAt
  await page.locator('[data-jm-tab="steps"]').click();
  await page.locator('[data-toggle-step-check="st_u1"]').check();
  await page.locator('[data-jm-tab="time"]').click();
  await page.locator('#jm-timer-stop').waitFor();
  assert.equal(await page.locator('#jm-step-samples').count(), 0, 'measured step times are no longer listed');

  const sampleInfo = await page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    const j = store.state.jobs.find(x => x.id === 'job_2');
    return {
      doneAt: j.stepDoneAt.st_u1,
      samples: j.stepSamples
    };
  });
  assert.ok(sampleInfo.doneAt > 0, 'stepDoneAt recorded');
  assert.equal(sampleInfo.samples.length, 1);
  assert.ok(sampleInfo.samples[0].perModelMin >= 7.5 && sampleInfo.samples[0].perModelMin <= 8.5, `expected ~8m, got ${sampleInfo.samples[0].perModelMin}`);

  // Stop & log timer and close modal
  await page.locator('#jm-timer-stop').click();
  await page.locator('#tsplit-skip').click();
  await page.locator('#jm-timer-start').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#modal-root').waitFor({ state: 'hidden' });

  // Stats tab no longer shows the "Where your time goes" card
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.locator('#tool-stats').click();
  await page.locator('#stats-heatmap, .heatmap-grid').first().waitFor();
  assert.equal(await page.locator('#stats-where-time-goes').count(), 0);

  assert.deepEqual(errors, []);
  await context.close();
});
