// Playwright E2E: from Paints > Shopping, a substitute from the rack can be
// swapped into the recipes you pick, and into the tasks that use them. Also
// the single plus buttons and the Tools list.
// Run: cd tests && node --test shopping-swap-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-shop-swap-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('each plus is a single button, and Tools starts with Appearance and holds the other ways to add', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const go = tab => page.locator(`[data-nav-tab="${tab}"]:visible`).first().click();
  for (const [tab, id] of [['catalog', 'btn-new-job'], ['recipes', 'btn-new-recipe'], ['paints', 'btn-new-paint']]) {
    await go(tab);
    assert.deepEqual(await page.locator('#view-actions button').evaluateAll(els => els.map(e => e.id)), [id]);
  }
  await go('tools');
  const ids = await page.locator('#view-tools .tool-row').evaluateAll(els => els.map(e => e.id));
  assert.equal(ids[0], 'tool-theme');
  for (const id of ['tool-mass-add', 'tool-jobs-csv', 'tool-paste-recipe', 'tool-photo-recipe', 'tool-preset-recipes', 'tool-import-recipe', 'tool-paints-csv']) assert.ok(ids.includes(id), id);
  await page.close();
});

test('a substitute is swapped only into the chosen recipes, and can be undone', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  // Two recipes and two tasks use a paint that is Out; a near twin is in stock.
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const paint = (id, stock, hex) => ({ id, brand: 'Test', name: id, paintType: 'Base', hex, stock });
    store.state.paints.push(paint('old_red', 'out', '#a01016'), paint('new_red', 'in_stock', '#a01118'), paint('other', 'in_stock', '#204060'));
    const recipe = (id, components) => ({ id, name: id, folderId: '', tags: [], notes: '', sections: [
      { id: `${id}_sec`, partName: 'Armor', steps: [{ id: `${id}_st`, technique: 'Base', paintId: components[0].paintId, components }] }
    ] });
    store.state.recipes.push(
      recipe('rec_one', [{ paintId: 'old_red', parts: 2 }, { paintId: 'new_red', parts: 1 }]),
      recipe('rec_two', [{ paintId: 'old_red', parts: 1 }])
    );
    const job = (id, rid) => ({ id, title: id, modelCount: 1, status: 'built', appliedRecipeIds: [rid], paintIds: ['old_red'], completedSteps: [], batchMatrix: {}, stepSamples: [] });
    store.state.jobs.push(job('job_one', 'rec_one'), job('job_two', 'rec_two'));
    await store.persist();
    store.notify();
  });
  const read = () => page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    const comps = id => store.state.recipes.find(r => r.id === id).sections[0].steps[0].components.map(c => `${c.paintId}:${c.parts}`);
    const job = id => store.state.jobs.find(j => j.id === id).paintIds;
    return { one: comps('rec_one'), two: comps('rec_two'), jobOne: job('job_one'), jobTwo: job('job_two') };
  });
  const before = await read();

  await page.locator('[data-nav-tab="paints"]:visible').first().click();
  await page.click('[data-paint-subtab="shopping"]');
  await page.click('#view-paints [data-equiv-paint="old_red"]');
  await page.click('[data-eq-use="new_red"]');
  assert.equal(await page.locator('[data-eq-swap-rec]').count(), 2);
  assert.equal(await page.locator('[data-eq-swap-rec]:checked').count(), 0, 'nothing is picked for you');
  assert.ok(await page.locator('#eq-swap-go').isDisabled());
  await page.check('[data-eq-swap-rec="rec_one"]');
  await page.click('#eq-swap-go');
  await page.locator('#modal-root').waitFor({ state: 'hidden' });

  assert.deepEqual(await read(), { one: ['new_red:3'], two: ['old_red:1'], jobOne: ['new_red'], jobTwo: ['old_red'] });
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.recipes.find(r => r.id === 'rec_one').sections[0].steps[0].components.length === 2);
  assert.deepEqual(await read(), before);
  assert.deepEqual(errors, []);
});

test('Manage folders from a new task keeps the form and picks the new folder; from a task it comes back', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.click('#btn-new-job');
  await page.fill('#nj-title', 'Half filled');
  await page.fill('#nj-model-count', '7');
  await page.fill('#nj-notes', 'keep me');
  await page.uncheck('[name="inQueue"]');
  await page.click('#nj-manage-folders');
  await page.fill('#fm-name', 'Brand New Folder');
  await page.click('#fm-add-form [type="submit"]');
  await page.click('#fm-back');
  assert.equal(await page.inputValue('#nj-title'), 'Half filled');
  assert.equal(await page.inputValue('#nj-model-count'), '7');
  assert.equal(await page.inputValue('#nj-notes'), 'keep me');
  assert.equal(await page.isChecked('[name="inQueue"]'), false);
  assert.equal(await page.locator('#nj-folder option:checked').innerText(), 'Brand New Folder');

  // Closing Folders with the X goes back too, and closing the task then really closes.
  await page.click('#nj-manage-folders');
  await page.click('#modal-close');
  assert.equal(await page.inputValue('#nj-title'), 'Half filled');
  await page.click('#new-job-form [type="submit"]');
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.click('#jm-manage-folders');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#jm-folder');
  await page.click('#modal-close');
  await page.locator('#modal-root').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  await page.close();
});
