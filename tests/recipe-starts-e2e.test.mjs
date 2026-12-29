// Playwright E2E: the Preset schemes and Recipe from photo buttons on the Recipes tab.
// Run: cd tests && node --test recipe-starts-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-recipe-starts-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('the Recipes tab has buttons for preset schemes and a recipe from a photo', async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(APP_URL);
    await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
    await page.locator('[data-nav-tab="recipes"]:visible').first().click();

    await page.locator('#btn-rec-photo').click();
    await page.locator('#modal-title').waitFor();
    assert.match(await page.locator('#modal-title').textContent(), /photo/i);
    await page.keyboard.press('Escape');

    // Loading a preset opens the new recipe
    const count = () => page.evaluate(() => window.__modules['src/state/store.js'].store.state.recipes.length);
    const start = await count();
    await page.locator('#btn-rec-presets').click();
    assert.equal(await page.locator('#modal-title').textContent(), 'Preset schemes');
    // Categories start closed, in alphabetical order, as do the schemes inside each
    const groups = await page.locator('.rec-preset-group-name').allTextContents();
    assert.deepEqual(groups, ['Bolt Action', 'Gundam', 'Star Wars: Legion', 'Techniques', 'Trench Crusade', 'Warhammer 40,000', 'Warhammer Age of Sigmar']);
    assert.equal(await page.locator('[data-load-preset]:visible').count(), 0);
    for (const group of await page.locator('.rec-preset-group').all()) {
      const names = await group.locator('.rec-preset-name').allTextContents();
      assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)));
    }
    await page.locator('.rec-preset-group > summary').first().click();
    const name = await page.locator('.rec-preset-name').first().textContent();
    await page.locator('[data-load-preset]').first().click();
    await page.locator('#studio-rec-name').waitFor();
    assert.equal(await page.locator('#studio-rec-name').inputValue(), name);
    assert.equal(await count(), start + 1);
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('the header has no Goals button; Goals is on the Tasks screen', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.equal(await page.locator('.app-header').getByRole('button', { name: 'Goals' }).count(), 0);
  await page.locator('[data-home-sub="goals"]').click();
  await page.locator('.goals-wrap').waitFor();
  await context.close();
});

test('every preset paint resolves to the brand the preset names', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  // Loading a preset matches by key, then by name alone, which can pick another brand
  await page.locator('[data-nav-tab="recipes"]:visible').first().click();
  await page.locator('#btn-rec-presets').click();
  await page.locator('[data-preset-group="Gundam"] > summary').click();
  await page.locator('[data-load-preset="pre_gundam_rx78"]').click();
  await page.locator('#studio-rec-name').waitFor();
  const brands = await page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    const rec = store.state.recipes.find(r => r.name === 'RX-78-2 Gundam (Classic Colors)' && !r.id.startsWith('rec_demo_'));
    return [...new Set(rec.sections.flatMap(s => s.steps.map(st => store.getPaint(st.paintId).brand)))];
  });
  assert.deepEqual(brands, ['Tamiya']);
  await context.close();
});
