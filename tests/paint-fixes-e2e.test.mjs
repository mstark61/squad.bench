// A rack saved before the catalog was corrected picks up the right names and
// colors, without touching anything the painter set themselves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const file = join(mkdtempSync(join(tmpdir(), 'squadbench-fixes-')), 'index.html');
writeFileSync(file, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP = pathToFileURL(file).href + '?welcome=0';

const copy = (brand, name, productNumber, hex, extra = {}) =>
  ({ id: `p_${productNumber}_${hex.slice(1)}`, brand, name, productNumber, hex, paintType: 'Base', stock: 'low', ...extra });
const OLD = {
  paints: [
    copy('AK Interactive', 'Beige', 'AK11030', '#D8C7A8'),
    copy('AK Interactive', 'Dark Flesh', 'AK11056', '#123456'),
    copy('Vallejo', 'Umber', '70.903', '#4A3828'),
    copy('Vallejo', 'Transparent Green', '70.938', '#2E8C54'),
    copy('Vallejo', 'Transparent Yellow', '70.936', '#E6C229'),
    copy('AK Interactive', 'Dark Prussian Blue', 'AK11112', '#08085A'),
    copy('Pro Acryl', 'Golden Brown', 'MPA-017', '#9A6B2F')
  ],
  shoppingExtras: [copy('Vallejo', 'Umber', '70.903', '#4A3828')]
};
const EXPECTED = [
  ['Beige', 'AK11030', '#DAB23B'],
  ['Dark Flesh', 'AK11056', '#123456'], // the painter's own color stays
  ['Intermediate Blue', '70.903', '#575C5C'],
  ['Transparent Blue', '70.938', '#202F59'],
  ['Transparent Green', '70.936', '#2FA641'],
  ['Dark Prussian Blue', 'AK11189', '#0A0E15'],
  ['Golden Brown', 'MPA-017', '#D2A958']
];

test('a saved rack and shopping list are corrected on open, and only once', async () => {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext()).newPage();
    await page.goto(APP);
    await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
    const run = state => page.evaluate(s => {
      const { migrateStateToV2 } = window.__modules['src/db/storage.js'];
      return migrateStateToV2(s);
    }, state);
    const once = await run(OLD);
    const rows = list => list.map(p => [p.name, p.productNumber, p.hex]);
    assert.deepEqual(rows(once.paints), EXPECTED);
    assert.deepEqual(once.paints.map(p => [p.id, p.stock]), OLD.paints.map(p => [p.id, p.stock]));
    assert.deepEqual(rows(once.shoppingExtras), [['Intermediate Blue', '70.903', '#575C5C']]);
    assert.deepEqual(rows((await run(once)).paints), EXPECTED);

    // Through the real load path: save the old data, reload, read it back.
    await page.evaluate(async old => {
      const { store } = window.__modules['src/state/store.js'];
      store.state.paints = old.paints;
      await store.persist();
    }, OLD);
    await page.reload();
    await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
    const loaded = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.paints);
    assert.deepEqual(rows(loaded), EXPECTED);
  } finally {
    await browser.close();
  }
});
