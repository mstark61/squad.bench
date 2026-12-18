// Playwright E2E: the Share sheet shows the recipe card, and the card saves as a PNG and a one-page PDF.
// Run: cd tests && node --test recipe-card-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP_URL = pathToFileURL(INDEX_HTML).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('Share sheet previews the card and saves it as PNG and PDF', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);

  await page.locator('[data-nav-tab="recipes"]:visible').first().click();
  await page.locator('[data-select-recipe]').first().click();
  await page.locator('#studio-more [data-menu-toggle]').click();
  await page.locator('[data-share-recipe]').first().click();
  await page.waitForSelector('#share-qr-frame svg');

  const card = page.locator('.rcard-thumb .rcard');
  assert.ok(await card.locator('.rcard-title').innerText());
  assert.ok(await card.locator('.rcard-step').count() > 0, 'card lists the recipe steps');
  assert.ok(await card.locator('.rcard-chip').count() > 0, 'card shows paint chips');

  const [png] = await Promise.all([page.waitForEvent('download'), page.locator('#share-card-image').click()]);
  assert.match(png.suggestedFilename(), /^squadbench_.+_card\.png$/);
  const pngBytes = readFileSync(await png.path());
  assert.equal(pngBytes.subarray(1, 4).toString(), 'PNG');

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.locator('#share-card-pdf').click()]);
  assert.match(pdf.suggestedFilename(), /\.pdf$/);
  const pdfBytes = readFileSync(await pdf.path());
  assert.equal(pdfBytes.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdfBytes.subarray(-8).toString().includes('%%EOF'));
  const text = pdfBytes.toString('latin1');
  const xrefPos = Number(/startxref\n(\d+)/.exec(text)[1]);
  assert.equal(text.slice(xrefPos, xrefPos + 4), 'xref', 'startxref points at the xref table');

  await page.screenshot({ path: '/tmp/share-sheet.png' });
  assert.deepEqual(errors, []);
  await context.close();
});
