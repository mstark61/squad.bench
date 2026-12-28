// Home: what to paint next, the queue beside it, and starting from a task.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const APP = new URL('../index.html', import.meta.url).href + '?welcome=0';

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(opts = {}) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return { page, errors };
}
const upNext = page => page.locator('.upnext-title').textContent();
const queue = page => page.$$eval('.home-queue .hq-main .task-name', els => els.map(e => e.textContent.trim()));

test('Later moves the up next task to the end of the queue, and undo brings it back', async () => {
  const { page, errors } = await openApp();
  const before = await queue(page);
  assert.ok(before.length > 1);
  assert.equal(await upNext(page), before[0]);
  await page.click('[data-paint-later]');
  await page.waitForFunction(t => document.querySelector('.upnext-title').textContent !== t, before[0]);
  assert.deepEqual(await queue(page), [...before.slice(1), before[0]]);
  await page.locator('.toast-undo-btn').last().click();
  await page.waitForFunction(t => document.querySelector('.upnext-title').textContent === t, before[0]);
  assert.deepEqual(await queue(page), before);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('the queue can be reordered from the keyboard', async () => {
  const { page } = await openApp();
  const before = await queue(page);
  await page.locator('[data-queue-grip]').nth(1).focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(t => document.querySelector('.upnext-title').textContent === t, before[1]);
  assert.deepEqual((await queue(page)).slice(0, 2), [before[1], before[0]]);
  await page.context().close();
});

test('Start painting runs the timer and opens the desk, from Home and from a task', async () => {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const { page, errors } = await openApp({ viewport });
    const title = await upNext(page);
    await page.click('[data-start-painting]');
    await page.waitForSelector('#desk-live-clock');
    assert.match(await page.textContent('#desk-overlay-root'), new RegExp(title.slice(0, 12)));
    await page.click('#desk-leave');
    await page.waitForSelector('#global-timer-pill:not(.hidden)');
    assert.match(await page.textContent('[data-start-painting]'), /Back to the desk/);

    await page.locator('.upnext-title').click();
    assert.match(await page.textContent('#jm-open-desk'), /Back to the desk/);
    await page.keyboard.press('Escape');

    const other = page.locator('[data-task-row]:not(.done) [data-open-job]', { hasNotText: title }).first();
    const otherTitle = (await other.locator('.task-name').textContent()).trim();
    await other.click();
    await page.click('#jm-open-desk');
    await page.waitForSelector('#desk-live-clock');
    await page.click('#desk-leave');
    await page.waitForFunction(t => document.getElementById('global-timer-label').textContent.includes(t), otherTitle);
    assert.deepEqual(errors, []);
    await page.context().close();
  }
});

test('marking a step done on Home moves to the next step', async () => {
  const { page } = await openApp();
  const step = await page.locator('.upnext').textContent();
  await page.click('[data-home-step-done]');
  await page.waitForFunction(t => document.querySelector('.upnext').textContent !== t, step);
  await page.locator('.toast-undo-btn').last().click();
  await page.waitForFunction(t => document.querySelector('.upnext').textContent === t, step);
  await page.context().close();
});

test('the up next buttons fit inside the bench at iPad and laptop widths', async () => {
  for (const width of [900, 1024, 1180, 1280, 1399, 1400, 1600]) {
    const { page } = await openApp({ viewport: { width, height: 820 } });
    const fits = () => page.$eval('.home-bench', el => el.scrollWidth <= el.clientWidth);
    assert.ok(await fits(), `buttons are cut off at ${width}px`);
    assert.ok(await page.locator('[data-paint-later]').isVisible());
    await page.click('[data-start-painting]');
    await page.click('#desk-leave');
    await page.waitForSelector('#global-timer-pill:not(.hidden)');
    assert.ok(await fits(), `buttons are cut off at ${width}px while painting`);
    await page.context().close();
  }
});

test('Studio Table: unified Goals, army progress pills, mini ribbons, quick-paint and Start a run', async () => {
  const { page, errors } = await openApp();
  // Goals is unified in the Home tabs on desktop (no duplicate header button).
  assert.equal(await page.locator('#btn-goals').count(), 0);
  await page.locator('[data-home-sub="goals"]').click();
  await page.waitForSelector('.goals-wrap');
  await page.locator('[data-home-sub="jobs"]').click();
  await page.waitForSelector('.task-grid');

  // Start painting is the one solid primary action on Home when Up next has a task.
  assert.ok(await page.locator('#btn-new-job.btn-secondary').isVisible());
  assert.equal(await page.locator('#view-catalog .btn-primary:visible').count(), 1);

  // Army progress pills show done/total counts and filter the grid.
  const pills = page.locator('.army-strip .army-pill');
  assert.ok(await pills.count() > 2);
  assert.match(await pills.first().textContent(), /All folders[\s\S]*\d+\/\d+ done/);
  await pills.nth(1).click();
  assert.equal(await pills.nth(1).getAttribute('aria-pressed'), 'true');
  await pills.first().click();

  // Squad cards show mini recipe ribbons and 1-tap Paint button.
  assert.ok(await page.locator('.task-row .task-ribbon .ribbon.thin').count() > 0);
  await page.locator('[data-quick-paint]').first().click();
  await page.waitForSelector('#desk-live-clock');
  await page.click('#desk-leave');

  // Task drawer replaces duplicate Start painting with Start a run -> opens Session Paint Table.
  await page.locator('.upnext-title').click();
  await page.waitForSelector('#jm-plan-session');
  assert.match(await page.textContent('#jm-plan-session'), /Start a run/);
  await page.click('#jm-plan-session');
  await page.waitForSelector('#view-plan .ss-run-slab');

  assert.deepEqual(errors, []);
  await page.context().close();
});

