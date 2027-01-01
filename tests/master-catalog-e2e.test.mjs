// End-to-end tests of the Master Catalog: "Show all", + Shop and the Sub finder.
// The + Rack tests are in master-catalog-rack-e2e.test.mjs so the two files run in parallel.
// Run: cd tests && node --test master-catalog-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, close, openCatalog, cardCount, scrollToEnd, midScreenRackButton, cardOf, startWatching } from './master-catalog-helpers.mjs';

before(launch);
after(close);

test('Show all reveals every catalog paint on an iPhone-sized screen', async () => {
  const { page, errors, context } = await openCatalog({ width: 390, height: 844 });
  const total = await page.evaluate(() => document.querySelector('[data-paint-subtab="master"]').dataset.count).then(Number);
  assert.ok(total > 90, `catalog has ${total} paints`);
  assert.equal(await cardCount(page), 90, 'first page is capped at 90');

  const btn = page.locator('#btn-master-show-all');
  assert.match(await btn.textContent(), new RegExp(`Show all ${total} paints`));
  await btn.click();
  assert.match(await page.locator('#master-count-note').textContent(), new RegExp(`Showing all ${total}`));

  assert.equal(await scrollToEnd(page), total, 'every paint is rendered after scrolling');

  // Buttons on cards added later still work (delegated listener).
  const before = await page.locator('#master-grid [data-add-master-rack]').count();
  await page.locator('#master-grid > .card').last().locator('[data-add-master-rack]').click();
  await page.waitForTimeout(200);
  // Re-render keeps the full list loaded instead of dropping back to 90.
  assert.equal(await cardCount(page), total, 'list stays fully loaded after adding a paint');
  assert.equal(await page.locator('#master-grid [data-add-master-rack]').count(), before - 1);

  await page.locator('#btn-master-show-all').click();
  assert.equal(await cardCount(page), 90, 'Show fewer goes back to the first page');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Show all with a brand filter shows every match on a desktop screen', async () => {
  const { page, errors, context } = await openCatalog({ width: 1280, height: 900 });
  // Wide screens filter from the side rail; the selects are for phones.
  await page.click('[data-rail-key="brand"][data-rail-val="Vallejo"]');
  assert.equal(await page.locator('#master-brand-sel').inputValue(), 'Vallejo', 'rail and select share the filter');
  const expected = await page.evaluate(() => {
    const m = document.getElementById('master-count-note').textContent.match(/of (\d+)/);
    return Number(m[1]);
  });
  assert.ok(expected > 90);
  await page.locator('#btn-master-show-all').click();
  assert.equal(await scrollToEnd(page), expected);
  const brands = await page.$$eval('#master-grid > .card p.truncate', ps => [...new Set(ps.map(p => p.textContent.split(' · ')[0]))]);
  assert.deepEqual(brands, ['Vallejo']);

  // Searching keeps "show all" on and resets to the matching set.
  await page.fill('#master-search-in', 'blue');
  const n = await cardCount(page);
  assert.ok(n > 0 && n <= expected);
  assert.deepEqual(errors, []);
  await context.close();
});

test('+ Shop updates the card in place and the store run count', async () => {
  const { page, errors, context } = await openCatalog({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.waitForTimeout(200);
  await startWatching(page);
  const card = await cardOf(await midScreenRackButton(page));
  const before = await page.evaluate(() => document.querySelector('[data-paint-subtab="shopping"]').dataset.count).then(Number);
  await card.locator('[data-add-master-shop]').click();
  await page.waitForTimeout(150);
  assert.match(await card.textContent(), /On list/);
  const after = await page.evaluate(() => document.querySelector('[data-paint-subtab="shopping"]').dataset.count).then(Number);
  assert.equal(after, before + 1);
  assert.deepEqual(await page.evaluate(() => window.__jumps), []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Adding from the Sub finder keeps the catalog where it was', async () => {
  const { page, errors, context } = await openCatalog({ width: 390, height: 844 });
  await page.locator('#btn-master-show-all').click();
  await page.evaluate(() => window.scrollTo(0, 3000));
  await page.waitForTimeout(300);
  const card = await cardOf(await midScreenRackButton(page));
  const top0 = await card.evaluate(el => el.getBoundingClientRect().top);
  await card.locator('[data-equiv-master]').click();
  await page.locator('#modal-body [data-eq-add-rack]').first().click();
  await page.waitForTimeout(300);
  const top1 = await card.evaluate(el => el.getBoundingClientRect().top);
  assert.ok(Math.abs(top1 - top0) <= 1, `card stayed put (${top0} -> ${top1})`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('A Golden card names its line, since color names repeat across lines', async () => {
  const { page, errors, context } = await openCatalog({ width: 390, height: 844 });
  await page.locator('#master-brand-sel').selectOption('Golden');
  await page.locator('#btn-master-show-all').click();
  await scrollToEnd(page);
  const subs = await page.locator('#master-grid > .card .pr-sub').allTextContents();
  for (const line of ['SoFlat', 'Heavy Body', 'Fluid', 'OPEN', 'High Flow']) {
    assert.ok(subs.some(s => s.startsWith(`Golden · ${line} · `)), `a ${line} card says so`);
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test('Scale75 and Kimera cards name their line, and a paint with no code shows none', async () => {
  const { page, errors, context } = await openCatalog({ width: 390, height: 844 });
  for (const [brand, line] of [['Scale75', 'Instant Colors'], ['Kimera Kolors', 'Velvet Inks: Primaries']]) {
    await page.locator('#master-brand-sel').selectOption(brand);
    await page.locator('#btn-master-show-all').click();
    await scrollToEnd(page);
    const subs = await page.locator('#master-grid > .card .pr-sub').allTextContents();
    assert.ok(subs.some(s => s.startsWith(`${brand} · ${line} · `)), `a ${line} card says so`);
    if (brand === 'Kimera Kolors') assert.ok(subs.includes(`${brand} · ${line} · Base`), 'no code, no trailing separator');
  }
  assert.deepEqual(errors, []);
  await context.close();
});
