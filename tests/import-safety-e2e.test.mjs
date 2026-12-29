// Files and links from other people must not run code or contact other sites,
// and photos saved by the app must still come through.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const APP = new URL('../index.html', import.meta.url).href + '?welcome=0';
const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openWithPhotos(urls, input) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const outside = [];
  context.on('request', r => { if (/^https?:/.test(r.url())) outside.push(r.url()); });
  await context.route(/^https?:/, r => r.abort());
  await page.goto(APP);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const file = {
    schemaVersion: 2, folders: [{ id: 'f1', name: 'Army' }], paints: [], recipes: [],
    jobs: [{ id: 'j1', title: 'Shared task', folderId: 'f1', photos: urls.map((dataUrl, i) => ({ id: `ph${i}`, label: 'wip', dataUrl })) }]
  };
  await page.click('#btn-open-data');
  await page.setInputFiles(input, { name: 'sync.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  if (input === '#bk-merge-json') await page.locator('#modal-panel .btn-primary').last().click();
  await page.locator('[data-open-job="j1"]').first().click();
  await page.locator('[data-open-studio-photo]').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(300);
  return { context, page, outside };
}

for (const input of ['#bk-replace-json', '#bk-merge-json']) {
  test(`a photo in an imported file cannot run code or load from another site (${input})`, async () => {
    const { context, page, outside } = await openWithPhotos([
      '"><img src=x onerror="window.__ran = true">',
      PHOTO + '"><img src=x onerror="window.__ran = true">',
      'https://example.com/track.png',
      PHOTO
    ], input);
    assert.equal(await page.evaluate(() => window.__ran), undefined);
    assert.deepEqual(outside, []);
    assert.equal(await page.locator(`img[data-open-studio-photo="ph3"]`).getAttribute('src'), PHOTO);
    await context.close();
  });
}

for (const input of ['#bk-replace-json', '#bk-merge-json']) {
  test(`an imported journal entry cannot run code or load from another site (${input})`, async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const outside = [];
    context.on('request', r => { if (/^https?:/.test(r.url())) outside.push(r.url()); });
    await context.route(/^https?:/, r => r.abort());
    await page.goto(APP);
    await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
    const bad = '"><img src=x onerror="window.__ran = true">';
    const file = {
      schemaVersion: 2, folders: [{ id: 'f1', name: 'Army' }], paints: [], recipes: [], jobs: [],
      journal: [{
        id: bad, title: bad, date: bad, jobId: bad, recipeId: bad, modelCount: bad, notes: bad,
        photos: [{ id: bad, dataUrl: 'https://example.com/track.png' }, { id: 'ph1', dataUrl: PHOTO }],
        steps: [{ id: bad, partName: bad, technique: bad, medium: bad, note: bad, models: bad, minutes: bad, paints: [{ paintId: bad, parts: bad }] }]
      }]
    };
    await page.click('#btn-open-data');
    await page.setInputFiles(input, { name: 'sync.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    if (input === '#bk-merge-json') await page.locator('#modal-panel .btn-primary').last().click();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__ran), undefined);
    assert.deepEqual(outside, []);
    await context.close();
  });
}

for (const input of ['#bk-replace-json', '#bk-merge-json']) {
  test(`imported parts and steps on a time log cannot run code (${input})`, async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(APP);
    await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
    const bad = '"><img src=x onerror="window.__ran = true">';
    const file = {
      schemaVersion: 2, folders: [{ id: 'f1', name: 'Army' }], paints: [], recipes: [],
      jobs: [{ id: 'j1', title: 'Shared task', folderId: 'f1', timeLogs: [{ id: 't1', minutes: 5, source: 'manual', parts: [{ key: bad, name: bad }], steps: [{ key: bad, part: bad, label: bad, technique: bad }] }] }]
    };
    await page.click('#btn-open-data');
    await page.setInputFiles(input, { name: 'sync.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    if (input === '#bk-merge-json') await page.locator('#modal-panel .btn-primary').last().click();
    await page.locator('[data-open-job="j1"]').first().click();
    await page.locator('[data-jm-tab="time"]').click();
    await page.locator('.jm-log-steps').waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__ran), undefined);
    await context.close();
  });
}
