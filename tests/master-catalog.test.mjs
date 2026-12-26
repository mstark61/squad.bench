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

// Names that already belong to more than one paint, which the app can't tell
// apart. Lower this if some are resolved. Never raise it without asking Matthew.
const KNOWN_NAME_CLASHES = 56;

test('every catalog paint is complete and well formed', () => {
  const types = new Set(PAINT_TYPES.map(t => t.value));
  for (const p of MASTER_PAINTS) {
    for (const field of ['brand', 'name', 'productNumber', 'setName']) {
      assert.ok(p[field] && p[field] === p[field].trim(), `${describe(p)}: ${field} is empty or has stray spaces`);
    }
    assert.match(p.hex, /^#[0-9A-F]{6}$/, `${describe(p)}: hex`);
    assert.ok(types.has(p.paintType), `${describe(p)}: unknown type ${p.paintType}`);
    assert.ok(DEFAULT_BRANDS.includes(p.brand), `${describe(p)}: unknown brand`);
  }
});

test('no two paints share a SKU', () => {
  // Tone Pro numbers restart in every color family.
  const clashes = repeats(p => [p.brand, p.productNumber, p.brand === 'Warhammer Tone Pro' ? p.setName : ''].join('|'));
  assert.deepEqual(clashes.map(g => g.map(describe)), []);
});

test('no new paints share a name the app cannot tell apart', () => {
  const clashes = repeats(paintKey);
  assert.ok(clashes.length <= KNOWN_NAME_CLASHES,
    `${clashes.length} clashes, expected at most ${KNOWN_NAME_CLASHES}:\n${clashes.map(g => g.map(describe).join('  =  ')).join('\n')}`);
});
