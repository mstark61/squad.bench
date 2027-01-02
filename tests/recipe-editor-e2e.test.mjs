// Playwright E2E: the Recipes tab is a grouped list; a recipe opens as its own screen
// with tappable step rows that edit inline. Thinning now lives in the step note.
// Run: cd tests && node --test recipe-editor-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-recipe-editor-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

for (const [label, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  test(`recipe list opens a recipe screen; steps edit inline (${label})`, async () => {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(APP_URL);
    await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
    const recipe = id => page.evaluate(rid => JSON.parse(JSON.stringify(
      window.__modules['src/state/store.js'].store.state.recipes.find(r => r.id === rid))), id);

    await page.locator('[data-nav-tab="recipes"]:visible').first().click();

    // List: grouped by folder, cards show parts and how many jobs use the recipe
    const card = page.locator('[data-select-recipe]').first();
    await card.waitFor();
    assert.ok(await page.locator('[data-rec-group]').count() >= 1);
    assert.match(await card.innerText(), /\d+ parts?/);
    const id = await card.getAttribute('data-select-recipe');
    const usedBy = await page.evaluate(rid => window.__modules['src/state/store.js'].store.state.jobs
      .filter(j => (j.appliedRecipeIds || []).includes(rid)).length, id);
    if (usedBy) assert.match(await card.innerText(), new RegExp(`used by ${usedBy} tasks?`));

    // Folding a group hides its cards
    const groupBtn = page.locator('[data-rec-group]').first();
    await groupBtn.click();
    assert.equal(await page.locator(`[data-select-recipe="${id}"]`).count(), 0);
    await page.locator('[data-rec-group]').first().click();

    // Open the recipe: on phones its screen replaces the list; on wide screens
    // the list stays beside it with the open recipe marked
    await page.locator(`[data-select-recipe="${id}"]`).click();
    await page.locator('#studio-back').waitFor();
    if (label === 'desktop') {
      assert.equal(await page.locator(`.rec-side [data-select-recipe="${id}"][aria-current="true"]`).count(), 1);
      // Searching the side list keeps focus and leaves the open recipe alone
      await page.locator('#rec-search-in').pressSequentially('zzzz');
      assert.equal(await page.locator('[data-select-recipe]').count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'rec-search-in');
      assert.equal(await page.locator('#studio-rec-name').inputValue(), (await recipe(id)).name);
      await page.locator('#rec-search-in').fill('');
      await page.locator(`.rec-side [data-select-recipe="${id}"]`).waitFor();
    } else {
      assert.equal(await page.locator('[data-select-recipe]').count(), 0);
    }
    assert.equal(await page.locator('#studio-rec-name').inputValue(), (await recipe(id)).name);
    assert.ok(await page.locator('[data-apply-recipe-modal]').isVisible());
    // No thinning or dry-time inputs anywhere
    assert.equal(await page.locator('[data-studio-medium], [data-studio-dry]').count(), 0);

    // Details holds folder / tags / notes
    assert.equal(await page.locator('#studio-rec-folder').count(), 0);
    await page.locator('#studio-details-toggle').click();
    await page.locator('#studio-rec-folder').waitFor();

    // Phones open a part from the list first
    const openPart = async () => {
      if (label === 'phone') await page.locator('[data-studio-open-part]').first().click();
    };
    await openPart();

    // A step row opens its editor inline; the note shows thinning folded in
    const firstRow = page.locator('[data-studio-step-toggle]').first();
    const before = (await recipe(id)).sections[0].steps[0];
    await firstRow.click();
    const note = page.locator('[data-studio-note="0:0"]');
    await note.waitFor();
    const expected = [before.note, before.medium].map(s => String(s || '').trim()).filter(Boolean).join(', ');
    assert.equal(await note.inputValue(), expected);
    assert.ok(await page.locator('[data-studio-tech="0:0"]').isVisible());

    // Editing the note saves it and clears the old thinning field
    await note.fill('Thin coats, Water 2:1');
    await note.blur();
    await page.waitForFunction(rid => {
      const st = window.__modules['src/state/store.js'].store.state.recipes.find(r => r.id === rid).sections[0].steps[0];
      return st.note === 'Thin coats, Water 2:1' && !st.medium;
    }, id);

    // Tapping the row again closes it
    await page.locator('[data-studio-step-toggle]').first().click();
    assert.equal(await page.locator('[data-studio-note="0:0"]').count(), 0);

    // Stock label only shows for out-of-stock paints
    const stockTags = await page.locator('.rec-comp .rec-out-tag').allInnerTexts();
    assert.ok(stockTags.every(t => t === 'Out of stock'));
    assert.equal(await page.getByText('In stock', { exact: true }).count(), 0);

    // Back closes the recipe and returns to the list
    if (label === 'phone') await page.locator('[data-studio-close-sheet]').click();
    await page.locator('#studio-back').click();
    await page.locator('#studio-back').waitFor({ state: 'detached' });
    await page.locator(`[data-select-recipe="${id}"]`).waitFor();

    assert.deepEqual(errors, []);
    await context.close();
  });
}

for (const [label, viewport] of [['desktop', { width: 1280, height: 900 }]]) {
  test(`recipe parts reorder from the part menu (${label})`, async () => {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(APP_URL);
    await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
    const partNames = rid => page.evaluate(id => window.__modules['src/state/store.js'].store.state.recipes
      .find(r => r.id === id).sections.map(s => s.partName), rid);

    await page.locator('[data-nav-tab="recipes"]:visible').first().click();
    const id = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.recipes
      .find(r => (r.sections || []).length >= 3).id);
    await page.locator(`[data-select-recipe="${id}"]`).click();
    await page.locator('#studio-back').waitFor();
    const start = await partNames(id);

    const openMenu = async idx => {
      await page.locator(`[data-studio-sec-idx="${idx}"] [data-menu-toggle]`).click();
    };

    // First part has no "up"; last part has no "down"
    await openMenu(0);
    assert.equal(await page.locator('[data-studio-move-sec="0:-1"]').count(), 0);
    await page.locator('[data-studio-move-sec="0:1"]').click();
    await page.waitForFunction(([rid, want]) => window.__modules['src/state/store.js'].store.state.recipes
      .find(r => r.id === rid).sections[0].partName === want, [id, start[1]]);
    assert.deepEqual((await partNames(id)).slice(0, 2), [start[1], start[0]]);
    await page.waitForFunction(want => document.querySelector('[data-studio-sec-name="0"]')?.value === want, start[1]);

    // Move the last part to the top
    const last = start.length - 1;
    await openMenu(last);
    assert.equal(await page.locator(`[data-studio-move-sec="${last}:1"]`).count(), 0);
    await page.locator(`[data-studio-move-sec-to="${last}:0"]`).click();
    await page.waitForFunction(([rid, want]) => window.__modules['src/state/store.js'].store.state.recipes
      .find(r => r.id === rid).sections[0].partName === want, [id, start[last]]);
    await page.waitForFunction(want => document.querySelector('[data-studio-sec-name="0"]')?.value === want, start[last]);

    // Dragging the grip
    const grips = page.locator('[data-studio-sec-grip]:visible');
    {
      assert.equal(await grips.count(), start.length);
      const before = await partNames(id);
      // Collapse so every part fits on screen, then drop on the lower half of the third part
      await page.locator('#studio-toggle-all-secs').click();
      await page.locator('.rec-steps').first().waitFor({ state: 'detached' });
      const target = page.locator('[data-studio-sec-idx="2"]');
      const box = await target.boundingBox();
      await page.locator('[data-studio-sec-grip="0"]').dragTo(target, { targetPosition: { x: 40, y: box.height - 8 } });
      await page.waitForFunction(([rid, want]) => window.__modules['src/state/store.js'].store.state.recipes
        .find(r => r.id === rid).sections[2]?.partName === want, [id, before[0]]);
      const after = await partNames(id);
      assert.deepEqual(after.slice(0, 3), [before[1], before[2], before[0]]);
    }

    assert.deepEqual(errors, []);
    await context.close();
  });
}

test('phone: drag parts and steps by their grips; a part edits in a sheet', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const sections = rid => page.evaluate(id => JSON.parse(JSON.stringify(window.__modules['src/state/store.js'].store.state.recipes
    .find(r => r.id === id).sections)), rid);
  const touch = await context.newCDPSession(page);
  const send = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  // Drag a grip to just past the middle of another row, by finger.
  const drag = async (grip, target) => {
    await grip.evaluate(el => el.scrollIntoView({ block: 'center' }));
    const from = await grip.boundingBox();
    const to = await target.boundingBox();
    const x = from.x + from.width / 2, y = from.y + from.height / 2;
    const end = to.y + to.height / 2 + (to.y > from.y ? 8 : -8);
    await send('touchStart', x, y);
    for (let i = 1; i <= 10; i++) await send('touchMove', x, y + (end - y) * i / 10);
    await send('touchEnd');
  };

  await page.locator('[data-nav-tab="recipes"]:visible').first().click();
  const id = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.recipes
    .find(r => r.sections.length >= 3 && r.sections[0].steps.length >= 2).id);
  await page.locator(`[data-select-recipe="${id}"]`).click();
  await page.locator('.rec-plist').waitFor();
  const start = await sections(id);
  assert.equal(await page.locator('.rec-prow').count(), start.length);
  assert.equal(await page.locator('[data-studio-move-sec], #studio-toggle-all-secs, .rec-step-row').count(), 0);

  await drag(page.locator('[data-studio-part-grip]').first(), page.locator('.rec-prow').nth(1));
  await page.waitForFunction(([rid, want]) => window.__modules['src/state/store.js'].store.state.recipes
    .find(r => r.id === rid).sections[1].id === want, [id, start[0].id]);
  assert.equal(await page.locator('.rec-prow.dragging, .rec-prow[style*="transform"]').count(), 0);

  // The arrow keys move a part too, and focus follows it
  await page.locator('[data-studio-part-grip]').nth(1).press('ArrowUp');
  await page.waitForFunction(([rid, want]) => window.__modules['src/state/store.js'].store.state.recipes
    .find(r => r.id === rid).sections[0].id === want, [id, start[0].id]);
  assert.equal(await page.evaluate(() => document.activeElement.closest('[data-sec-id]')?.dataset.secId), start[0].id);

  // Open a part, reorder its steps, and check there are no Up/Down buttons
  await page.locator(`[data-studio-open-part="${start[0].id}"]`).click();
  await page.locator('.rec-sheet').waitFor();
  await drag(page.locator('[data-studio-step-grip]').first(), page.locator('.rec-sheet .rec-step').nth(1));
  await page.waitForFunction(([rid, want]) => window.__modules['src/state/store.js'].store.state.recipes
    .find(r => r.id === rid).sections[0].steps[1].id === want, [id, start[0].steps[0].id]);
  await page.locator('[data-studio-step-toggle]').first().click();
  assert.equal(await page.locator('[data-studio-move]').count(), 0);

  // Expand all opens every step in the part; Collapse all closes them
  const all = page.locator('[data-studio-toggle-steps]');
  await page.locator('[data-studio-step-toggle]').first().click();
  assert.equal(await all.textContent(), 'Expand all');
  await all.click();
  assert.equal(await page.locator('.rec-sheet .rec-step.open').count(), start[0].steps.length);
  assert.equal(await all.textContent(), 'Collapse all');
  await all.click();
  assert.equal(await page.locator('.rec-sheet .rec-step.open').count(), 0);

  // Renaming, then closing, shows the new name in the list
  await page.locator('.rec-sheet [data-studio-sec-name]').fill('Shoulder trim');
  await page.locator('[data-studio-close-sheet]').click();
  await page.locator('.rec-sheet').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.rec-prow-name').first().textContent(), 'Shoulder trim');

  // A new part opens its sheet; removing it returns to the list
  await page.locator('#studio-add-sec').click();
  await page.locator('.rec-sheet').waitFor();
  await page.locator('.rec-del-part').click();
  await page.locator('.rec-sheet').waitFor({ state: 'detached' });
  assert.equal((await sections(id)).length, start.length);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Technique dropdowns in a recipe card include Primer and save it on a step', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  await page.locator('[data-nav-tab="recipes"]:visible').first().click();
  const card = page.locator('[data-select-recipe]').first();
  await card.waitFor();
  const id = await card.getAttribute('data-select-recipe');
  await card.click();
  await page.locator('#studio-back').waitFor();

  // Quick-add technique dropdown includes Primer
  assert.equal(await page.locator('[data-qa-tech="0"] option[value="Primer"]').count(), 1);

  // Expand the first step and change its Technique to Primer
  await page.locator('[data-studio-step-toggle]').first().click();
  const techSel = page.locator('[data-studio-tech="0:0"]');
  await techSel.waitFor();
  assert.equal(await techSel.locator('option[value="Primer"]').count(), 1);
  await techSel.selectOption('Primer');

  await page.waitForFunction(rid =>
    window.__modules['src/state/store.js'].store.state.recipes.find(r => r.id === rid).sections[0].steps[0].technique === 'Primer'
    && document.querySelector('.rec-step-row .rec-step-tech')?.textContent === 'Primer',
    id
  );
  assert.equal(await page.locator('.rec-step-row .rec-step-tech').first().textContent(), 'Primer');
  assert.deepEqual(errors, []);
  await context.close();
});



test('phone: Undo sits beside Close on the task and part slide-up cards', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const gap = async (undo, close) => {
    const [u, c] = [await page.locator(undo).boundingBox(), await page.locator(close).boundingBox()];
    return c.x - (u.x + u.width);
  };
  await page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    window.__modules['src/views/catalogView.js'].openJobModal(store.state.jobs[0].id);
  });
  assert.ok(await gap('#modal-undo', '#modal-close') <= 8);
  await page.locator('#modal-close').click();

  await page.locator('[data-nav-tab="recipes"]:visible').first().click();
  await page.locator('[data-select-recipe]').first().click();
  await page.locator('[data-studio-open-part]').first().click();
  assert.ok(await gap('.rec-sheet [data-undo]', '[data-studio-close-sheet]') <= 8);
  await context.close();
});
