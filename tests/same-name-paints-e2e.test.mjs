// Two paints can share a brand and name (Vallejo Yellow Olive is in Model Color
// and Game Color). Owning, buying, syncing or sharing one must not affect the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML, loadEngine } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const file = join(mkdtempSync(join(tmpdir(), 'squadbench-names-')), 'index.html');
writeFileSync(file, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP = pathToFileURL(file).href + '?welcome=0';

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(url = APP) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return page;
}
const card = (page, sku) => page.locator('#master-grid > .card', { hasText: sku });

test('adding one to the rack leaves the other to buy', async () => {
  const page = await openApp();
  await page.locator('[data-nav-tab="paints"]:visible').first().click();
  await page.click('[data-paint-subtab="master"]');
  await page.fill('#master-search-in', 'yellow olive');
  await card(page, '70.892').locator('[data-add-master-rack]').click();
  await card(page, '70.892').getByText('In rack').waitFor();
  assert.equal(await card(page, '72.064').locator('[data-add-master-rack]').count(), 1, 'the other can still be added');
  await card(page, '72.064').locator('[data-add-master-shop]').click();
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.shoppingExtras.some(x => x.productNumber === '72.064'));
  assert.equal(await card(page, '70.892').getByText('In rack').count(), 1);
  await page.context().close();
});

test('a shared recipe brings the exact paint, and links stay the same for other paints', async () => {
  const page = await openApp();
  const { hash, rows } = await page.evaluate(async () => {
    const { MASTER_PAINTS } = window.__modules['src/data/masterPaints.js'];
    const share = window.__modules['src/utils/recipeShare.js'];
    const paints = ['LP-1', '21-07'].map((sku, i) => ({ ...MASTER_PAINTS.find(p => p.productNumber === sku), id: `s${i}` }));
    const recipe = { name: 'Lacquer test', sections: [{ partName: 'Hull', steps: paints.map(p => ({ components: [{ paintId: p.id, parts: 1 }], technique: 'Basecoat' })) }] };
    const token = await share.encodeRecipeToHash(recipe, paints);
    const back = await share.decodeRecipeFromHash(token);
    return { hash: String(token), rows: back.paints.map(p => p.productNumber) };
  });
  assert.deepEqual(rows, ['LP-1', ''], 'only the shared name carries its SKU');
  const other = await openApp(APP + (hash.startsWith('#') ? hash : `#recipe=${hash}`));
  await other.click('#imp-shared-confirm');
  await other.waitForFunction(() => window.__modules['src/state/store.js'].store.state.paints.some(p => p.productNumber === 'LP-1'));
  await page.context().close();
  await other.context().close();
});

test('syncing two devices keeps both paints, and still joins the same one', () => {
  const engine = loadEngine();
  const paint = (id, setName, productNumber) => ({ id, brand: 'Vallejo', name: 'Dark Blue', setName, productNumber, paintType: 'Base', hex: '#1C2E54', stock: 'in_stock' });
  const state = paints => ({
    schemaVersion: 2, folders: [], jobs: [], recipes: [], palettes: [], shoppingExtras: [], paints,
    syncMeta: { v: 1, t: Object.fromEntries(paints.map(p => [`paints/${p.id}`, 1000])) }
  });
  const skus = (a, b) => engine.mergeSyncStates(state(a), state(b)).merged.paints.map(p => p.productNumber).sort();
  assert.deepEqual(skus([paint('a', 'Model Color', '70.930')], [paint('b', 'Game Color', '72.017')]), ['70.930', '72.017']);
  assert.deepEqual(skus([paint('a', 'Model Color', '70.930')], [paint('b', 'Model Color', '70.930')]), ['70.930']);
});
