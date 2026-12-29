// The task's Photos tab: progress photos carry a Part and notes.
// Run: cd tests && node --test task-photos-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openPhotos(page) {
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('[data-open-job]').first().click();
  await page.locator('[data-jm-tab="photos"]').click();
}

test('a progress photo keeps its part and notes; other labels have no part', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(INDEX_HTML).href);
  await openPhotos(page);

  assert.deepEqual(await page.locator('#jm-photo-label option').allTextContents(), ['Progress', 'Finished', 'Reference / box art']);
  const parts = await page.locator('#jm-photo-part option').allTextContents();
  assert.ok(parts.length > 1, `the task's parts are listed: ${parts}`);
  await page.selectOption('#jm-photo-part', parts[1]);
  await page.setInputFiles('#jm-photo-input', { name: 'a.png', mimeType: 'image/png', buffer: PHOTO });
  await page.waitForSelector('[data-photo-note]');
  assert.equal(await page.locator('[data-photo-part]').inputValue(), parts[1]);

  await page.fill('[data-photo-note]', 'Two thin coats');
  await page.locator('[data-photo-note]').blur();
  await page.waitForTimeout(400);
  await page.reload();
  await openPhotos(page);
  assert.equal(await page.locator('[data-photo-note]').inputValue(), 'Two thin coats');
  assert.equal(await page.locator('[data-photo-part]').inputValue(), parts[1]);

  // Finished photos have no Part box; switching back brings the saved part with it.
  await page.selectOption('[data-photo-label]', 'finished');
  await page.locator('[data-photo-part]').waitFor({ state: 'detached' });
  await page.selectOption('[data-photo-label]', 'wip');
  assert.equal(await page.locator('[data-photo-part]').inputValue(), parts[1]);
  await page.selectOption('#jm-photo-label', 'reference');
  assert.equal(await page.locator('#jm-photo-part').isVisible(), false);

  assert.deepEqual(errors, []);
  await page.close();
});
