// The painting screen is read from an arm's length away: mix amounts must be
// large, and no paint name may be split or cut off, even in lopsided mixes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const file = join(mkdtempSync(join(tmpdir(), 'squadbench-mix-')), 'index.html');
writeFileSync(file, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

for (const [name, width, height, size] of [['iPhone', 390, 844, 16], ['iPad portrait', 820, 1180, 16], ['iPad landscape', 1180, 820, 18]]) {
  test(`mix amounts are readable on ${name}`, async () => {
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await page.goto(pathToFileURL(file).href + '?welcome=0');
    await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
    await page.evaluate(async () => {
      const { store } = window.__modules['src/state/store.js'];
      const id = name => store.state.paints.find(p => p.name.includes(name)).id;
      const mix = [['Calgar', 6], ['Mechanicus', 1], ['Titanium', 1], ['Retributor', 1]].map(([n, parts]) => ({ paintId: id(n), parts }));
      for (const sec of store.state.recipes[0].sections) for (const st of sec.steps) if (st.components.length > 1) st.components = mix;
      await store.persist();
      store.notify();
    });
    await page.click('[data-start-painting]');
    await page.waitForSelector('.desk-parts');
    const parts = await page.$$eval('.desk-parts > li', els => els.map(el => {
      const node = el.firstChild;
      const split = [...node.data.matchAll(/\S+/g)].filter(m => {
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        return range.getClientRects().length > 1;
      }).map(m => m[0]);
      const list = el.parentElement.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return { size: parseFloat(getComputedStyle(el).fontSize), split, cut: el.scrollWidth > el.clientWidth || box.right > list.right + 1 };
    }));
    assert.equal(parts.length, 4);
    for (const p of parts) assert.deepEqual(p, { size, split: [], cut: false });
    await page.context().close();
  });
}
