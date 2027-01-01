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
