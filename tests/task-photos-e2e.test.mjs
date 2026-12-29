// The task's Photos tab: progress photos carry a Part and notes.
// Run: cd tests && node --test task-photos-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openTab(page) {
  await page.locator('[data-jm-tab="photos"]').click();
}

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

test('notes without a photo, and the exported record of a task', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(INDEX_HTML).href);
  await openPhotos(page);
  const parts = (await page.locator('#jm-photo-part option').allTextContents()).slice(1);

  // Three progress photos of one part, one finished, one reference.
  const add = async (label, part) => {
    await page.selectOption('#jm-photo-label', label);
    if (part) await page.selectOption('#jm-photo-part', part);
    const before = await page.locator('[data-photo-note]').count();
    await page.setInputFiles('#jm-photo-input', { name: 'a.png', mimeType: 'image/png', buffer: PHOTO });
    await page.waitForFunction(n => document.querySelectorAll('[data-photo-note]').length > n, before);
  };
  for (let i = 0; i < 3; i++) await add('wip', parts[0]);
  await add('finished');
  await add('reference');

  await page.click('#jm-add-note');
  await page.fill('[data-note-text]', 'Let the wash settle overnight');
  await page.selectOption('[data-note-part]', parts[0]);
  await page.locator('[data-note-text]').blur();
  await page.waitForTimeout(400);
  await page.reload();
  await openPhotos(page);
  assert.equal(await page.locator('[data-note-text]').inputValue(), 'Let the wash settle overnight');
  assert.equal(await page.locator('[data-note-part]').inputValue(), parts[0]);

  // Export record saves the task with its photos, notes, recipes and paints in one file.
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#jm-export-record')]);
  assert.match(file.suggestedFilename(), /^squadbench_.+_record\.json$/);
  const data = JSON.parse(readFileSync(await file.path(), 'utf8'));
  assert.equal(data.task.photos.length, 5);
  assert.ok(data.task.photos.every(ph => ph.dataUrl.startsWith('data:image/')));
  assert.equal(data.task.recordNotes[0].text, 'Let the wash settle overnight');
  assert.ok(data.recipes.length && data.folder);
  const ids = new Set(data.paints.map(p => p.id));
  const used = data.recipes.flatMap(r => r.sections.flatMap(sec => sec.steps.flatMap(st => (st.components || []).map(c => c.paintId))));
  assert.ok(used.length && used.every(id => ids.has(id)), 'every paint in the steps comes with the file');

  await page.click('[data-del-note]');
  await page.locator('[data-note-text]').waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  await context.close();
});
