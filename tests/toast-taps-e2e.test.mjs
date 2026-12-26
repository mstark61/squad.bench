// A pop-up message must never take a tap meant for the button under it.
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
// Puts the pop-ups right over an element, then taps the middle of it.
async function tapThrough(page, selector) {
  const box = await page.locator(selector).boundingBox();
  await page.evaluate(b => {
    const root = document.getElementById('toast-root');
    root.style.cssText = `left:${b.x}px; top:${b.y}px; right:auto; bottom:auto; width:${b.width}px; height:${b.height}px;`;
  }, box);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test('an achievement pop-up over Save does not steal the tap', async () => {
  const page = await openApp();
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-preset-recipes');
  await page.click('[data-convert-preset="pre_blood_angels"]');
  await page.fill('#cv-name', 'Kept recipe');
  await page.locator('#cv-save').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('.ach-toast').count(), 1, 'the pop-up is still showing');
  await tapThrough(page, '#cv-save');
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.recipes.some(r => r.name === 'Kept recipe'));
  await page.context().close();
});

test('with nothing open, tapping an achievement pop-up shows Achievements', async () => {
  const page = await openApp();
  await page.click('.ach-toast');
  await page.waitForFunction(() => document.getElementById('modal-title').textContent === 'Achievements');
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
