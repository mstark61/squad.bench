// Playwright E2E tests for Phase 4: Multi-job Desk Mode, Color Run Banners, Suggested Order, old saved dry data
// Run: cd tests && node --test smart-queue-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-smart-queue-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('multi-job Desk tray from Queue, Color-Run banner, Suggested Order, and no leftover dry-time UI', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  // The old Painting queue screen is gone from Tools; the multi-job desk tray
  // still opens for two jobs.
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.locator('#tool-readme').waitFor();
  assert.equal(await page.locator('#tool-queue').count(), 0, 'Painting queue removed from Tools');
  await page.evaluate(() => window.__modules['src/views/deskMode.js'].openDeskMode('job_1', { multiJobIds: ['job_1', 'job_2'] }));

  // Verify Desk Mode Multi-Job Tray has 2 jobs and Suggested Order card is present
  await page.locator('#desk-multi-job-tray').waitFor();
  assert.equal(await page.locator('#desk-multi-job-tray [data-desk-tray-job]').count(), 2);
  await page.locator('#desk-suggested-order-card').waitFor();

  // Switch to job_2 and mark a step done: no dry timer chips or Switch banner appear any more
  await page.locator('[data-desk-tray-job="job_2"]').click();
  await page.locator('#desk-check-step').click();
  await page.locator('#desk-multi-job-tray').waitFor();
  assert.equal(await page.locator('#desk-part-dry-chips, [data-part-dry-chip], #desk-switch-banner').count(), 0);
  await page.locator('#desk-suggested-order-card').waitFor();

  // Old saved smart-queue data with dry timers/defaults still loads; the dry keys are ignored
  await page.evaluate(() => {
    localStorage.setItem('squadbench_smart_queue_v1', JSON.stringify({
      dryDefaults: { contrast: 99 },
      dryTimers: [{ id: 'job_1::s', jobId: 'job_1', sectionId: 's', endsAt: Date.now() + 600000 }],
      paletteIdleMin: 45, palettePaints: {}, deskSessionJobs: ['job_1'], deskStepByJob: {}, useSuggestedOrder: false
    }));
  });
  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const loaded = await page.evaluate(() => window.__modules['src/state/smartQueue.js'].getSmartQueueState());
  assert.equal('dryTimers' in loaded, false);
  assert.equal('dryDefaults' in loaded, false);
  assert.equal(loaded.paletteIdleMin, 45);

  // The Dry Times tool is gone from the Tools tab
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.locator('#tool-readme').waitFor();
  assert.equal(await page.locator('#tool-dry-times').count(), 0);

  assert.deepEqual(errors, []);
  await context.close();
});
