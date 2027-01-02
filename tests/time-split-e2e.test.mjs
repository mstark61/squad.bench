// Playwright E2E: splitting a task session's time across parts when it ends.
// Run: cd tests && node --test time-split-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-split-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

// A task with three parts, being timed and open on the painting screen.
async function open(parts = ['Armour', 'Cloak', 'Base']) {
  const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time: new Date('2027-01-01T20:00:00Z') });
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.evaluate(async names => {
    const s = window.__modules['src/state/store.js'].store;
    const paintId = s.state.paints[0].id;
    const step = id => ({ id, technique: 'Basecoat', medium: '', note: '', paintId, components: [{ paintId, parts: 1 }] });
    s.state.recipes.push({ id: 'r', name: 'R', folderId: s.state.folders[0].id, tags: [], notes: '',
      sections: names.map((partName, i) => ({ id: 'sec' + i, partName, steps: [step(`s${i}a`), step(`s${i}b`)] })) });
    s.state.jobs.push({ id: 'j', title: 'Split test', modelCount: 1, points: 0, folderId: s.state.folders[0].id, tags: [], status: 'ready', paintIds: [], appliedRecipeIds: ['r'], completedSteps: [], batchMatrix: {}, subAssemblies: [], timeLogs: [], photos: [], stepSamples: [], notes: '', createdAt: Date.now(), updatedAt: Date.now() });
    await s.persist();
    await window.__modules['src/state/timer.js'].startTimerForJob('j');
    await window.__modules['src/views/deskMode.js'].openDeskMode('j');
  }, parts);
  return { context, page, errors, wait: min => page.clock.fastForward(min * 60000) };
}
const end = async page => {
  await page.locator('#desk-end-btn').click();
  await page.locator('#desk-end-save').click();
};
const logs = page => page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs.find(j => j.id === 'j').timeLogs);
const shown = page => page.locator('.tsplit-min').allTextContents();

test('ticked parts start selected, split evenly, move in fives and save minutes per part', async () => {
  const { context, page, errors, wait } = await open();
  await wait(45);
  await page.locator('[data-desk-tick="0"]').click();
  await wait(45);
  await page.locator('[data-desk-tick="2"]').click();
  await page.locator('#desk-end-btn').click();
  assert.match(await page.locator('.desk-end-card .sub').first().textContent(), /2 steps done/);
  await page.locator('#desk-end-save').click();
  await page.locator('#tsplit-save').waitFor();
  assert.deepEqual(await shown(page), ['45m', '45m', '0m']);
  await page.locator('[data-nudge="1"][data-i="0"]').click();
  assert.deepEqual(await shown(page), ['50m', '40m', '0m']);
  await page.locator('input[data-i="2"]').check();
  assert.deepEqual(await shown(page), ['30m', '30m', '30m']);
  await page.locator('[data-nudge="1"][data-i="0"]').click();
  await page.locator('[data-nudge="1"][data-i="1"]').click();
  assert.deepEqual(await shown(page), ['35m', '30m', '25m'], 'the part not touched gives up time');
  await page.locator('#tsplit-save').click();
  await page.locator('#modal-root').waitFor({ state: 'hidden' });
  const [log] = await logs(page);
  assert.equal(log.minutes, 90);
  assert.deepEqual(log.parts.map(p => [p.name, p.minutes]), [['Armour', 35], ['Cloak', 30], ['Base', 25]]);

  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.deepEqual((await logs(page))[0].parts, log.parts, 'minutes survive a reload');
  await page.evaluate(() => window.__modules['src/views/catalogView.js'].openJobModal('j'));
  await page.locator('[data-jm-tab="time"]').click();
  assert.equal(await page.locator('.jm-log-steps').first().innerText(), 'Armour 35m · Cloak 30m · Base 25m', 'the split shows in the task log');
  assert.deepEqual(errors, []);
  await context.close();
});

test('odd and very short sessions still add up to the exact total; skipping keeps only the total', async () => {
  const { context, page, errors, wait } = await open();
  await wait(87);
  await end(page);
  await page.locator('#tsplit-save').waitFor();
  assert.ok(await page.locator('#tsplit-save').isDisabled(), 'nothing ticked, nothing to save');
  for (const i of [0, 1, 2]) await page.locator(`input[data-i="${i}"]`).check();
  assert.deepEqual(await shown(page), ['30m', '30m', '27m']);
  await page.locator('#tsplit-skip').click();
  assert.equal((await logs(page))[0].parts, undefined);

  const split = await page.evaluate(() => {
    const t = window.__modules['src/views/timeSplit.js'];
    const bad = [];
    for (let total = 1; total <= 200; total++) for (let n = 1; n <= Math.min(6, total); n++) {
      const mins = new Map(t.evenSplit(total, n).map((v, i) => [i, v]));
      const touched = new Map();
      const check = () => [...mins.values()].every(v => v >= 1) && [...mins.values()].reduce((a, b) => a + b, 0) === total;
      if (!check()) bad.push([total, n, 'even']);
      for (let k = 0; k < 40; k++) { t.nudge(mins, touched, k % n, k % 3 ? 1 : -1, total); if (!check()) { bad.push([total, n, k]); break; } }
    }
    return { bad, seven: t.evenSplit(7, 2), two: t.evenSplit(9, 2) };
  });
  assert.deepEqual(split, { bad: [], seven: [4, 3], two: [5, 4] });
  assert.deepEqual(errors, []);
  await context.close();
});

test('a one-part recipe is filled in without asking, and closing the window loses nothing', async () => {
  const one = await open(['Armour']);
  await one.wait(25);
  await end(one.page);
  await one.page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.jobs.find(j => j.id === 'j').timeLogs[0]?.parts);
  assert.equal(await one.page.locator('#tsplit').count(), 0);
  assert.equal((await logs(one.page))[0].parts[0].minutes, 25);
  await one.context.close();

  const { context, page, errors, wait } = await open();
  await wait(20);
  await end(page);
  await page.locator('#tsplit-save').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#modal-root').waitFor({ state: 'hidden' });
  assert.equal((await logs(page))[0].minutes, 20);
  assert.deepEqual(errors, []);
  await context.close();
});
