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
  await page.click('#nj-manage-folders');
  await page.fill('#fm-name', 'Brand New Folder');
  await page.click('#fm-add-form [type="submit"]');
  await page.click('#fm-back');
  assert.equal(await page.inputValue('#nj-title'), 'Half filled');
  assert.equal(await page.inputValue('#nj-model-count'), '7');
  assert.equal(await page.inputValue('#nj-notes'), 'keep me');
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

test('any Out paint can be removed from the list, and an unused one offers no dead-end swap', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  // One Out paint is in a recipe; the other was left behind by one.
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const paint = (id, stock) => ({ id, brand: 'Test', name: id, paintType: 'Base', hex: '#a01016', stock });
    store.state.paints.push(paint('used', 'out'), paint('left_over', 'out'), paint('twin', 'in_stock'));
    store.state.recipes.push({ id: 'rec', name: 'rec', folderId: '', tags: [], notes: '', sections: [
      { id: 'sec', partName: 'Armor', steps: [{ id: 'st', technique: 'Base', paintId: 'used', components: [{ paintId: 'used', parts: 1 }] }] }
    ] });
    await store.persist();
    store.notify();
  });
  const has = id => page.evaluate(i => Boolean(window.__modules['src/state/store.js'].store.getPaint(i)), id);

  await page.locator('[data-nav-tab="paints"]:visible').first().click();
  await page.click('[data-paint-subtab="shopping"]');

  await page.click('#view-paints [data-equiv-paint="left_over"]');
  assert.match(await page.locator('#modal-body .eq-source').innerText(), /No recipe uses this paint/);
  assert.equal(await page.locator('[data-eq-use]').count(), 0);
  await page.keyboard.press('Escape');
  await page.locator('#modal-root').waitFor({ state: 'hidden' });

  await page.click('#view-paints [data-remove-out="left_over"]');
  await page.waitForFunction(() => !window.__modules['src/state/store.js'].store.getPaint('left_over'));
  assert.equal(await has('used'), true);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction(() => Boolean(window.__modules['src/state/store.js'].store.getPaint('left_over')));

  // A paint a recipe uses leaves the list but stays in the rack and the recipe.
  const used = () => page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    const p = store.getPaint('used');
    return { stock: p.stock, offList: Boolean(p.offList), inRecipe: store.state.recipes.find(r => r.id === 'rec').sections[0].steps[0].paintId };
  });
  await page.click('#view-paints [data-remove-out="used"]');
  await page.locator('#view-paints [data-remove-out="used"]').waitFor({ state: 'detached' });
  assert.deepEqual(await used(), { stock: 'out', offList: true, inRecipe: 'used' });
  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.equal((await used()).offList, true, 'it stays off after reopening');
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    store.getPaint('used').stock = 'in_stock';
    await store.persist();
    store.getPaint('used').stock = 'out';
    await store.persist();
  });
  assert.equal((await used()).offList, false, 'running out again lists it again');
  assert.deepEqual(errors, []);
  await page.close();
});

test('paints a recipe added leave the list once nothing uses them', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  const result = await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const RT = window.__modules['src/state/recipeTools.js'];
    const add = async name => {
      const { recipe } = RT.buildRecipeFromSpec({ name, sections: [{ partName: 'Armor', steps: [{ paints: [{ brand: 'Test', name, hex: '#a01016' }] }] }] });
      store.state.recipes.push(recipe);
      await store.persist();
      return { recipe, id: recipe.sections[0].steps[0].paintId };
    };
    const gone = await add('gone');
    const marked = await add('marked');
    const onTask = await add('on_task');
    store.state.jobs.push({ id: 'j', title: 'j', modelCount: 1, status: 'built', appliedRecipeIds: [], paintIds: [onTask.id], completedSteps: [], batchMatrix: {}, stepSamples: [] });
    store.getPaint(marked.id).stock = 'low';
    await store.persist();
    store.getPaint(marked.id).stock = 'out';
    store.state.paints.push({ id: 'mine', brand: 'Test', name: 'mine', paintType: 'Base', hex: '#000000', stock: 'out' });
    store.state.recipes = store.state.recipes.filter(r => ![gone, marked, onTask].some(x => x.recipe === r));
    await store.persist();
    return { gone: !!store.getPaint(gone.id), marked: !!store.getPaint(marked.id), onTask: !!store.getPaint(onTask.id), mine: !!store.getPaint('mine') };
  });
  assert.deepEqual(result, { gone: false, marked: true, onTask: true, mine: true });
  assert.deepEqual(errors, []);
  await page.close();
});

test('deleting or converting a recipe in place clears what it added, and Undo restores it', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  for (const how of ['delete', 'convert']) {
    const ids = await page.evaluate(async how => {
      const { store } = window.__modules['src/state/store.js'];
      const RT = window.__modules['src/state/recipeTools.js'];
      const { recipe } = RT.buildRecipeFromSpec({ name: how, sections: [{ partName: 'Armor', steps: [{ paints: [{ brand: 'Test', name: `${how} red`, hex: '#a01016', paintType: 'Base' }] }] }] });
      store.state.recipes.push(recipe);
      const paint = recipe.sections[0].steps[0].paintId;
      store.state.jobs.push({ id: how, title: how, modelCount: 1, status: 'built', appliedRecipeIds: [recipe.id], paintIds: [paint], completedSteps: [], batchMatrix: {}, stepSamples: [] });
      await store.persist();
      store.notify();
      return { recipe: recipe.id, paint };
    }, how);
    const state = () => page.evaluate(({ ids, how }) => {
      const { store } = window.__modules['src/state/store.js'];
      return { paint: !!store.getPaint(ids.paint), onTask: store.state.jobs.find(j => j.id === how).paintIds.includes(ids.paint) };
    }, { ids, how });
    if (how === 'delete') {
      await page.locator('[data-nav-tab="recipes"]:visible').first().click();
      await page.evaluate(id => {
        const b = document.createElement('button');
        b.dataset.deleteRecipe = id;
        document.querySelector('#view-recipes').append(b);
        b.click();
      }, ids.recipe);
      await page.getByRole('button', { name: 'Delete recipe', exact: true }).click();
    } else {
      await page.evaluate(id => {
        const { store } = window.__modules['src/state/store.js'];
        window.__modules['src/state/recipeTools.js'].openConvertModal({ recipe: store.state.recipes.find(r => r.id === id) });
      }, ids.recipe);
      await page.locator('input[name="cv-mode"][value="replace"]').check({ force: true });
      await page.click('#cv-save');
    }
    await page.waitForFunction(id => !window.__modules['src/state/store.js'].store.getPaint(id), ids.paint);
    assert.deepEqual(await state(), { paint: false, onTask: false }, how);
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.waitForFunction(id => !!window.__modules['src/state/store.js'].store.getPaint(id), ids.paint);
    assert.deepEqual(await state(), { paint: true, onTask: true }, how);
  }
  assert.deepEqual(errors, []);
  await page.close();
});
