// Playwright E2E: At the Desk step navigation (‹ › buttons and arrow keys),
// Done with undo, Cmd/Ctrl shortcuts left alone, and Escape on the End dialog.
// Run: cd tests && node --test desk-nav-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-desknav-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

const stepIdx = page => page.evaluate(() => window.__modules['src/state/store.js'].store.deskState.stepIdx);
const doneCount = page => page.evaluate(() => {
  const s = window.__modules['src/state/store.js'].store;
  return (s.state.jobs.find(j => j.id === s.deskState.jobId)?.completedSteps || []).length;
});

test('At the Desk: step back and forward, undo Done, ignore Ctrl+C, Escape closes End dialog first', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.evaluate(() => {
    const s = window.__modules['src/state/store.js'].store;
    const job = s.state.jobs.find(j => (j.appliedRecipeIds || []).length && j.status !== 'done');
    return window.__modules['src/views/deskMode.js'].openDeskMode(job.id);
  });
  await page.locator('#desk-next-step').waitFor();
  // The bottom dock spans the full width and shows session progress.
  const dock = await page.evaluate(() => { const r = document.querySelector('.desk-dock').getBoundingClientRect(); return { left: r.left, width: r.width, vw: innerWidth }; });
  assert.equal(dock.left, 0);
  assert.equal(dock.width, dock.vw, 'dock spans the screen');
  assert.ok(await page.locator('.desk-dock-progress[role="progressbar"]').count(), 'progress line present');

  const start = await stepIdx(page);
  await page.locator('#desk-next-step').click();
  assert.equal(await stepIdx(page), start + 1, '› moves to the next step');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await stepIdx(page), start, '← moves back');

  // Ctrl/Cmd+C must not tick the step off.
  const before = await doneCount(page);
  await page.keyboard.press('Control+c');
  assert.equal(await doneCount(page), before, 'Ctrl+C does not mark a step done');

  // Done, then Undo from the toast. A batch first asks how many models.
  await page.locator('#desk-check-step').click();
  await page.keyboard.press('Escape');
  await page.locator('#desk-log-sheet').waitFor({ state: 'detached' });
  assert.equal(await doneCount(page), before, 'Escape closes the models sheet without logging');
  await page.locator('#desk-check-step').click();
  await page.locator('#desk-log-form button[type="submit"]').click();
  await page.waitForFunction(n => {
    const s = window.__modules['src/state/store.js'].store;
    return s.state.jobs.some(j => (j.completedSteps || []).length > n);
  }, before);
  await page.locator('.toast-undo-btn').last().click();
  await page.waitForFunction(n => {
    const s = window.__modules['src/state/store.js'].store;
    return (s.state.jobs.find(j => j.id === s.deskState.jobId)?.completedSteps || []).length === n;
  }, before);

  // Escape closes the End dialog, not the desk; closing the desk resets it.
  await page.locator('#desk-end-btn').click();
  await page.locator('#desk-end-keep').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#desk-end-keep').count(), 0, 'End dialog closed');
  assert.ok(await page.evaluate(() => window.__modules['src/state/store.js'].store.deskState.open), 'desk still open');
  assert.deepEqual(errors, []);
  await context.close();
});
