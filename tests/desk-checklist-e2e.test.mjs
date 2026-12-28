// Playwright E2E: the step checklist on the painting screen. Reorder, tick any
// step, write steps for a task with no recipe, and keep an order as a recipe.
// Run: cd tests && node --test desk-checklist-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-checklist-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function open(jobId, options = { ...devices['iPhone 13'], deviceScaleFactor: 1 }) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.evaluate(id => window.__modules['src/views/deskMode.js'].openDeskMode(id), jobId);
  await page.locator('.desk-overlay').waitFor();
  return { context, page, errors };
}
const read = (page, jobId) => page.evaluate(id => {
  const s = window.__modules['src/state/store.js'].store;
  const job = s.state.jobs.find(j => j.id === id);
  return {
    order: s.getFlattenedJobSteps(job).map(x => x.stepKey),
    done: job.completedSteps,
    notes: job.notes,
    recipes: s.state.recipes.filter(r => job.appliedRecipeIds.includes(r.id)),
    all: s.state.recipes
  };
}, jobId);
const names = page => page.locator('#desk-list .task-name').allTextContents();

test('steps drag into a new order for this task only, and the order survives a reload', async () => {
  const { context, page, errors } = await open('job_2');
  const before = await read(page, 'job_2');
  const recipeBefore = JSON.stringify(before.recipes[0].sections);

  await page.locator('[data-desk-drag="2"]').scrollIntoViewIfNeeded();
  const from = await page.locator('[data-desk-drag="2"]').boundingBox();
  const to = await page.locator('[data-desk-pick="0"]').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, to.y + 5, { steps: 8 });
  await page.mouse.up();
  await page.locator('#desk-save-order').waitFor();

  const moved = await read(page, 'job_2');
  assert.deepEqual(moved.order.slice(0, 3), [before.order[2], before.order[0], before.order[1]]);
  assert.equal(JSON.stringify(moved.recipes[0].sections), recipeBefore, 'the recipe is unchanged');

  // Arrow keys do the same without dragging.
  await page.locator('[data-desk-drag="0"]').focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.activeElement?.dataset.deskDrag === '1');
  assert.deepEqual((await read(page, 'job_2')).order.slice(0, 2), [before.order[0], before.order[2]]);

  const listed = await names(page);
  await page.locator('#desk-save-order').click();
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.recipes.some(r => r.name.endsWith('(my order)')));
  const saved = (await read(page, 'job_2')).all.at(-1);
  assert.equal(saved.sections.flatMap(s => s.steps).length, before.order.length);

  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.evaluate(() => window.__modules['src/views/deskMode.js'].openDeskMode('job_2'));
  await page.locator('#desk-list').waitFor();
  assert.deepEqual(await names(page), listed);
  assert.deepEqual(errors, []);
  await context.close();
});

test('ticking another step leaves you on the one you are painting', async () => {
  const { context, page, errors } = await open('job_2'); // one model, so no count question
  const current = () => page.locator('#desk-list [aria-current="step"]').getAttribute('data-desk-pick');
  const now = await current();
  await page.locator('[data-desk-tick="3"]').click();
  await page.waitForFunction(() => document.querySelector('[data-desk-tick="3"]')?.getAttribute('aria-checked') === 'true');
  assert.equal(await current(), now);
  await page.locator('[data-desk-tick="3"]').click();
  await page.waitForFunction(() => document.querySelector('[data-desk-tick="3"]')?.getAttribute('aria-checked') === 'false');
  assert.deepEqual((await read(page, 'job_2')).done, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a task with no recipe builds its own as you add steps', async () => {
  const { context, page, errors } = await open('job_3');
  for (const nth of [0, 1]) {
    await page.locator('#desk-add-step').click();
    await page.locator('[data-pp-pick]').nth(nth).click();
    await page.waitForFunction(n => document.querySelectorAll('#desk-list li').length === n, nth + 1);
  }
  await page.locator('#desk-own-part').fill('Carapace');
  await page.locator('#desk-own-part').press('Tab');
  await page.waitForFunction(() => document.querySelector('#desk-list li:last-child .task-sub').textContent.startsWith('Carapace'));
  await page.locator('#desk-notes').fill('Thinned 1:1');
  await page.locator('#desk-notes').blur();

  let now = await read(page, 'job_3');
  assert.equal(now.recipes.length, 1);
  assert.equal(now.recipes[0].name, 'Termagant Brood steps');
  assert.deepEqual(now.recipes[0].sections.map(s => [s.partName, s.steps.length]), [['Paint', 1], ['Carapace', 1]]);
  assert.equal(now.notes, 'Thinned 1:1');

  await page.locator('#desk-own-remove').click();
  await page.waitForFunction(() => document.querySelectorAll('#desk-list li').length === 1);
  now = await read(page, 'job_3');
  assert.deepEqual(now.recipes[0].sections.map(s => s.partName), ['Paint']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('part names and step order from a file are shown as text, never run', async () => {
  const { context, page, errors } = await open('job_2');
  await page.evaluate(async () => {
    const { migrateStateToV2 } = window.__modules['src/db/storage.js'];
    const s = window.__modules['src/state/store.js'].store;
    const bad = '"><img src=x onerror="window.__ran = true">';
    const raw = structuredClone(s.state);
    raw.recipes[0].sections[0].partName = bad;
    raw.jobs.find(j => j.id === 'job_2').stepOrder = [{ toString: 1 }, 5, bad, 'st_u2'];
    s.state = migrateStateToV2(raw);
    window.__modules['src/views/deskMode.js'].renderDeskOverlay();
  });
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__ran), undefined);
  assert.equal((await read(page, 'job_2')).order[0], 'st_u2');
  assert.deepEqual(errors, []);
  await context.close();
});
