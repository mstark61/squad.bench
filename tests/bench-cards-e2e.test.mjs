// Tasks: the goal cards that take turns with Continue painting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const SOURCE = new URL('../index.html', import.meta.url);
const SAMPLE = SOURCE.href + '?welcome=0';
// Most of these start without the sample goals and add their own.
const copy = join(mkdtempSync(join(tmpdir(), 'squadbench-cards-')), 'index.html');
writeFileSync(copy, readFileSync(SOURCE, 'utf8').replace('    goals,\n    shoppingExtras', '    shoppingExtras'));
const APP = pathToFileURL(copy).href + '?welcome=0';

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(opts = {}, url = APP) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...opts });
  const page = await context.newPage();
  await page.clock.install();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return { page, errors };
}

async function addGoal(page, name) {
  await page.click('[data-home-sub="goals"]');
  await page.locator('[data-goal-new]').first().click();
  await page.fill('#g-name', name);
  await page.click('[data-gtype="count"]');
  await page.click('[data-gsave]');
  await page.click('[data-home-sub="jobs"]');
}

const shown = page => page.$eval('.bench-slide.is-on:not(.is-moving) .resume-title', e => e.textContent);
const height = page => page.$eval('.bench-view', e => e.getBoundingClientRect().height);
// Past one rest and the slide after it.
const turn = page => page.clock.runFor(6900);

test('the sample data comes with goals to slide through', async () => {
  const { page, errors } = await openApp({}, SAMPLE);
  assert.equal(await page.locator('.goal-slide').count(), 3);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('with no goals there is only Continue painting', async () => {
  const { page, errors } = await openApp();
  assert.equal(await page.locator('.bench-cards').count(), 0);
  assert.equal(await page.locator('[data-start-painting]').count(), 1);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('the cards take turns and loop, at one height', async () => {
  const { page, errors } = await openApp();
  await addGoal(page, 'Finish the squad');
  await addGoal(page, 'A very long goal name that would never fit on one line of a phone screen');
  await page.locator('#view-title, body').first().click({ position: { x: 2, y: 2 } });
  await page.evaluate(() => document.activeElement.blur());
  const first = await shown(page);
  const h = await height(page);
  const seen = [first];
  for (let i = 0; i < 3; i++) { await turn(page); seen.push(await shown(page)); assert.equal(await height(page), h); }
  assert.equal(new Set(seen.slice(0, 3)).size, 3);
  assert.equal(seen[3], first, 'the last card is followed by the first');
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('pause, a dot, a swipe and an open goal', async () => {
  const { page, errors } = await openApp();
  await addGoal(page, 'Finish the squad');
  const first = await shown(page);
  await page.click('[data-bench-pause]');
  await page.evaluate(() => document.activeElement.blur());
  await turn(page);
  assert.equal(await shown(page), first, 'paused cards hold still');

  await page.locator('[data-bench-dot]').nth(1).click();
  await page.clock.runFor(700);
  assert.equal(await shown(page), 'Finish the squad');

  const box = await page.locator('.bench-view').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: box.y + 30 }] });
  for (const [from, to, want] of [[300, 80, first], [80, 300, 'Finish the squad']]) {
    await touch('touchStart', from);
    for (let i = 1; i <= 6; i++) await touch('touchMove', from + (to - from) * i / 6);
    await touch('touchEnd');
    await page.clock.runFor(700);
    assert.equal(await shown(page), want);
  }
  assert.equal(await page.locator('#modal-root.hidden').count(), 1, 'a swipe is not a tap');

  await page.locator('.bench-slide.is-on .btn[data-bench-goal]').click();
  assert.equal((await page.textContent('#modal-title')).trim(), 'Finish the squad');
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('reduced motion: nothing moves on its own', async () => {
  const { page } = await openApp({ reducedMotion: 'reduce' });
  await addGoal(page, 'Finish the squad');
  await page.evaluate(() => document.activeElement.blur());
  const first = await shown(page);
  await turn(page);
  await turn(page);
  assert.equal(await shown(page), first);
  assert.equal(await page.locator('[data-bench-pause]').isVisible(), false);
  await page.context().close();
});
