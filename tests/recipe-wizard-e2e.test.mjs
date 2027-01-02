// Playwright E2E: Recipes > Wizard. Parts and base colors in, a saved recipe out.
// Run: cd tests && node --test recipe-wizard-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-wizard-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openWizard(viewport = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('[data-nav-tab="recipes"]:visible').first().click();
  await page.locator('[data-rec-subtab="wizard"]').click();
  return { context, page, errors };
}

const state = page => page.evaluate(() => {
  const { store } = window.__modules['src/state/store.js'];
  return { recipes: store.state.recipes, paints: store.state.paints };
});

async function pickBase(page, name) {
  await page.locator('.wz-chooser [data-wz-search]').fill(name);
  await page.locator('.wz-paint', { hasText: name }).first().click();
}

test('parts and base colors make a saved recipe', async () => {
  const { context, page, errors } = await openWizard();
  const before = await state(page);
  assert.equal(await page.locator('[data-wz-go="colors"]').isDisabled(), true);

  await page.locator('[data-wz-part="Armor"]').click();
  await page.locator('[data-wz-part="Gold"]').click();
  await page.locator('[data-wz-own-part]').fill('Banner pole');
  await page.locator('[data-wz-own-part]').press('Enter');
  await page.locator('[data-wz-go="colors"]').click();

  await pickBase(page, 'Macragge Blue');
  // A part named Gold opens on the gold paints.
  assert.equal(await page.locator('[data-wz-family="gold"]').getAttribute('aria-pressed'), 'true');
  await pickBase(page, 'Retributor Armour');
  assert.equal(await page.locator('[data-wz-go="review"]').isDisabled(), true);
  await pickBase(page, 'Abaddon Black');

  // Black gets two highlights; a step can be left out.
  const black = page.locator('.wz-card').nth(2);
  assert.equal(await black.locator('.wz-swatch').count(), 3);
  await black.locator('[data-wz-open="highlight1"]').click();
  await black.locator('[data-wz-skip]').click();
  assert.match(await black.locator('.wz-swatch').nth(2).textContent(), /Left out/);

  await page.locator('[data-wz-go="review"]').click();
  await page.locator('[data-wz-name]').fill('Ultramarine captain');
  // Only the armor gets the extra step.
  await page.locator('.wz-card').nth(0).locator('[data-wz-detail="detailed"]').click();
  await page.locator('[data-wz-save=""]').click();
  await page.locator('#studio-rec-name').waitFor();

  const after = await state(page);
  assert.equal(after.recipes.length, before.recipes.length + 1);
  const rec = after.recipes[0];
  assert.equal(rec.name, 'Ultramarine captain');
  assert.deepEqual(rec.sections.map(s => s.partName), ['Armor', 'Gold', 'Banner pole']);
  assert.deepEqual(rec.sections[0].steps.map(s => s.technique), ['Basecoat', 'Recess Shade', 'Layer', 'Edge Highlight']);
  assert.deepEqual(rec.sections[1].steps.map(s => s.technique), ['Basecoat', 'Recess Shade', 'Edge Highlight']);
  assert.deepEqual(rec.sections[2].steps.map(s => s.technique), ['Basecoat', 'Layer']);
  const ids = new Set(after.paints.map(p => p.id));
  assert.ok(rec.sections.every(s => s.steps.every(st => ids.has(st.paintId))));
  assert.deepEqual(errors, []);
  await context.close();
});

test('the draft survives leaving the tab, and Start over clears it', async () => {
  const { context, page, errors } = await openWizard({ width: 1280, height: 900 });
  await page.locator('[data-wz-part="Cloak"]').click();
  await page.locator('[data-nav-tab="catalog"]:visible').first().click();
  await page.locator('[data-nav-tab="recipes"]:visible').first().click();
  assert.equal(await page.locator('[data-wz-part="Cloak"]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-wz-reset]').click();
  assert.equal(await page.locator('[data-wz-part="Cloak"]').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Save and apply asks which task', async () => {
  const { context, page, errors } = await openWizard();
  await page.locator('[data-wz-part="Cloak"]').click();
  await page.locator('[data-wz-go="colors"]').click();
  await page.locator('[data-wz-family="red"]').click();
  await page.locator('.wz-paint').first().click();
  await page.locator('[data-wz-go="review"]').click();
  await page.locator('[data-wz-save="apply"]').click();
  await page.locator('#modal-title').waitFor();
  assert.equal(await page.locator('#modal-title').textContent(), 'Apply to a task');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Flesh lists paints named flesh, from any brand', async () => {
  const { context, page, errors } = await openWizard();
  await page.locator('[data-wz-part="Skin"]').click();
  await page.locator('[data-wz-go="colors"]').click();
  assert.equal(await page.locator('[data-wz-family="flesh"]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-wz-more]').click();
  const rows = await page.locator('.wz-paint-text').evaluateAll(els => els.map(el => [el.children[0].textContent, el.children[1].textContent]));
  assert.ok(rows.every(([name]) => /flesh/i.test(name)), JSON.stringify(rows.filter(([n]) => !/flesh/i.test(n))));
  assert.ok(new Set(rows.map(([, brand]) => brand)).size >= 5);
  assert.ok(!rows.some(([, brand]) => brand.endsWith(', wash')));
  await page.locator('.wz-paint', { hasText: 'Guilliman Flesh' }).click();
  await page.locator('[data-wz-go="review"]').click();
  assert.match(await page.locator('.wz-steps li').first().textContent(), /Contrast \/ Speedpaint\s*Guilliman Flesh/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a mixed step shows one blended swatch in the recipe editor', async () => {
  const { context, page, errors } = await openWizard();
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const rec = store.state.recipes[0];
    const [a, b] = store.state.paints;
    rec.sections[0].steps[0].components = [{ paintId: a.id, parts: 2 }, { paintId: b.id, parts: 1 }];
    await store.persist();
  });
  await page.locator('[data-rec-subtab="recipes"]').click();
  const id = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.recipes[0].id);
  await page.locator(`[data-select-recipe="${id}"]`).click();
  await page.locator('[data-studio-open-part]').first().click();
  const swatch = page.locator('.rec-step-sw').first();
  assert.equal(await swatch.locator('*').count(), 0);
  const [shown, blended] = await swatch.evaluate(el => {
    const { store } = window.__modules['src/state/store.js'];
    const step = store.state.recipes[0].sections[0].steps[0];
    const probe = document.createElement('i');
    probe.style.background = store.resolveStepInfo(step).swatchHex;
    return [el.style.background, probe.style.background];
  });
  assert.equal(shown, blended);
  assert.deepEqual(errors, []);
  await context.close();
});

test('typing a color in the search suggests paints of that color', async () => {
  const { context, page, errors } = await openWizard();
  await page.locator('[data-wz-part="Cloak"]').click();
  await page.locator('[data-wz-go="colors"]').click();
  const search = page.locator('.wz-chooser [data-wz-search]');
  await search.fill('greyish blue');
  assert.equal(await page.locator('.wz-group').first().textContent(), 'Colors like greyish blue');
  const first = await page.locator('.wz-paint-text > span:first-child').first().textContent();
  await page.locator('.wz-paint').first().click();
  assert.equal(await page.locator('.wz-swatch.is-base span').first().textContent(), first);

  // The same search works when swapping a highlight, and a brand word narrows it.
  await page.locator('[data-wz-open="highlight1"]').click();
  await page.locator('.wz-chooser [data-wz-search]').fill('vallejo light grey');
  const brands = await page.locator('.wz-paint-text .sub').allTextContents();
  assert.ok(brands.length > 0 && brands.every(b => b.startsWith('Vallejo')), brands.join());

  await page.locator('.wz-chooser [data-wz-search]').fill('qqqq');
  assert.match(await page.locator('.wz-none').textContent(), /No paint by that name or color/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the brand menu starts on Any brand and picking one shows only that brand', async () => {
  const { context, page, errors } = await openWizard();
  await page.locator('[data-wz-part="Cloak"]').click();
  await page.locator('[data-wz-go="colors"]').click();
  const menu = page.locator('.wz-chooser [data-wz-brand]');
  assert.equal(await menu.locator('option:checked').textContent(), 'Any brand');
  const brands = () => page.locator('.wz-paint-text .sub').allTextContents();
  await page.locator('.wz-chooser [data-wz-search]').fill('reddish purple');
  assert.ok(new Set(await brands()).size > 1);

  // The menu itself is left in place: replacing it makes iOS open it again.
  await menu.evaluate(el => { el.dataset.same = '1'; });
  await menu.selectOption('Army Painter');
  assert.equal(await menu.getAttribute('data-same'), '1');
  assert.ok((await brands()).every(b => b.startsWith('Army Painter')), (await brands()).join());
  assert.equal(await page.locator('.wz-group').first().textContent(), 'Army Painter colors like reddish purple');
  await page.locator('.wz-chooser [data-wz-search]').fill('vallejo dark red');
  assert.match(await page.locator('.wz-none').textContent(), /No Army Painter paint .*Try Any brand/);

  // Color taps and the step swaps keep to the brand too.
  await page.locator('[data-wz-family="red"]').click();
  assert.ok((await brands()).every(b => b.startsWith('Army Painter')), (await brands()).join());
  await page.locator('.wz-paint').first().click();
  await page.locator('[data-wz-open="highlight1"]').click();
  assert.equal(await menu.locator('option:checked').textContent(), 'Army Painter');
  assert.ok((await brands()).every(b => b.startsWith('Army Painter')), (await brands()).join());
  await menu.selectOption('');
  assert.ok((await brands()).length > 0);
  assert.deepEqual(errors, []);
  await context.close();
});
