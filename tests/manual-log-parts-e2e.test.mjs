// Adding time by hand: pick how long, then split it across parts.
// Run: cd tests && node --test manual-log-parts-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('time is picked, then split by part; it can be skipped, cancelled and changed later', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(INDEX_HTML).href + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const openTime = async () => {
    await page.locator('[data-open-job]').first().click();
    await page.locator('[data-jm-tab="time"]').click();
  };
  await openTime();
  const rows = page.locator('.jm-log');
  const first = rows.first();
  const count = await rows.count();

  await page.locator('#jm-add-time').click();
  assert.ok(await page.locator('#tpick-next').isDisabled(), 'no time picked yet');
  await page.locator('[data-set="30"]').click();
  await page.locator('[data-step="-5"]').click();
  await page.locator('#tpick-note').fill('Glazed the sword');
  await page.locator('#tpick-next').click();
  // Back keeps what was picked
  await page.locator('#tsplit-back').click();
  assert.equal(await page.inputValue('#tpick-m'), '25');
  assert.equal(await page.inputValue('#tpick-note'), 'Glazed the sword');
  await page.locator('#tpick-next').click();
  const partName = (await page.locator('.tsplit-part').first().innerText()).trim();
  await page.locator('.tsplit-part').first().click();
  await page.locator('#tsplit-save').click();
  await page.locator('#jm-add-time').waitFor();
  assert.equal(await first.locator('.jm-log-steps').innerText(), `${partName} 25m`);
  assert.equal(await first.locator('.jm-log-text').innerText(), 'Glazed the sword');

  // Closing part way adds nothing
  await page.locator('#jm-add-time').click();
  await page.locator('[data-set="90"]').click();
  await page.locator('#tpick-next').click();
  await page.keyboard.press('Escape');
  await page.locator('#jm-add-time').waitFor();
  assert.equal(await rows.count(), count + 1);

  // Skipping logs just the total, typed as hours and minutes
  await page.locator('#jm-add-time').click();
  await page.locator('#tpick-h').fill('1');
  await page.locator('#tpick-m').fill('30');
  await page.locator('#tpick-next').click();
  await page.locator('#tsplit-skip').click();
  await page.locator('#jm-add-time').waitFor();
  assert.equal(await rows.count(), count + 2);
  assert.equal(await first.locator('.jm-log-steps').count(), 0);

  // The split can be set or changed later
  await first.locator('[data-log-split]').click();
  await page.locator('.tsplit-part').nth(0).click();
  await page.locator('.tsplit-part').nth(1).click();
  await page.locator('#tsplit-save').click();
  await page.locator('#jm-add-time').waitFor();
  assert.match(await first.locator('.jm-log-steps').innerText(), /45m · .* 45m/);
  await first.locator('[data-log-split]').click();
  assert.deepEqual(await page.locator('.tsplit-min:not(.off)').allTextContents(), ['45m', '45m'], 'opens on the saved split');
  await page.locator('[data-nudge="1"][data-i="0"]').click();
  await page.locator('#tsplit-skip').click(); // Cancel
  await page.locator('#jm-add-time').waitFor();
  assert.match(await first.locator('.jm-log-steps').innerText(), /45m · .* 45m/);

  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await openTime();
  assert.match(await first.locator('.jm-log-steps').innerText(), /45m · .* 45m/);
  assert.deepEqual(errors, []);
  await context.close();
});
