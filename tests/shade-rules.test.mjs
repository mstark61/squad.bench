// The Recipe Wizard's shade and highlight rules, run on the built-in catalog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML } from './load-engine.mjs';

const html = readFileSync(INDEX_HTML, 'utf8');
const modules = Object.create(null);
for (const name of ['data/masterPaints', 'utils/color', 'utils/paintKey', 'state/shadeRules']) {
  const start = html.indexOf(`// --- Module: src/${name}.js ---`);
  assert.ok(start >= 0, name);
  new Function('__modules', html.slice(start, html.indexOf('// --- Module: ', start + 10)))(modules);
}
const { FAMILIES, colorFamily, canBeBase, suggestLadder, ladderTargets } = modules['src/state/shadeRules.js'];
const { hexToLab } = modules['src/utils/color.js'];
const { MASTER_PAINTS } = modules['src/data/masterPaints.js'];
const citadel = MASTER_PAINTS.filter(p => p.brand === 'Citadel / Warhammer');
const paint = name => citadel.find(p => p.name === name);
const L = hex => hexToLab(hex).L;
const names = steps => steps.map(s => s.pick?.paints.map(c => c.paint.name).join(' + '));

test('shades are darker than the base and highlights lighter', () => {
  for (const name of ['Macragge Blue', 'Mephiston Red', 'Caliban Green', 'Averland Sunset', 'Naggaroth Night']) {
    const base = paint(name);
    const [shade, high] = suggestLadder(base, [], citadel);
    assert.ok(L(shade.pick.hex) < L(base.hex), `${name} shade`);
    assert.ok(L(high.pick.hex) > L(base.hex), `${name} highlight`);
  }
});

test('metals and bone take a wash', () => {
  assert.equal(names(suggestLadder(paint('Retributor Armour'), [], citadel))[0], 'Reikland Fleshshade');
  assert.equal(names(suggestLadder(paint('Leadbelcher'), [], citadel))[0], 'Nuln Oil');
  assert.equal(names(suggestLadder(paint('Zandri Dust'), [], citadel))[0], 'Agrax Earthshade');
});

test('black gets two highlights and no shade', () => {
  const steps = suggestLadder(paint('Abaddon Black'), [], citadel);
  assert.deepEqual(steps.map(s => s.role), ['layer', 'highlight']);
});

test('detailed adds a layer step', () => {
  assert.deepEqual(ladderTargets(paint('Macragge Blue'), 'detailed').map(s => s.technique),
    ['Recess Shade', 'Layer', 'Edge Highlight']);
});

test('a close paint you own wins over one to buy', () => {
  const owned = [paint('Kantor Blue')];
  const [shade, high] = suggestLadder(paint('Macragge Blue'), owned, citadel);
  assert.equal(shade.pick.owned, true);
  assert.equal(high.pick.owned, false);
});

test('a mix never tints with a clashing color', () => {
  const vallejoBlue = MASTER_PAINTS.find(p => p.name === 'Dark Prussian Blue');
  const owned = [paint('Khorne Red'), vallejoBlue];
  const [shade] = suggestLadder(paint('Khorne Red'), owned, citadel);
  assert.ok(!shade.pick.paints.some(c => c.paint === vallejoBlue));
});

test('suggestions never read the preset recipes', () => {
  const start = html.indexOf('// --- Module: src/state/shadeRules.js ---');
  const code = html.slice(start, html.indexOf('// --- Module: ', start + 10));
  assert.doesNotMatch(code, /presetRecipes|PRESET_RECIPES|store/);
});

test('every base paint in the catalog gets suggestions without errors', () => {
  const groups = new Set(FAMILIES.map(f => f.value));
  for (const base of MASTER_PAINTS.filter(canBeBase)) {
    assert.ok(groups.has(colorFamily(base)), base.name);
    suggestLadder(base, [], MASTER_PAINTS.filter(p => p.brand === base.brand), 'detailed');
  }
});
