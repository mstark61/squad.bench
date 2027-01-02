// Model size on tasks, Tools > Time per model, and the session alarm's custom minutes.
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-times-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
// Start without the sample data's finished units: these tests earn their own.
).replace('  addFinishedUnits({ folders, recipes, jobs });\n', ''));
const APP_URL = pathToFileURL(testHtml).href + '?welcome=0';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('a new task has a size, and finishing timed tasks draws the graph', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  await page.click('#btn-new-job');
  assert.equal(await page.inputValue('#nj-size'), 'medium');
  await page.fill('#nj-title', 'Ogres');
  await page.selectOption('#nj-size', 'large');
  await page.click('#new-job-form [type="submit"]');
  await page.locator('#jm-done').waitFor();
  assert.equal(await page.locator('#jm-est-remaining').count(), 0);
  await page.click('[data-jm-tab="details"]');
  assert.equal(await page.inputValue('#jm-size'), 'large');
  await page.click('[data-jm-tab="time"]');
  await page.click('#jm-add-time');
  await page.fill('#tpick-m', '50');
  await page.click('#tpick-next');
  // A recipe with several parts asks where the time went
  await page.locator('#tsplit, #jm-add-time').first().waitFor();
  if (await page.locator('#tsplit-skip').count()) await page.click('#tsplit-skip');
  await page.selectOption('#jm-status', 'done');
  await page.click('#jm-done');

  await page.click('[data-nav-tab="tools"]:visible');
  await page.click('#tool-paint-times');
  const large = page.locator('.pt-size[data-size="large"]');
  await large.waitFor();
  assert.match(await large.innerText(), /Latest 50m a model/);
  await large.locator('.pt-dot').click();
  assert.match(await large.locator('[data-pt-note]').innerText(), /Ogres: 50m a model/);
  assert.match(await page.locator('.pt-size[data-size="small"]').innerText(), /No times yet/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a custom number of minutes sets the session alarm and is remembered', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator(':is(#btn-open-desk-mobile, #btn-open-desk-tab):visible').click();
  await page.fill('#ss-custom-min', '45');
  assert.equal(await page.locator('[data-ss-limit].on').count(), 0);
  await page.locator('[data-ss-view="task"]').click();
  await page.locator('[data-ss-group]').first().click();
  await page.locator('.ss-steps [data-ss-play]').first().click();
  await page.locator('.desk-run-line').waitFor();
  const plan = await page.evaluate(() => window.__modules['src/state/timer.js'].getSessionToolsState().activePlan.targetMinutes);
  assert.equal(plan, 45);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the sample data draws a line for every size', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(pathToFileURL(INDEX_HTML).href + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.click('[data-nav-tab="tools"]:visible');
  await page.click('#tool-paint-times');
  for (const size of ['small', 'medium', 'large', 'xlarge']) {
    const dots = await page.locator(`.pt-size[data-size="${size}"] .pt-dot`).count();
    assert.ok(dots >= 2, `${size}: ${dots} dots`);
  }
  assert.equal(await page.locator('#pt-left-off').count(), 0);
  await context.close();
});

test('the session alarm plays through audio opened by a tap, and rings on silent', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__audio = { made: 0, tones: 0, types: [] };
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor() { super(); window.__audio.made++; }
      createOscillator() { window.__audio.tones++; return super.createOscillator(); }
    };
    Object.defineProperty(navigator, 'audioSession', { value: { set type(v) { window.__audio.types.push(v); } } });
  });
  await page.clock.install();
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator(':is(#btn-open-desk-mobile, #btn-open-desk-tab):visible').click();
  assert.equal(await page.locator('#ss-test-alarm').count(), 0);
  await page.fill('#ss-custom-min', '1');
  await page.locator('[data-ss-view="task"]').click();
  await page.locator('[data-ss-group]').first().click();
  await page.locator('.ss-steps [data-ss-play]').first().click();
  await page.locator('.desk-run-line').waitFor();
  await page.clock.runFor(65000);
  await page.waitForFunction(() => window.__audio.tones === 9);
  await page.clock.runFor(10000);
  const audio = await page.evaluate(() => window.__audio);
  assert.equal(audio.made, 1, 'the alarm reuses the audio opened by the tap');
  assert.deepEqual(audio.types, ['playback', 'auto']);
  await context.close();
});

test('new task: -1, +1 and +5 change the model count between 0 and 60, and 0 is kept', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.click('#btn-new-job');
  assert.equal(await page.locator('label[for="nj-status"]').innerText(), 'Ready to Paint?');
  assert.deepEqual(await page.locator('#nj-status option').allInnerTexts(), ['Not Ready', 'Ready']);
  const count = () => page.inputValue('#nj-model-count');
  const tap = n => page.click(`[data-nj-step="${n}"]`);
  await tap(5); await tap(1);
  assert.equal(await count(), '7');
  await tap(-1);
  assert.equal(await count(), '6');
  await page.fill('#nj-model-count', '99');
  await page.locator('#nj-model-count').blur();
  assert.equal(await count(), '60');
  await tap(5);
  assert.equal(await count(), '60');
  await page.fill('#nj-model-count', '0');
  await tap(-1);
  assert.equal(await count(), '0');
  await page.fill('#nj-title', 'Empty box');
  await page.click('#new-job-form [type="submit"]');
  await page.locator('#jm-done').waitFor();
  const stored = () => page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs.find(j => j.title === 'Empty box').modelCount);
  assert.equal(await stored(), 0);
  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.equal(await stored(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});
