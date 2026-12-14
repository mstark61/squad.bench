// Job status: a task with a recipe is on one of the recipe's Parts (or Complete),
// a task without one is Not Ready / Ready / Complete, and older saves, imports and
// sync files map to the nearest status instead of breaking.
// Run: cd tests && npm install && npx playwright install chromium && node --test job-status-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-status-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openApp() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return { context, page, errors };
}

test('a task with a recipe lists its Parts plus Complete and saves a part key', async () => {
  const { context, page, errors } = await openApp();
  const info = await page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    const job = store.state.jobs.find(j => (j.appliedRecipeIds || []).length);
    const rec = store.state.recipes.find(r => r.id === job.appliedRecipeIds[0]);
    return { id: job.id, parts: rec.sections.map(s => s.partName), secId: rec.sections[1].id };
  });
  await page.locator(`[data-open-job="${info.id}"]`).first().click();
  const sel = page.locator('#jm-status');
  await sel.waitFor();
  const opts = (await sel.locator('option').allTextContents()).map(s => s.trim());
  assert.deepEqual(opts, [...info.parts, 'Complete']);

  await sel.selectOption({ label: info.parts[1] });
  const saved = await page.evaluate(id => window.__modules['src/state/store.js'].store.state.jobs.find(j => j.id === id).status, info.id);
  assert.equal(saved, 'part:' + info.secId);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a task with no recipe offers Not Ready / Ready / Complete, defaulting to Not Ready', async () => {
  const { context, page, errors } = await openApp();
  const id = await page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    const job = store.state.jobs.find(j => !(j.appliedRecipeIds || []).length);
    return job.id;
  });
  await page.locator(`[data-open-job="${id}"]`).first().click();
  const sel = page.locator('#jm-status');
  await sel.waitFor();
  assert.deepEqual((await sel.locator('option').allTextContents()).map(s => s.trim()), ['Not Ready', 'Ready', 'Complete']);
  await sel.selectOption({ label: 'Ready' });
  const saved = await page.evaluate(id => window.__modules['src/state/store.js'].store.state.jobs.find(j => j.id === id).status, id);
  assert.equal(saved, 'ready');
  // A brand-new task defaults to Not Ready
  const def = await page.evaluate(() => {
    const { STATUS_FLOW, getJobStatusKey } = window.__modules['src/state/store.js'];
    return { first: STATUS_FLOW[0], key: getJobStatusKey({ id: 'n', title: 'n' }, { recipes: [] }) };
  });
  assert.deepEqual(def, { first: 'not_ready', key: 'not_ready' });
  assert.deepEqual(errors, []);
  await context.close();
});

test('old saves, old stage names, Complete jobs, and legacy CSVs migrate cleanly', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const out = await page.evaluate(() => {
    const { migrateStateToV2, mergeStates } = window.__modules['src/db/storage.js'];
    const { planCsvImport } = window.__modules['src/views/bulkJobs.js'];
    const raw = ['wip', 'based', 'primed', 'Base Color', 'Edge Highlighting', 'sealed', 'matte', 'varnished',
      'unbuilt', 'Box', 'built', 'nonsense', undefined,
      'done', 'Complete', 'finished', 'ready', 'Not Ready', 'part:sec_AbC']
      .map((status, i) => ({ id: 'j' + i, title: 'Job ' + i, status }));
    const migrated = migrateStateToV2({ jobs: raw }).jobs.map(j => j.status);
    const base = migrateStateToV2({ jobs: [{ id: 'a', title: 'A', status: 'done' }] });
    const merged = mergeStates(base, { ...base, jobs: [{ id: 'a', title: 'A', status: 'done' }, { id: 'b', title: 'B', status: 'sealed' }] });

    const legacyCsv = [
      'Name,Status,Models',
      'Old Complete Squad,Complete,5',
      'Old Basing Hero,Basing,1',
      'Sealed Tank,Sealed,1',
      'Boxed Unit,Box,3'
    ].join('\n');
    const csvPlan = planCsvImport(legacyCsv, { matchByName: false });
    return {
      migrated,
      merged: merged.merged.jobs.map(j => j.status).sort(),
      csvStatuses: csvPlan.rows.map(r => [r.patch?.title, r.patch?.status])
    };
  });
  assert.deepEqual(out.migrated, [
    'ready', 'ready', 'ready', 'ready', 'ready', 'ready', 'ready', 'ready',
    'not_ready', 'not_ready', 'not_ready', 'not_ready', 'not_ready',
    'done', 'done', 'done', 'ready', 'not_ready', 'part:sec_AbC'
  ]);
  assert.ok(out.merged.includes('done'), 'existing Complete job stays Complete');
  assert.ok(out.merged.includes('ready'), 'sealed alias merges as ready');
  assert.deepEqual(out.csvStatuses, [
    ['Old Complete Squad', 'done'],
    ['Old Basing Hero', 'ready'],
    ['Sealed Tank', 'ready'],
    ['Boxed Unit', 'not_ready']
  ]);
  await context.close();
});

test('getJobStatusKey resolves a stored status against the task\'s recipe and progress', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const out = await page.evaluate(() => {
    const { getJobStatusKey } = window.__modules['src/state/store.js'];
    const state = { recipes: [{ id: 'r1', name: 'R', sections: [
      { id: 's1', partName: 'One', steps: [{ id: 'a1' }, { id: 'a2' }] },
      { id: 's2', partName: 'Two', steps: [{ id: 'b1' }] }
    ] }] };
    const mk = (status, completedSteps = [], recipe = true) => ({ id: 'j', title: 'J', status, completedSteps, appliedRecipeIds: recipe ? ['r1'] : [] });
    return {
      readyPart1: getJobStatusKey(mk('ready'), state),
      readyPart2: getJobStatusKey(mk('ready', ['a1', 'a2']), state),
      stale: getJobStatusKey(mk('part:missing'), state),
      explicit: getJobStatusKey(mk('part:s2'), state),
      noRecipe: getJobStatusKey(mk('part:s2', [], false), state),
      noRecipeNotReady: getJobStatusKey(mk('not_ready', [], false), state),
      done: getJobStatusKey(mk('done'), state)
    };
  });
  assert.deepEqual(out, {
    readyPart1: 'part:s1', readyPart2: 'part:s2', stale: 'part:s1', explicit: 'part:s2',
    noRecipe: 'ready', noRecipeNotReady: 'not_ready', done: 'done'
  });
  await context.close();
});

test('advanceJobPartIfFinished moves to the next Part only when the current one is finished, never to Complete', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const out = await page.evaluate(() => {
    const { advanceJobPartIfFinished } = window.__modules['src/state/store.js'];
    const state = { recipes: [{ id: 'r1', name: 'R', sections: [
      { id: 's1', partName: 'One', steps: [{ id: 'a1' }, { id: 'a2' }] },
      { id: 's2', partName: 'Two', steps: [{ id: 'b1' }] }
    ] }] };
    const job = { id: 'j', title: 'J', status: 'part:s1', completedSteps: ['a1'], appliedRecipeIds: ['r1'] };
    const r1 = advanceJobPartIfFinished(job, state);
    const s1 = job.status;
    job.completedSteps = ['a1', 'a2'];
    const r2 = advanceJobPartIfFinished(job, state);
    const s2 = job.status;
    job.completedSteps = ['a1', 'a2', 'b1'];
    const r3 = advanceJobPartIfFinished(job, state);
    return { r1, s1, r2, s2, r3, s3: job.status };
  });
  assert.deepEqual(out, { r1: null, s1: 'part:s1', r2: 'part:s2', s2: 'part:s2', r3: null, s3: 'part:s2' });
  await context.close();
});

test('header no longer shows a version number', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const title = (await page.locator('.brand-title').innerText()).trim();
  assert.equal(title, 'Squad Bench');
  await context.close();
});

test('bulk Set Status lists recipe steps from selected tasks and skips tasks without that step', async () => {
  const { context, page, errors } = await openApp();
  const ids = await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const mk = (id, name, parts) => ({ id, name, folderId: store.state.folders[0]?.id || '', tags: [], notes: '',
      sections: parts.map((p, i) => ({ id: `${id}_s${i}`, partName: p, steps: [{ id: `${id}_s${i}_st`, paintId: '', components: [], technique: 'Layer', medium: '', note: '' }] })) });
    store.state.recipes.push(mk('rA', 'Recipe A', ['Prime', 'Armour', 'Basing']), mk('rB', 'Recipe B', ['Prime', 'Cloak']));
    const base = { modelCount: 1, points: 0, folderId: store.state.folders[0]?.id || '', tags: [], queueOrder: 999, paintIds: [], completedSteps: [], batchMatrix: {}, timeLogs: [], photos: [], subAssemblies: [], notes: '' };
    store.state.jobs.push(
      { ...base, id: 'tA', title: 'Bulk A', status: 'ready', appliedRecipeIds: ['rA'] },
      { ...base, id: 'tB', title: 'Bulk B', status: 'ready', appliedRecipeIds: ['rB'] },
      { ...base, id: 'tN', title: 'Bulk N', status: 'not_ready', appliedRecipeIds: [] });
    await store.persist(); store.notify();
    return ['tA', 'tB', 'tN'];
  });
  await page.locator('#btn-bulk-select').click();
  for (const id of ids) await page.locator(`[data-bulk-toggle="${id}"]`).first().click();
  const opts = (await page.locator('#bulk-status-sel option').allTextContents()).map(s => s.trim());
  assert.deepEqual(opts, ['Prime', 'Armour', 'Basing', 'Cloak', 'Not Ready', 'Ready', 'Complete']);

  // Shared name: each task goes to its own recipe's Prime; the no-recipe task is skipped
  await page.locator('#bulk-status-sel').selectOption({ label: 'Prime' });
  await page.locator('#bulk-apply-status').click();
  let st = await page.evaluate(() => Object.fromEntries(window.__modules['src/state/store.js'].store.state.jobs.filter(j => j.id.startsWith('t') && j.title.startsWith('Bulk')).map(j => [j.id, j.status])));
  assert.deepEqual(st, { tA: 'part:rA_s0', tB: 'part:rB_s0', tN: 'not_ready' });

  // A name only one recipe has: only that task changes
  await page.locator('#bulk-status-sel').selectOption({ label: 'Cloak' });
  await page.locator('#bulk-apply-status').click();
  st = await page.evaluate(() => Object.fromEntries(window.__modules['src/state/store.js'].store.state.jobs.filter(j => j.title.startsWith('Bulk')).map(j => [j.id, j.status])));
  assert.deepEqual(st, { tA: 'part:rA_s0', tB: 'part:rB_s1', tN: 'not_ready' });

  // Leaving bulk mode shows the Current Step label above the dropdown
  await page.locator('#btn-bulk-select').click();
  const card = page.locator(`[data-set-job-status="tA"]`).first();
  await card.waitFor();
  const labelBox = await page.locator('.status-step-label').first().boundingBox();
  assert.ok(labelBox && labelBox.height > 0);
  assert.equal((await page.locator('.status-step-label').first().textContent()).trim(), 'Current Step:');
  assert.deepEqual(errors, []);
  await context.close();
});
