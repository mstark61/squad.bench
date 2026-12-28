// End-to-end tests: + Rack in the Master Catalog adds the paint in place,
// without moving the page or rebuilding the list, and a double tap adds it once.
// Run: cd tests && node --test master-catalog-rack-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, close, openCatalog, midScreenRackButton, cardOf, startWatching } from './master-catalog-helpers.mjs';

before(launch);
after(close);

// The full list on a phone is the hardest case; the first page on a desktop covers the rest.
for (const [label, viewport, showAll] of [['iPhone', { width: 390, height: 844 }, true], ['desktop', { width: 1280, height: 900 }, false]]) {
  test(`+ Rack keeps the page still (${label}, ${showAll ? 'Show all' : 'first page'})`, async () => {
    const { page, errors, context } = await openCatalog(viewport);
    if (showAll) await page.locator('#btn-master-show-all').click();
    await page.evaluate(() => window.scrollTo(0, 2000));
    await page.waitForTimeout(300);
    // The sample rack owns a run of paints, so scroll on until three + Rack buttons are on screen.
    for (let i = 0; i < 40; i++) {
      const visible = await page.evaluate(() => [...document.querySelectorAll('#master-grid [data-add-master-rack]')]
        .filter(el => { const r = el.getBoundingClientRect(); return r.top > 200 && r.bottom < innerHeight - 120; }).length);
      if (visible >= 3) break;
      await page.evaluate(() => window.scrollBy(0, 300));
      await page.waitForTimeout(100);
    }
    const rackBefore = await page.evaluate(() => document.querySelector('[data-paint-subtab="rack"]').dataset.count).then(Number);
    await startWatching(page);

    // Three adds in a row, each on a different card
    for (let i = 0; i < 3; i++) {
      const btn = await midScreenRackButton(page);
      const card = await cardOf(btn);
      const h0 = await card.evaluate(el => el.offsetHeight);
      await btn.dblclick(); // a quick double tap must add it only once
      await page.waitForTimeout(150);
      assert.match(await card.textContent(), /In rack/);
      assert.equal(await card.evaluate(el => el.offsetHeight), h0, 'card keeps its height');
    }

    assert.deepEqual(await page.evaluate(() => window.__jumps), [], 'page never moved');
    assert.ok(await page.evaluate(() => window.__grid === document.getElementById('master-grid')), 'list was not rebuilt');
    const rackAfter = await page.evaluate(() => document.querySelector('[data-paint-subtab="rack"]').dataset.count).then(Number);
    assert.equal(rackAfter, rackBefore + 3, 'three paints added, rack count updated');
    assert.deepEqual(errors, []);
    await context.close();
  });
}
