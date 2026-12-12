// Shared helpers for the Master Catalog in-browser tests
// (master-catalog-e2e.test.mjs and master-catalog-rack-e2e.test.mjs).
// Not a test file itself: run-tests.mjs only picks up *.test.mjs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP_URL = pathToFileURL(INDEX_HTML).href;

let browser;
export async function launch() { browser = await chromium.launch(); }
export async function close() { await browser?.close(); }

export async function openCatalog(viewport) {
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile: viewport.width < 600 });
  // A fake clock that still ticks normally, so tests can skip ahead past toasts
  await context.clock.install();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('[data-nav-tab="paints"]:visible').first().click();
  await page.locator('[data-paint-subtab="master"]').click();
  await page.waitForSelector('#master-grid');
  return { page, errors, context };
}

export const cardCount = page => page.locator('#master-grid > .card').count();

// Scroll to the bottom until the list stops growing.
export async function scrollToEnd(page) {
  let last = -1;
  for (let i = 0; i < 60; i++) {
    const n = await cardCount(page);
    if (n === last) break;
    last = n;
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(150);
  }
  return last;
}

// Pick a + Rack button that sits in the middle of the screen.
export async function midScreenRackButton(page) {
  const id = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#master-grid [data-add-master-rack]')]
      .find(el => { const r = el.getBoundingClientRect(); return r.top > 200 && r.bottom < innerHeight - 120; });
    return b?.dataset.addMasterRack;
  });
  assert.ok(id, 'found a + Rack button on screen');
  return page.locator(`[data-add-master-rack="${id}"]`);
}

// The card around a button, found by its catalog id so it survives the
// button being swapped for a badge.
export async function cardOf(btn) {
  const id = await btn.evaluate(el => el.closest('.card').dataset.scrollAnchor);
  return btn.page().locator(`[data-scroll-anchor="${id}"]`);
}

// Watch for any scroll movement and for the list being rebuilt.
export async function startWatching(page) {
  await page.evaluate(() => {
    window.__jumps = [];
    const y0 = window.scrollY;
    window.addEventListener('scroll', () => { if (Math.abs(window.scrollY - y0) > 1) window.__jumps.push(window.scrollY - y0); });
    window.__grid = document.getElementById('master-grid');
  });
}

