// Playwright E2E: in a recipe step, the ⇄ button beside a paint lists similar
// paints from the rack (Out ones hidden) and swaps the chosen one in, for this
// step or for every step of the recipe that uses the same paint. Undo restores.
// Run: cd tests && node --test recipe-swap-e2e.test.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'squadbench-recipe-swap-'));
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
  test(`swap a recipe paint for a similar one from the rack (${label})`, async () => {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(APP_URL);
    await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

    // A recipe that uses the same paint in two steps, plus a near twin that is Out
    const ids = await page.evaluate(async () => {
      const { store } = window.__modules['src/state/store.js'];
      const paints = store.state.paints;
      const src = paints.find(p => p.stock !== 'out');
      const outTwin = { id: 'pnt_out_twin', brand: 'Test', name: 'Out Twin', paintType: src.paintType, hex: src.hex, stock: 'out' };
      paints.push(outTwin);
      const rec = {
        id: 'rec_swap_test', name: 'AAA Swap Test', folderId: store.state.folders[0]?.id || '', tags: [], notes: '',
        sections: [
          { id: 'sec_a', partName: 'Armor', steps: [
            { id: 'st_a1', technique: 'Basecoat', paintId: src.id, components: [{ paintId: src.id, parts: 1 }] },
            { id: 'st_a2', technique: 'Layer', paintId: src.id, components: [{ paintId: src.id, parts: 1 }] }
          ] },
          { id: 'sec_b', partName: 'Cloth', steps: [
            { id: 'st_b1', technique: 'Basecoat', paintId: src.id, components: [{ paintId: src.id, parts: 2 }] }
          ] }
        ]
      };
      store.state.recipes.unshift(rec);
      await store.persist();
      store.notify();
      return { src: src.id, recId: rec.id };
    });
    const comps = () => page.evaluate(() => window.__modules['src/state/store.js'].store.state.recipes
      .find(r => r.id === 'rec_swap_test').sections.flatMap(s => s.steps.map(st => st.components[0].paintId)));

    await page.locator('[data-nav-tab="recipes"]:visible').first().click();
    await page.locator(`[data-select-recipe="${ids.recId}"]`).click();
    await page.locator('#studio-back').waitFor();

    // Phones open the part from the list first
    if (label === 'phone') await page.locator('[data-studio-open-part="sec_a"]').click();

    // Open the first step; the ⇄ button sits beside its paint
    await page.locator('[data-studio-step-toggle="st_a1"]').click();
    const swap = page.locator('[data-studio-swap="0:0:0"]');
    await swap.waitFor();
    await swap.click();

    // Chooser: similar rack paints, never the source or an Out paint
    const opts = page.locator('[data-rec-swap-to]');
    await opts.first().waitFor();
    const optIds = await opts.evaluateAll(els => els.map(e => e.dataset.recSwapTo));
    assert.ok(optIds.length >= 1 && optIds.length <= 6);
    assert.ok(!optIds.includes(ids.src));
    assert.ok(!optIds.includes('pnt_out_twin'));
    assert.match(await page.locator('#rec-swap-all').locator('..').innerText(), /2 other steps/);

    // Swap just this step
    await opts.first().click();
    await page.waitForFunction(src => window.__modules['src/state/store.js'].store.state.recipes
      .find(r => r.id === 'rec_swap_test').sections[0].steps[0].components[0].paintId !== src, ids.src);
    assert.deepEqual(await comps(), [optIds[0], ids.src, ids.src]);

    // Undo puts it back
    await page.locator(label === 'phone' ? '.rec-sheet [data-undo]' : '#btn-undo').click();
    await page.waitForFunction(src => window.__modules['src/state/store.js'].store.state.recipes
      .find(r => r.id === 'rec_swap_test').sections[0].steps[0].components[0].paintId === src, ids.src);

    // Swap everywhere in the recipe
    await page.locator('[data-studio-swap="0:0:0"]').click();
    await page.locator('#rec-swap-all').check();
    await page.locator('[data-rec-swap-to]').first().click();
    await page.waitForFunction(src => window.__modules['src/state/store.js'].store.state.recipes
      .find(r => r.id === 'rec_swap_test').sections.every(s => s.steps.every(st => st.components[0].paintId !== src)), ids.src);
    const after = await comps();
    assert.equal(new Set(after).size, 1);
    assert.notEqual(after[0], ids.src);

    assert.deepEqual(errors, []);
    await context.close();
  });
}
