// Home: the Continue painting card, the task order, and starting from a task.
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
const cardTitle = page => page.locator('[data-resume] .resume-title').textContent();
const listed = page => page.$$eval('[data-task-row] .task-name', els => els.map(e => e.textContent.trim()));

test('tasks are listed by last painted, then newest, with finished ones last', async () => {
  const { page, errors } = await openApp();
  // Paint the task at the bottom of the unfinished ones: it moves to the top and onto the card.
  const open = page.locator('[data-task-row]:not(.done)');
  const last = (await open.last().locator('.task-name').textContent()).trim();
  assert.notEqual((await listed(page))[0], last);
  await open.last().locator('[data-open-job]').click();
  await page.click('#jm-open-desk');
  await page.click('#desk-leave');
  await page.waitForFunction(t => document.querySelector('[data-resume] .resume-title').textContent === t, last);
  assert.equal((await listed(page))[0], last);
  const done = await page.$$eval('[data-task-row]', els => els.map(e => e.classList.contains('done')));
  assert.deepEqual(done, [...done].sort(), 'finished tasks come last');
  assert.equal(await cardTitle(page), last);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('there is no queue, and only the header + button is filled with the accent', async () => {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const { page } = await openApp({ viewport });
    assert.doesNotMatch(await page.locator('body').innerText(), /queue|up next/i);
    const colors = await page.evaluate(() => {
      const bg = sel => getComputedStyle(document.querySelector(sel)).backgroundColor;
      return { add: bg('#btn-new-job'), start: bg('[data-start-painting]') };
    });
    assert.notEqual(colors.add, colors.start);
    await page.context().close();
  }
});

test('Start painting runs the timer and opens the desk, from Home and from a task', async () => {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const { page, errors } = await openApp({ viewport });
    const title = await cardTitle(page);
    await page.click('[data-start-painting]');
    await page.waitForSelector('#desk-live-clock');
    assert.match(await page.textContent('#desk-overlay-root'), new RegExp(title.slice(0, 12)));
    await page.click('#desk-leave');
    await page.waitForSelector('#global-timer-pill:not(.hidden)');
    assert.match(await page.textContent('[data-start-painting]'), /Back to the desk/);

    await page.locator('[data-resume] .resume-title').click();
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
  const step = await page.locator('[data-resume]').textContent();
  await page.click('[data-home-step-done]');
  await page.waitForFunction(t => document.querySelector('[data-resume]').textContent !== t, step);
  await page.locator('#btn-undo').click();
  await page.waitForFunction(t => document.querySelector('[data-resume]').textContent === t, step);
  await page.context().close();
});

test('the Continue painting buttons fit inside the bench at iPad and laptop widths', async () => {
  for (const width of [900, 1024, 1180, 1280, 1399, 1400, 1600]) {
    const { page } = await openApp({ viewport: { width, height: 820 } });
    const fits = () => page.$eval('.home-bench', el => el.scrollWidth <= el.clientWidth);
    assert.ok(await fits(), `buttons are cut off at ${width}px`);
    await page.click('[data-start-painting]');
    await page.click('#desk-leave');
    await page.waitForSelector('#global-timer-pill:not(.hidden)');
    assert.ok(await fits(), `buttons are cut off at ${width}px while painting`);
    await page.context().close();
  }
});

test('the header timer has one Session button that goes back to the painting screen', async () => {
  const { page, errors } = await openApp({ viewport: { width: 390, height: 844 } });
  await page.click('[data-start-painting]');
  await page.click('#desk-leave');
  const buttons = page.locator('#global-timer-pill button');
  await buttons.first().waitFor();
  assert.deepEqual(await buttons.allTextContents(), ['Session']);
  await buttons.click();
  await page.waitForSelector('#desk-live-clock');
  // Logging the time is done from there
  await page.click('#desk-end-btn');
  await page.click('#desk-end-save');
  await page.waitForSelector('#global-timer-pill', { state: 'hidden' });
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('a task has one Start painting button, and it uses the Session alarm', async () => {
  const { page, errors } = await openApp({ viewport: { width: 390, height: 844 } });
  await page.locator('#btn-open-desk-mobile').click();
  await page.locator('[data-ss-limit="30"]').click();
  await page.locator('[data-nav-tab="catalog"]:visible').click();
  await page.locator('[data-task-row]:not(.done) [data-open-job]').first().click();
  assert.equal(await page.locator('#modal-body button, dialog button').filter({ hasText: 'Start painting' }).count(), 1);
  await page.click('#jm-open-desk');
  await page.waitForSelector('#desk-live-clock');
  await page.waitForFunction(() => document.getElementById('desk-overlay-root').textContent.includes('left of 30 min'));
  assert.deepEqual(errors, []);
  await page.context().close();
});
