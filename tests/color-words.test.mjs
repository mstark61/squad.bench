// The Recipe Wizard's color search: words to a color, color to paints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML } from './load-engine.mjs';

const html = readFileSync(INDEX_HTML, 'utf8');
const modules = Object.create(null);
for (const name of ['data/masterPaints', 'utils/color', 'utils/colorWords']) {
  const start = html.indexOf(`// --- Module: src/${name}.js ---`);
  assert.ok(start >= 0, name);
  new Function('__modules', html.slice(start, html.indexOf('// --- Module: ', start + 10)))(modules);
}
const { parseColorQuery, colorFit } = modules['src/utils/colorWords.js'];
const { MASTER_PAINTS } = modules['src/data/masterPaints.js'];
const citadel = MASTER_PAINTS.filter(p => p.brand === 'Citadel / Warhammer' && ['Base', 'Layer'].includes(p.paintType));
const matches = text => {
  const q = parseColorQuery(text);
  return citadel.map(p => [colorFit(q, p.hex), p.name]).filter(([fit]) => fit !== null).sort((a, b) => a[0] - b[0]).map(([, n]) => n);
};

test('greyish blue finds grey-blues, not bright blues or plain greys', () => {
  const found = matches('greyish blue');
  for (const name of ['The Fang', 'Russ Grey']) assert.ok(found.includes(name), name);
  for (const name of ['Macragge Blue', 'Teclis Blue', 'Dawnstone', 'Mephiston Red']) assert.ok(!found.includes(name), name);
});

test('modifiers and color names move the target', () => {
  assert.ok(matches('dark red').includes('Khorne Red'));
  assert.ok(!matches('dark red').includes('Evil Sunz Scarlet'));
  assert.ok(matches('navy').includes('Kantor Blue'));
  assert.ok(matches('olive').includes('Death World Forest'));
  assert.ok(matches('black').includes('Abaddon Black'));
  assert.ok(parseColorQuery('light blue').L > parseColorQuery('dark blue').L);
  assert.equal(parseColorQuery('blue grey').h !== null, true);
  assert.ok(parseColorQuery('blue grey').C < parseColorQuery('blue').C);
});

test('words that are not colors are left for the name search', () => {
  assert.equal(parseColorQuery('macragge'), null);
  assert.equal(parseColorQuery('dark'), null);
  assert.equal(parseColorQuery(''), null);
  assert.equal(parseColorQuery('constructor'), null);
  assert.deepEqual(parseColorQuery('vallejo dark red').rest, ['vallejo']);
});
