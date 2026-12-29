// Export record on a task: one file with the task, its recipes and paints, and no photos.
// Run: cd tests && node --test task-record-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('the exported record holds the task and its paints, without photos', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // The same app, with its modules reachable from the test.
  const copy = join(mkdtempSync(join(tmpdir(), 'sb-')), 'app.html');
  writeFileSync(copy, readFileSync(INDEX_HTML, 'utf8').replace('const __modules = Object.create(null);', 'const __modules = window.__m = Object.create(null);'));
  await page.goto(pathToFileURL(copy).href);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('[data-open-job]').first().click();

  await page.locator('[data-jm-tab="photos"]').click();
  await page.setInputFiles('#jm-photo-input', { name: 'a.png', mimeType: 'image/png', buffer: PHOTO });
  await page.waitForSelector('[data-open-studio-photo]');

  // A recipe built from a photo carries a thumbnail; the file must not.
  await page.evaluate(() => {
    const { store } = window.__m['src/state/store.js'];
    const job = store.state.jobs[0];
    const recipe = store.state.recipes.find(r => r.id === job.appliedRecipeIds[0]);
    recipe.source = { type: 'photo', thumb: 'data:image/png;base64,AAAA', photoId: 'ph_x' };
  });
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#jm-export-record')]);
  assert.match(file.suggestedFilename(), /^squadbench_.+_record\.json$/);
  const raw = readFileSync(await file.path(), 'utf8');
  assert.ok(!raw.includes('data:image/'), 'no photo data in the file');
  const data = JSON.parse(raw);
  assert.equal(data.task.photos, undefined);
  assert.ok(data.task.title && data.recipes.length && data.folder);
  const ids = new Set(data.paints.map(p => p.id));
  const used = data.recipes.flatMap(r => r.sections.flatMap(sec => sec.steps.flatMap(st => (st.components || []).map(c => c.paintId))));
  assert.ok(used.length && used.every(id => ids.has(id)), 'every paint in the steps comes with the file');
  assert.deepEqual(errors, []);
  await context.close();
});
