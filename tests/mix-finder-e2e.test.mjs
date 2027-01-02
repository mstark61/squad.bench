// End-to-end tests of the Mix Finder (target color -> owned paint mixes) in the real app.
// Run: cd tests && npm install && npx playwright install chromium && node --test mix-finder-e2e.test.mjs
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

const workDir = mkdtempSync(join(tmpdir(), 'squadbench-mix-'));
const testHtml = join(workDir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;
const SHOTS = process.env.SHOTS_DIR || '';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openRecipes(viewport) {
  const context = await browser.newContext({ viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('[data-nav-tab="recipes"]:visible').first().click();
  return { page, errors, context };
}

const recipes = page => page.evaluate(() => window.__modules['src/state/store.js'].store.state.recipes);

test('pigment model: pure paints round-trip, blue + yellow makes green, black + white makes grey', async () => {
  const { page, errors, context } = await openRecipes({ width: 1280, height: 900 });
  const out = await page.evaluate(() => {
    const P = window.__modules['src/utils/pigmentMix.js'];
    const C = window.__modules['src/utils/color.js'];
    const lch = hex => { const l = C.hexToLab(hex); return { L: l.L, C: Math.hypot(l.a, l.b), h: (Math.atan2(l.b, l.a) * 180 / Math.PI + 360) % 360 }; };
    return {
      pure: ['#0D407F', '#991115', '#FBB81C', '#FFFFFF', '#181818'].map(h => [h, P.mixPigments([{ hex: h, parts: 1 }, { hex: h, parts: 2 }])]),
      green: lch(P.mixPigments([{ hex: '#0D407F', parts: 1 }, { hex: '#FBB81C', parts: 2 }])),
      grey: lch(P.mixPigments([{ hex: '#181818', parts: 1 }, { hex: '#FFFFFF', parts: 1 }])),
      greyLight: lch(P.mixPigments([{ hex: '#181818', parts: 1 }, { hex: '#FFFFFF', parts: 3 }])),
      pink: lch(P.mixPigments([{ hex: '#991115', parts: 1 }, { hex: '#FFFFFF', parts: 1 }]))
    };
  });
  for (const [h, mixed] of out.pure) assert.ok(C2(h, mixed), `${h} mixed with itself stays ${h}, got ${mixed}`);
  assert.ok(out.green.h > 105 && out.green.h < 165 && out.green.C > 25, `blue + yellow is a real green: ${JSON.stringify(out.green)}`);
  assert.ok(out.grey.C < 3 && out.grey.L > 28 && out.grey.L < 50, `1:1 black/white is a darkish grey: ${JSON.stringify(out.grey)}`);
  assert.ok(out.greyLight.L > out.grey.L + 8, 'more white makes it lighter');
  assert.ok(out.pink.L > 45 && (out.pink.h < 40 || out.pink.h > 340), `red + white is a lighter red/pink: ${JSON.stringify(out.pink)}`);
  assert.deepEqual(errors, []);
  await context.close();
});

function C2(a, b) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  return p(a).every((v, i) => Math.abs(v - p(b)[i]) <= 1);
}

test('search finds a known mix again, respects max paints, and stays fast', async () => {
  const { page, errors, context } = await openRecipes({ width: 1280, height: 900 });
  const out = await page.evaluate(() => {
    const P = window.__modules['src/utils/pigmentMix.js'];
    const paints = [
      ['a', '#0D407F'], ['b', '#991115'], ['c', '#FBB81C'], ['d', '#3D4B4E'], ['e', '#640909'], ['f', '#FFFFFF'],
      ['g', '#181818'], ['h', '#08085A'], ['i', '#4272B8'], ['j', '#434F38'], ['k', '#C47652'], ['l', '#A29E91'],
      ['m', '#3F8F39'], ['n', '#47125A'], ['o', '#2C9BCC'], ['p', '#D6A875'], ['q', '#BE0B0C'], ['r', '#00506F'],
      ['s', '#F36D2C'], ['t', '#64C02D'], ['u', '#5A3F23'], ['v', '#70756E'], ['w', '#FFDA00'], ['x', '#3D3354'],
      ['y', '#AC8F64'], ['z', '#90A8A8']
    ].map(([id, hex]) => ({ id, name: id.toUpperCase(), brand: 'Test', hex }));
    const target = P.mixPigments([{ hex: '#991115', parts: 2 }, { hex: '#FFDA00', parts: 1 }]);
    const t0 = performance.now();
    const r = P.findMixRecipes(target, paints, { maxPaints: 4, maxParts: 12 });
    const ms = performance.now() - t0;
    const two = P.findMixRecipes('#7A9A3A', paints, { maxPaints: 2, maxParts: 6 });
    return {
      ms, top: r.recipes[0], count: r.recipes.length,
      maxK: Math.max(...two.recipes.map(x => x.components.length)),
      maxTotal: Math.max(...two.recipes.map(x => x.totalParts)),
      sorted: r.recipes.every(x => x.components.length >= 2)
    };
  });
  assert.ok(out.count >= 3, 'several candidate mixes');
  assert.ok(out.top.deltaE <= 1.5, `top result essentially hits a reachable target (ΔE ${out.top.deltaE})`);
  assert.equal(out.maxK, 2, 'max paints is respected');
  assert.ok(out.maxTotal <= 6, 'simple ratios stay small');
  assert.ok(out.sorted, 'results are mixes of 2+ paints');
  assert.ok(out.ms < 1500, `search is fast (${out.ms.toFixed(0)} ms)`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Mix Finder on an iPhone-sized screen: hex target, paint search, save as recipe', async () => {
  const { page, errors, context } = await openRecipes({ width: 390, height: 844 });
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-mix-finder');
  await page.waitForSelector('#mf-root');
  await page.fill('#mf-hex', '#5E8A9C');
  await page.waitForFunction(() => document.querySelectorAll('.mf-card').length >= 2);
  const cards = await page.locator('.mf-card').count();
  assert.ok(cards >= 2 && cards <= 5, `shows a short list of mixes (${cards})`);
  const ratio = await page.locator('.mf-card .mf-ratio').first().textContent();
  assert.match(ratio, /^\d+( : \d+){1,4}$/, `ratio label like 3 : 1 (${ratio})`);
  const fits = await page.locator('#mf-root').evaluate(e => e.scrollWidth <= e.clientWidth + 1);
  assert.ok(fits, 'nothing overflows sideways on a phone');
  const matches = (await page.locator('.mf-card .mf-q').allTextContents()).map(t => Number(t.match(/(\d+)%/)[1]));
  assert.deepEqual(matches, [...matches].sort((a, b) => b - a), 'best match first');
  assert.match(await page.locator('[data-mf-save="0"]').textContent(), /Save to recipe/);
  // A tap on Picker must land on a color input itself: iPhone Safari ignores scripted clicks on one
  for (const target of ['.mf-picker', '#mf-swatch']) {
    const onInput = await page.locator(target).evaluate(el => {
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return hit.matches('input[type="color"]') && el.contains(hit);
    });
    assert.ok(onInput, `${target} takes the tap on its own color input`);
  }
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'mix-finder-phone.png') });

  // Target from a catalog paint the user doesn't own
  await page.click('[data-mf-source="paint"]');
  await page.fill('#mf-paint-q', 'kantor blue');
  await page.locator('[data-mf-hit]').first().click();
  assert.match(await page.locator('#mf-target-label').textContent(), /Kantor Blue/);
  const hex = await page.locator('#mf-hex').inputValue();
  assert.match(hex, /^#[0-9A-F]{6}$/);
  await page.waitForFunction(() => document.querySelectorAll('.mf-card').length >= 1);

  const before = (await recipes(page)).length;
  await page.click('[data-mf-save="0"]');
  await page.click('#mf-save-go');
  await page.waitForSelector('#mf-root', { state: 'detached' });
  const after = await recipes(page);
  assert.equal(after.length, before + 1);
  const rec = after.at(-1);
  assert.match(rec.name, /^Mix: Kantor Blue/);
  const step = rec.sections[0].steps[0];
  assert.ok(step.components.length >= 2, 'saved step is a mix');
  assert.ok(step.components.every(c => c.parts >= 1 && c.paintId));
  assert.equal(rec.source.type, 'mix');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Mix Finder samples a target color from a photo', async () => {
  const { page, errors, context } = await openRecipes({ width: 1280, height: 900 });
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 100;
    const x = c.getContext('2d');
    x.fillStyle = '#B03A2E'; x.fillRect(0, 0, 100, 100);
    x.fillStyle = '#2E6FB0'; x.fillRect(100, 0, 100, 100);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-mix-finder');
  await page.waitForSelector('#mf-root');
  await page.locator('[data-mf-source="photo"]').click();
  await page.setInputFiles('#mf-photo-in', { name: 'mini.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
  await page.waitForSelector('#mf-photo');
  await page.waitForFunction(() => document.querySelector('#mf-photo').complete);
  const box = await page.locator('#mf-photo').boundingBox();
  // object-fit: contain may letterbox, so click the middle of the right half of the image's own area
  const geo = await page.locator('#mf-photo').evaluate(img => ({ nw: img.naturalWidth, nh: img.naturalHeight }));
  assert.ok(geo.nw === 200);
  await page.mouse.click(box.x + box.width * 0.75, box.y + box.height * 0.5);
  const hex = await page.locator('#mf-hex').inputValue();
  assert.equal(await page.locator('#mf-target-label').textContent(), 'Sampled from your photo');
  assert.ok(C2(hex, '#2E6FB0'), `sampled the blue half of the photo (${hex})`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('brand dropdown limits the mixer to one brand, shows no match, and resets each visit', async () => {
  const { page, errors, context } = await openRecipes({ width: 1280, height: 900 });
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-mix-finder');
  await page.waitForSelector('#mf-root');
  await page.waitForFunction(() => document.querySelectorAll('.mf-card').length >= 1);
  const brands = await page.locator('#mf-brand option').evaluateAll(o => o.map(x => x.value));
  assert.equal(brands[0], '', 'first option is All brands');
  assert.ok(brands.length >= 3, 'lists the brands you own');
  const brand = brands[1];
  await page.selectOption('#mf-brand', brand);
  await page.waitForFunction(() => !document.querySelector('.mf-results-head') || document.querySelector('.mf-results-head').textContent.length > 0);
  const rowBrands = await page.locator('.mf-card .mf-row span.truncate span').allTextContents();
  assert.ok(rowBrands.every(b => b.trim() === brand), `every mixed paint is ${brand}: ${[...new Set(rowBrands)]}`);

  // A brand with a single paint cannot mix: no match, with no suggestions
  await page.evaluate(() => {
    const st = window.__modules['src/state/store.js'].store;
    st.state.paints.push({ id: 'solo1', name: 'Solo Red', brand: 'Zzz Solo', hex: '#AA2222', paintType: 'Base', stock: 'in_stock' });
  });
  await page.click('#mf-close');
  await page.click('#tool-mix-finder');
  await page.waitForSelector('#mf-root');
  assert.equal(await page.locator('#mf-brand').inputValue(), '', 'brand choice is not remembered');
  await page.selectOption('#mf-brand', 'Zzz Solo');
  await page.waitForSelector('text=No match from Zzz Solo');
  assert.equal(await page.locator('.mf-card').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('add a mix to a specific Part, right after the step Find a mix started from', async () => {
  const { page, errors, context } = await openRecipes({ width: 1280, height: 900 });
  const ids = await page.evaluate(() => {
    const st = window.__modules['src/state/store.js'].store;
    const pid = st.state.paints.find(p => p.hex).id;
    const mk = (id, name, n) => ({ id, partName: name, steps: Array.from({ length: n }, (_, i) => ({ id: `${id}-s${i}`, technique: 'Layer', components: [{ paintId: pid, parts: 1 }], paintId: pid })) });
    st.state.recipes.push({ id: 'rec-test', name: 'Test recipe', folderId: st.state.folders[0]?.id || '', sections: [mk('secA', 'Armor', 2), mk('secB', 'Cloak', 2)] });
    window.__modules['src/views/mixFinder.js'].openMixFinder({ targetHex: '#5E8A9C', recipeId: 'rec-test', sectionId: 'secA', afterStepId: 'secA-s0' });
    return { pid };
  });
  await page.waitForSelector('#mf-root');
  await page.waitForFunction(() => document.querySelectorAll('.mf-card').length >= 1);
  await page.click('[data-mf-save="0"]');
  assert.equal(await page.locator('#mf-save-target').inputValue(), 'rec-test', 'recipe preselected');
  assert.equal(await page.locator('#mf-save-partsel').inputValue(), 'secA', 'part preselected');
  const labels = await page.locator('#mf-save-partsel option').allTextContents();
  assert.deepEqual(labels.map(l => l.trim()), ['Armor', 'Cloak', '+ New part']);
  await page.click('#mf-save-go');
  await page.waitForSelector('#mf-root', { state: 'detached' });
  const rec = (await recipes(page)).find(r => r.id === 'rec-test');
  assert.equal(rec.sections.length, 2, 'no new part created');
  assert.equal(rec.sections[0].steps.length, 3);
  assert.equal(rec.sections[0].steps[0].id, 'secA-s0', 'original step untouched');
  assert.ok(rec.sections[0].steps[1].components.length >= 2, 'new mix step lands right after it');
  assert.equal(rec.sections[0].steps[2].id, 'secA-s1');

  // From the Tools tab: choose another Part in the dropdown
  await page.evaluate(() => window.__modules['src/views/mixFinder.js'].openMixFinder({}));
  await page.waitForFunction(() => document.querySelectorAll('.mf-card').length >= 1);
  await page.click('[data-mf-save="0"]');
  await page.click('[data-mf-dest="add"]');
  await page.selectOption('#mf-save-target', 'rec-test');
  await page.selectOption('#mf-save-partsel', 'secB');
  await page.click('#mf-save-go');
  await page.waitForSelector('#mf-root', { state: 'detached' });
  const rec2 = (await recipes(page)).find(r => r.id === 'rec-test');
  assert.equal(rec2.sections[1].steps.length, 3, 'appended to the end of Cloak');
  assert.deepEqual(errors, []);
  await context.close();
});

test('washes, primers and basing materials are never mixed', async () => {
  const { page, errors, context } = await openRecipes({ width: 1280, height: 900 });
  // The rack's only red paints are the ones that must stay out of a mix for red.
  await page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    const paint = (name, paintType, hex) => ({ id: name, brand: 'Test', name, paintType, hex, stock: 'in_stock' });
    store.state.paints = [
      paint('Red Wash', 'Shade', '#991115'), paint('Red Primer', 'Primer', '#991115'), paint('Red Grit', 'Basing Material', '#991115'),
      paint('White', 'Base', '#FFFFFF'), paint('Yellow', 'Layer', '#FFDA00')
    ];
  });
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-mix-finder');
  await page.waitForSelector('#mf-root');
  await page.fill('#mf-hex', '#991115');
  await page.waitForFunction(() => document.querySelector('.mf-card, .mf-closest'));
  await page.waitForTimeout(600);
  const text = await page.locator('#mf-results').innerText();
  assert.ok(text.includes('White') || text.includes('Yellow'), 'still mixes base and layer paints');
  for (const name of ['Red Wash', 'Red Primer', 'Red Grit']) assert.ok(!text.includes(name), name);
  assert.deepEqual(errors, []);
  await context.close();
});
