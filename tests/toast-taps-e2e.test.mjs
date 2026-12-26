// Pop-up messages must never cover a window's buttons for long, or take a tap
// meant for the button under them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const file = join(mkdtempSync(join(tmpdir(), 'squadbench-toast-')), 'index.html');
writeFileSync(file, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp() {
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
  await page.goto(pathToFileURL(file).href + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.waitForSelector('.ach-toast');
  return page;
}
const popups = page => page.locator('.ach-toast');

test('an achievement pop-up waits until the open window is closed', async () => {
  const page = await openApp();
  assert.equal(await popups(page).count(), 1, 'the pop-up is showing');
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-preset-recipes');
  assert.equal(await popups(page).count(), 0, 'it steps aside for the window');
  await page.click('[data-convert-preset="pre_blood_angels"]');

  // More unlocks while the window is open wait too, joined into one.
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const { MASTER_PAINTS } = window.__modules['src/data/masterPaints.js'];
    for (let i = 0; i < 60; i++) store.state.paints.push({ ...MASTER_PAINTS[i * 20], id: `t${i}`, stock: 'in_stock' });
    window.__had = store.state.achievements.length;
    await store.persist();
    store.notify();
  });
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.achievements.length > window.__had);
  await page.waitForTimeout(300);
  assert.equal(await popups(page).count(), 0, 'nothing covers the window');

  await page.fill('#cv-name', 'Kept recipe');
  await page.click('#cv-save');
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.recipes.some(r => r.name === 'Kept recipe'));
  await popups(page).waitFor();
  assert.equal(await popups(page).count(), 1, 'one pop-up once the window has closed');
  await page.context().close();
});

test('with nothing open, tapping an achievement pop-up shows Achievements', async () => {
  const page = await openApp();
  await page.click('.ach-toast');
  await page.waitForFunction(() => document.getElementById('modal-title').textContent === 'Achievements');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  assert.equal(await popups(page).count(), 0, 'it does not come back after being opened');
  await page.context().close();
});

test('messages let taps through, but Undo still works', async () => {
  const page = await openApp();
  await page.evaluate(() => {
    const { toast } = window.__modules['src/state/store.js'];
    document.querySelector('.ach-toast')?.remove();
    toast('Removed', 'info', { onUndo: () => { window.__undone = true; } });
  });
  assert.equal(await page.locator('.toast-item').evaluate(el => getComputedStyle(el).pointerEvents), 'none');
  await page.click('.toast-undo-btn');
  assert.equal(await page.evaluate(() => window.__undone), true);
  await page.context().close();
});
