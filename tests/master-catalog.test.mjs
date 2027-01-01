// Checks every paint in the Master Catalog: format, and no accidental repeats.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML } from './load-engine.mjs';

const html = readFileSync(INDEX_HTML, 'utf8');
const modules = Object.create(null);
for (const name of ['src/data/masterPaints.js', 'src/utils/paintKey.js']) {
  const start = html.indexOf(`// --- Module: ${name} ---`);
  const end = html.indexOf('// --- Module: ', start + 10);
  assert.ok(start >= 0 && end > start, `${name} found`);
  new Function('__modules', html.slice(start, end))(modules);
}
const { MASTER_PAINTS, PAINT_TYPES, DEFAULT_BRANDS } = modules['src/data/masterPaints.js'];
const { paintKey } = modules['src/utils/paintKey.js'];
const describe = p => `${p.brand} ${p.name} (${p.setName}, ${p.productNumber})`;
const repeats = key => {
  const groups = new Map();
  for (const p of MASTER_PAINTS) groups.set(key(p), [...(groups.get(key(p)) || []), p]);
  return [...groups.values()].filter(g => g.length > 1);
};

test('every catalog paint is complete and well formed', () => {
  const types = new Set(PAINT_TYPES.map(t => t.value));
  for (const p of MASTER_PAINTS) {
    // Kimera sells some lines only as sets, with no code per bottle.
    const fields = p.brand === 'Kimera Kolors' && !p.productNumber ? ['brand', 'name', 'setName'] : ['brand', 'name', 'productNumber', 'setName'];
    for (const field of fields) {
      assert.ok(p[field] && p[field] === p[field].trim(), `${describe(p)}: ${field} is empty or has stray spaces`);
    }
    assert.match(p.hex, /^#[0-9A-F]{6}$/, `${describe(p)}: hex`);
    assert.ok(types.has(p.paintType), `${describe(p)}: unknown type ${p.paintType}`);
    assert.ok(DEFAULT_BRANDS.includes(p.brand), `${describe(p)}: unknown brand`);
  }
});

test('no two paints share a SKU', () => {
  // Tone Pro numbers restart in every color family.
  const clashes = repeats(p => [p.brand, p.productNumber || `${p.setName} ${p.name}`, p.brand === 'Warhammer Tone Pro' ? p.setName : ''].join('|'));
  assert.deepEqual(clashes.map(g => g.map(describe)), []);
});

test('the app can tell every catalog paint apart', () => {
  assert.deepEqual(repeats(paintKey).map(g => g.map(describe)), []);
});

const find = sku => MASTER_PAINTS.find(p => p.productNumber === sku);

test('same-name paints are matched by SKU, then range, then color', () => {
  const [acrylic, lacquer] = [find('X-1'), find('LP-1')];
  assert.notEqual(paintKey(acrylic), paintKey(lacquer));
  assert.equal(paintKey({ brand: 'Tamiya', name: 'Black', productNumber: 'lp 1' }), paintKey(lacquer), 'SKU, however it is typed');
  assert.equal(paintKey({ brand: 'Tamiya', name: 'Black', setName: 'Lacquer' }), paintKey(lacquer), 'range');
  const { brand, name, hex } = find('72.064');
  assert.equal(paintKey({ brand, name, hex }), paintKey(find('72.064')), 'color, when that is all there is');
  assert.equal(paintKey({ brand: 'Tamiya', name: 'Black' }), paintKey(acrylic), 'otherwise the first in the catalog');
});

test('paints with a name of their own are still matched by brand and name alone', () => {
  assert.equal(paintKey({ brand: 'Citadel / Warhammer', name: 'Macragge Blue', setName: 'My shelf', productNumber: '?' }), 'citadel / warhammer::macragge blue');
});

test('AK 3rd Gen colors match AK\'s equivalence chart', () => {
  const chart = { AK11030: '#DAB23B', AK11056: '#EA9A30', AK11362: '#DB9932', AK11216: '#2FA641', AK11382: '#F37D52' };
  for (const [sku, hex] of Object.entries(chart)) {
    const p = MASTER_PAINTS.find(m => m.brand === 'AK Interactive' && m.productNumber === sku);
    assert.equal(p.hex, hex, describe(p));
  }
});

test('Pro Acryl colors match the maker\'s swatch list', () => {
  const chart = { 'MPA-017': '#D2A958', 'MPA-045': '#DCDAD9', 'MPA-070': '#843E8F' };
  for (const [sku, hex] of Object.entries(chart)) {
    const p = MASTER_PAINTS.find(m => m.brand === 'Pro Acryl' && m.productNumber === sku);
    assert.equal(p.hex, hex, describe(p));
  }
});

test('Kimera paints with no code are still told apart by range', () => {
  const both = MASTER_PAINTS.filter(p => p.brand === 'Kimera Kolors' && p.name === 'Indigo');
  assert.equal(both.length, 2);
  for (const p of both) assert.equal(p.productNumber, '');
  const saved = both.map(({ brand, name, setName }) => paintKey({ brand, name, setName, productNumber: '' }));
  assert.deepEqual(saved, both.map(paintKey));
  assert.notEqual(saved[0], saved[1]);
});
