// Basing Material is a finish of its own: offered on paints, never swapped or mixed as paint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML } from './load-engine.mjs';

const html = readFileSync(INDEX_HTML, 'utf8');
const fn = name => {
  const start = html.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return html.slice(start, html.indexOf('\n}', start) + 2);
};
const { typeFamily, familyPenalty, paintFinishFamily } = new Function(
  `${fn('typeFamily')}${fn('familyPenalty')}${fn('paintFinishFamily')}return { typeFamily, familyPenalty, paintFinishFamily };`)();

test('Basing Material is offered as a finish', () => {
  assert.match(html, /\{ value: 'Basing Material', label: 'Basing Material' \}/);
});

test('basing material is never swapped in for paint', () => {
  assert.equal(familyPenalty('opaque', 'Basing Material'), null);
  assert.equal(familyPenalty(typeFamily('Basing Material'), 'Base'), null);
  assert.equal(familyPenalty(typeFamily('Basing Material'), 'Basing Material'), 0);
  assert.equal(paintFinishFamily('Basing Material'), 'basing');
});

const colorModules = Object.create(null);
for (const name of ['src/data/masterPaints.js', 'src/utils/color.js']) {
  const start = html.indexOf(`// --- Module: ${name} ---`);
  new Function('__modules', html.slice(start, html.indexOf('// --- Module: ', start + 10)))(colorModules);
}
const { MASTER_PAINTS } = colorModules['src/data/masterPaints.js'];
const { findClosestPaints } = colorModules['src/utils/color.js'];
const basing = MASTER_PAINTS.filter(p => p.paintType === 'Basing Material');

test('the catalog carries the AK, Pro Acryl and Army Painter basing materials', () => {
  assert.equal(basing.filter(p => p.brand === 'AK Interactive').length, 180);
  assert.equal(basing.filter(p => p.brand === 'Pro Acryl').length, 8);
  assert.equal(basing.filter(p => p.brand === 'Army Painter').length, 12);
});

test('closest-color matches offer basing material only for basing material', () => {
  const snow = basing.find(p => p.productNumber === 'MPA-T06');
  const any = { limit: Infinity };
  assert.ok(findClosestPaints(snow.hex, MASTER_PAINTS, any).every(m => m.paint.paintType !== 'Basing Material'));
  const swaps = findClosestPaints(snow.hex, MASTER_PAINTS, { ...any, preferredType: snow.paintType });
  assert.ok(swaps.length && swaps.every(m => m.paint.paintType === 'Basing Material'));
});

test('dry pigments are not offered as paint', () => {
  const black = MASTER_PAINTS.find(p => p.productNumber === 'MWP-02');
  assert.ok(findClosestPaints(black.hex, MASTER_PAINTS, { limit: Infinity }).every(m => m.paint.paintType !== 'Pigment'));
  assert.ok(findClosestPaints(black.hex, MASTER_PAINTS, { preferredType: 'Pigment' }).some(m => m.paint.paintType === 'Pigment'));
});
