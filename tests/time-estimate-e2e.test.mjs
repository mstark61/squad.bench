// Time estimates in the app: the New task form and Tools > Time estimates.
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-estimates-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href + '?welcome=0';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openApp() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return { context, page, errors };
}
const form = page => page.evaluate(() => {
  const f = document.getElementById('new-job-form').elements;
  return { type: f.modelType.value, base: f.baseType.value, models: f.modelCount.value, effort: f.effort.value, batch: f.batchTask.checked, sub: f.subassembly.checked, time: `${f.estHours.value}:${f.estMinutes.value}` };
});
const lastJob = page => page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs.at(-1));

test('New task opens on Heavy Infantry and turns Custom when a field changes', async () => {
  const { context, page, errors } = await openApp();
  await page.click('#btn-new-job');
  assert.deepEqual(await form(page), { type: 'heavy', base: 'heavy', models: '5', effort: 'normal', batch: true, sub: false, time: '6:25' });

  await page.fill('#nj-model-count', '4');
  assert.deepEqual(await form(page), { type: 'custom', base: 'heavy', models: '4', effort: 'normal', batch: true, sub: false, time: '5:8' });
  await page.fill('#nj-model-count', '');
  assert.equal((await form(page)).time, '0:0');

  await page.selectOption('#nj-type', 'light');
  assert.deepEqual(await form(page), { type: 'light', base: 'light', models: '10', effort: 'normal', batch: true, sub: false, time: '3:15' });
  await page.check('[name="subassembly"]');
  assert.deepEqual(await form(page), { type: 'custom', base: 'light', models: '10', effort: 'normal', batch: true, sub: true, time: '5:45' });

  // Kept through a trip to Folders
  await page.click('#nj-manage-folders');
  await page.click('#fm-back');
  assert.deepEqual(await form(page), { type: 'custom', base: 'light', models: '10', effort: 'normal', batch: true, sub: true, time: '5:45' });

  await page.fill('#nj-title', 'Guardsmen');
  await page.click('#new-job-form [type="submit"]');
  await page.locator('#jm-est-remaining').waitFor();
  const job = await lastJob(page);
  assert.equal(job.baseType, 'light');
  assert.equal(job.modelType, 'custom');
  assert.equal(job.estimatePerModel, 34.5);
  assert.equal((await page.textContent('#jm-est-remaining')).trim(), 'About 5h 45m left');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Tools settings change new estimates and survive a reload', async () => {
  const { context, page, errors } = await openApp();
  await page.click('[data-nav-tab="tools"]:visible');
  await page.click('#tool-estimates');
  await page.fill('[name="heavy-normal"]', '100');
  await page.fill('[name="heavy-savings"]', '');
  await page.fill('[name="extra"]', '2');
  await page.click('#te-form [type="submit"]');
  await page.getByText('Saved time estimates').waitFor();
  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const saved = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.estimateTypes);
  assert.deepEqual(saved.map(({ updatedAt, ...e }) => e), [
    { id: 'heavy', normal: 100, models: null, savings: 0 },
    { id: 'effort', quick: null, extra: 2, sub: null }
  ]);
  await page.click('[data-nav-tab="catalog"]:visible');
  await page.click('#btn-new-job');
  assert.equal((await form(page)).time, '8:20');
  await page.selectOption('#nj-effort', 'extra');
  assert.equal((await form(page)).time, '16:40');

  await page.click('#cancel-new-job');
  await page.click('[data-nav-tab="tools"]:visible');
  await page.click('#tool-estimates');
  await page.click('#te-reset');
  await page.click('#te-form [type="submit"]');
  assert.deepEqual(await page.evaluate(() => window.__modules['src/state/store.js'].store.state.estimateTypes), []);
  assert.deepEqual(errors, []);
  await context.close();
});
