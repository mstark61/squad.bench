// The recipe sheet used by Print card and Save PDF: nothing may be left off it.
// Run: cd tests && node --test recipe-sheet-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

// A copy of the app that lets the test reach its modules.
const dir = mkdtempSync(join(tmpdir(), 'sb-sheet-'));
const APP = join(dir, 'index.html');
const DECL = 'const __modules = Object.create(null);';

let browser, page;
const errors = [];
before(async () => {
  const html = readFileSync(INDEX_HTML, 'utf8');
  assert.ok(html.includes(DECL));
  writeFileSync(APP, html.replace(DECL, 'const __modules = window.__sbModules = Object.create(null);'));
  browser = await chromium.launch();
  page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(APP).href);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
});
after(async () => {
  await browser?.close();
  rmSync(dir, { recursive: true, force: true });
});

// Lays out a made-up recipe and returns the words drawn on each page.
async function sheet({ parts, steps, note = 'note', partName = 'Part', title = 'Test recipe' }) {
  return page.evaluate(async spec => {
    const { store } = window.__sbModules['src/state/store.js'];
    const share = window.__sbModules['src/utils/recipeShare.js'];
    const [a, b] = store.state.paints;
    const rec = {
      id: 'rec_test', name: spec.title, tags: [], notes: '',
      sections: Array.from({ length: spec.parts }, (_, p) => ({
        id: 'sec' + p, partName: `${spec.partName} ${p + 1}`,
        steps: Array.from({ length: spec.steps }, (_, i) => ({
          id: `st${p}_${i}`, technique: 'Basecoat', note: `${spec.note} end${p}_${i}`,
          components: i % 2 ? [{ paintId: a.id, parts: 2 }, { paintId: b.id, parts: 1 }] : [{ paintId: a.id, parts: 1 }]
        }))
      }))
    };
    const model = share.buildRecipeCardModel(rec);
    const laid = share.layoutRecipeSheet(model);
    const pages = laid.pages.map(ops => {
      const words = []; let lowest = 0, widest = 0;
      const real = document.createElement('canvas').getContext('2d');
      const ctx = new Proxy({}, {
        get: (t, k) => k === 'fillText'
          ? (str, x, y) => {
            real.font = t.font;
            words.push(str); lowest = Math.max(lowest, y);
            const w = real.measureText(str).width;
            widest = Math.max(widest, t.textAlign === 'right' ? x : x + (t.textAlign === 'center' ? w / 2 : w));
          }
          : k in t ? t[k] : () => {},
        set: (t, k, v) => { t[k] = v; return true; }
      });
      ops.forEach(draw => draw(ctx));
      return { text: words.join(' '), lowest, widest };
    });
    return { pages, scale: laid.scale, canvases: share.renderRecipeSheet(rec).length };
  }, { parts, steps, note, partName, title });
}

function assertNothingMissing({ pages, scale }, parts, steps) {
  const all = pages.map(p => p.text).join(' ');
  for (let p = 0; p < parts; p++) {
    for (let i = 0; i < steps; i++) assert.ok(all.includes(`end${p}_${i}`), `step ${p}/${i} is on the sheet`);
  }
  for (const pg of pages) {
    assert.ok(pg.lowest <= 979 / scale + 1, `text stays on the page: ${pg.lowest}`);
    assert.ok(pg.widest <= 739 / scale + 2, `text stays inside the width: ${pg.widest}`);
  }
}

test('a short recipe is one page with every step', async () => {
  const out = await sheet({ parts: 2, steps: 4 });
  assert.equal(out.pages.length, 1);
  assert.equal(out.canvases, 1);
  assert.ok(out.scale > 1, `a short recipe is drawn bigger: ${out.scale}`);
  assertNothingMissing(out, 2, 4);
});

test('one long part splits across both columns of one page', async () => {
  const out = await sheet({ parts: 1, steps: 16 });
  assert.equal(out.pages.length, 1);
  assert.match(out.pages[0].text, /\(continued\)/);
  assertNothingMissing(out, 1, 16);
});

test('a long recipe runs onto more pages and keeps every step', async () => {
  const out = await sheet({ parts: 5, steps: 9 });
  assert.ok(out.pages.length > 1);
  assertNothingMissing(out, 5, 9);
  assert.match(out.pages[0].text, /Page 1 of /);
});

test('very long names and notes wrap inside the page', async () => {
  const out = await sheet({
    parts: 1, steps: 3, title: 'T'.repeat(90), partName: 'Shoulderpad'.repeat(20),
    note: 'thin the paint and build it up slowly '.repeat(8) + 'x'.repeat(120)
  });
  assertNothingMissing(out, 1, 3);
});

test('an empty recipe still makes a page', async () => {
  const out = await sheet({ parts: 0, steps: 0 });
  assert.equal(out.pages.length, 1);
  assert.match(out.pages[0].text, /Test recipe/);
});

test('the PDF has one page per sheet page and a correct index', async () => {
  const pdf = await page.evaluate(async () => {
    const { store } = window.__sbModules['src/state/store.js'];
    const share = window.__sbModules['src/utils/recipeShare.js'];
    const base = store.state.recipes[0];
    const rec = { ...base, id: 'rec_long', sections: Array.from({ length: 20 }, () => base.sections[0]) };
    store.state.recipes.push(rec);
    let saved;
    const make = URL.createObjectURL;
    URL.createObjectURL = blob => { saved = blob; return make.call(URL, blob); };
    await share.openShareRecipeModal(rec.id);
    document.getElementById('share-card-pdf').click();
    for (let i = 0; i < 200 && !saved; i++) await new Promise(r => setTimeout(r, 50));
    URL.createObjectURL = make;
    const bytes = new Uint8Array(await saved.arrayBuffer());
    return { text: Array.from(bytes, b => String.fromCharCode(b)).join(''), pages: share.renderRecipeSheet(rec).length };
  });
  assert.ok(pdf.pages > 1);
  assert.match(pdf.text, new RegExp(`/Count ${pdf.pages} `));
  const xref = Number(pdf.text.match(/startxref\n(\d+)/)[1]);
  assert.ok(pdf.text.startsWith('xref', xref));
  const offsets = [...pdf.text.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map(m => Number(m[1]));
  offsets.forEach((at, i) => assert.ok(pdf.text.startsWith(`${i + 1} 0 obj`, at), `object ${i + 1} is where the index says`));
  assert.deepEqual(errors, []);
});

test('the full record holds every part, step, note and ticked photo, and no reference art', async () => {
  const out = await page.evaluate(() => {
    const { store } = window.__sbModules['src/state/store.js'];
    const share = window.__sbModules['src/utils/recipeShare.js'];
    const paint = store.state.paints[0];
    const rec = { id: 'rec_full', name: 'R', tags: [], sections: ['Armour', 'Cloth'].map((partName, p) => ({
      id: 'full' + p, partName, steps: Array.from({ length: 5 }, (_, i) => ({ id: `f${p}_${i}`, technique: 'Basecoat', note: `step${p}_${i}`, components: [{ paintId: paint.id, parts: 1 }] })) })) };
    store.state.recipes.push(rec);
    const photo = (id, label, part, createdAt) => ({ id, label, part, createdAt, note: `about-${id}`, dataUrl: '' });
    const job = { id: 'job_full', title: 'My squad', folderId: '', modelCount: 5, appliedRecipeIds: [rec.id], timeLogs: [{ minutes: 90 }],
      photos: [photo('done1', 'finished', '', 1), photo('done2', 'finished', '', 9), photo('prime', 'wip', '', 2),
        photo('cloth', 'wip', 'Cloth', 3), photo('gone', 'wip', 'Removed part', 4), photo('box', 'reference', '', 5), photo('unticked', 'wip', 'Cloth', 6)],
      recordNotes: [{ id: 'n1', part: 'Armour', text: 'armour-note' }, { id: 'n2', part: '', text: 'general-note' }] };
    const model = share.buildTaskRecordModel(job, ['done1', 'done2', 'prime', 'cloth', 'gone', 'box']);
    const sizes = Object.fromEntries(job.photos.map(p => [p.id, { width: 900, height: 1200 }]));
    const pages = share.layoutTaskRecord(model, sizes).map(ops => {
      const words = []; let lowest = 0;
      const ctx = new Proxy({}, {
        get: (t, k) => k === 'fillText' ? (str, x, y) => { words.push(str); lowest = Math.max(lowest, y); } : k in t ? t[k] : () => {},
        set: (t, k, v) => { t[k] = v; return true; }
      });
      ops.forEach(draw => draw(ctx));
      return { text: words.join(' '), lowest };
    });
    return { pages, hero: model.hero.id, more: model.more.map(p => p.id), parts: model.sections.map(s => s.name) };
  });
  const all = out.pages.map(p => p.text).join(' ');
  assert.equal(out.hero, 'done2');
  assert.deepEqual(out.more, ['done1']);
  assert.deepEqual(out.parts, ['Whole model', 'Armour', 'Cloth', 'Removed part']);
  for (const word of ['My squad', '5 models', 'painting', 'armour-note', 'general-note', 'about-done1', 'about-done2', 'about-prime', 'about-cloth', 'about-gone', 'step0_4', 'step1_4']) {
    assert.ok(all.includes(word), `${word} is in the record`);
  }
  assert.ok(!all.includes('about-box') && !all.includes('about-unticked'));
  for (const pg of out.pages) assert.ok(pg.lowest <= 979, `text stays on the page: ${pg.lowest}`);
});
