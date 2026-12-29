// Undo lives in the header (and on the painting screen), keeps the last three
// actions, and replaces pop-up messages: only errors and results with nothing
// else to show for them appear, as a line inside the screen.
// Run: cd tests && node --test undo-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const dir = mkdtempSync(join(tmpdir(), 'squadbench-undo-'));
const file = join(dir, 'index.html');
writeFileSync(file, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openApp(viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(file).href + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return { context, page, errors };
}

const state = page => page.evaluate(() => window.__modules['src/state/store.js'].store.state);
const jobTitles = async page => (await state(page)).jobs.map(j => j.title);
const doneSteps = async page => (await state(page)).jobs.map(j => [j.id, [...(j.completedSteps || [])].sort()]);
const undoBtn = page => page.locator('#btn-undo');
const popups = page => page.locator('.notice, #toast-root, .toast-item, .ach-toast');
const modalHidden = page => page.evaluate(() => document.getElementById('modal-root').classList.contains('hidden'));

// Delete a task the way a person does: open it, Delete, confirm.
async function deleteTask(page, index = 0) {
  await page.locator('[data-task-row] [data-open-job]').nth(index).click();
  const title = await page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    return store.state.jobs.find(j => j.id === store.activeJobId).title;
  });
  await page.click('[data-jm-tab="details"]');
  await page.click('#jm-delete-job');
  await page.click('#cfm-ok-btn');
  await page.waitForFunction(t => !window.__modules['src/state/store.js'].store.state.jobs.some(j => j.title === t), title);
  return title;
}

test('a step done and an achievement unlock raise no pop-ups', async () => {
  const { context, page, errors } = await openApp();
  const steps = await doneSteps(page);
  await page.click('[data-home-step-done]');
  await page.waitForFunction(() => !document.querySelector('#btn-undo').disabled);
  assert.notDeepEqual(await doneSteps(page), steps);
  assert.equal(await popups(page).count(), 0);

  const had = (await state(page)).achievements.length;
  await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const { MASTER_PAINTS } = window.__modules['src/data/masterPaints.js'];
    // Enough to pass the next rack milestone above what the sample data already holds
    for (let i = 0; i < 200; i++) store.state.paints.push({ ...MASTER_PAINTS[i * 10], id: `t${i}`, stock: 'in_stock' });
    await store.persist();
    store.notify();
  });
  await page.waitForFunction(n => window.__modules['src/state/store.js'].store.state.achievements.length > n, had);
  await page.waitForTimeout(500);
  assert.equal(await popups(page).count(), 0);
  assert.ok(await modalHidden(page), 'no window opened by itself');
  assert.deepEqual(errors, []);
  await context.close();
});

test('undo is disabled with nothing to undo, and keeps only the last three actions', async () => {
  const { context, page, errors } = await openApp();
  assert.ok(await undoBtn(page).isDisabled());
  assert.equal(await undoBtn(page).getAttribute('title'), 'Nothing to undo');

  const original = (await jobTitles(page))[0];
  for (const n of [1, 2, 3, 4]) {
    await page.keyboard.press('Shift'); // a key press marks the start of a new action
    await page.evaluate(async n => {
      const { store } = window.__modules['src/state/store.js'];
      store.state.jobs[0].title = `Name ${n}`;
      await store.persist();
      store.notify();
    }, n);
  }
  assert.equal(await undoBtn(page).locator('.undo-count').textContent(), '3');
  for (const n of [3, 2, 1]) {
    await undoBtn(page).click();
    await page.waitForFunction(t => window.__modules['src/state/store.js'].store.state.jobs[0].title === t, `Name ${n}`);
  }
  await page.waitForFunction(() => document.querySelector('#btn-undo').disabled);
  assert.notEqual((await jobTitles(page))[0], original, 'the fourth step back is gone');
  assert.deepEqual(errors, []);
  await context.close();
});

test('undo restores a deleted task, and the undone delete survives a reload', async () => {
  const { context, page, errors } = await openApp();
  const before = await jobTitles(page);
  const victim = await deleteTask(page);
  assert.equal(await undoBtn(page).getAttribute('title'), `Undo: Deleted ${victim}`);
  await undoBtn(page).click();
  await page.waitForFunction(t => window.__modules['src/state/store.js'].store.state.jobs.some(j => j.title === t), victim);
  assert.deepEqual(await jobTitles(page), before);

  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  assert.deepEqual(await jobTitles(page), before);
  assert.deepEqual(errors, []);
  await context.close();
});

test('undo takes back a step done from Tasks and from the painting screen', async () => {
  const { context, page, errors } = await openApp();
  const before = await doneSteps(page);
  const upNext = await page.locator('[data-resume]').textContent();

  await page.click('[data-home-step-done]');
  await page.waitForFunction(t => document.querySelector('[data-resume]').textContent !== t, upNext);
  assert.notDeepEqual(await doneSteps(page), before);
  await undoBtn(page).click();
  await page.waitForFunction(t => document.querySelector('[data-resume]').textContent === t, upNext);
  assert.deepEqual(await doneSteps(page), before);

  // With no timer running, the painting screen has its own Undo.
  await page.keyboard.press('d');
  await page.click('#desk-check-step');
  await page.waitForFunction(() => document.querySelector('#desk-overlay-root [data-undo]')?.disabled === false);
  assert.notDeepEqual(await doneSteps(page), before);
  await page.locator('#desk-overlay-root [data-undo]').click();
  await page.waitForFunction(() => document.querySelector('#desk-overlay-root [data-undo]')?.disabled === true);
  assert.deepEqual(await doneSteps(page), before);

  // While the timer runs or is paused, Pause and End sit together.
  await page.click('#desk-timer-start');
  await page.locator('#desk-timer-pause').waitFor();
  const afterTimer = () => page.evaluate(() => document.querySelector('#desk-rec-box [id^="desk-timer-"]').nextElementSibling.id);
  assert.equal(await page.locator('#desk-overlay-root [data-undo]').count(), 0);
  assert.equal(await afterTimer(), 'desk-end-btn');
  await page.click('#desk-timer-pause');
  await page.locator('#desk-timer-resume').waitFor();
  assert.equal(await page.locator('#desk-overlay-root [data-undo]').count(), 0);
  assert.equal(await afterTimer(), 'desk-end-btn');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a timer started after an action keeps running when that action is undone', async () => {
  const { context, page, errors } = await openApp();
  const before = await jobTitles(page);
  const victim = await deleteTask(page, 1);

  await page.click('[data-start-painting]');
  await page.click('#desk-leave');
  await page.waitForSelector('#global-timer-pill:not(.hidden)');
  const timer = (await state(page)).activeTimer;
  assert.ok(timer);
  assert.equal(await undoBtn(page).getAttribute('title'), `Undo: Deleted ${victim}`, 'starting the timer is not a step to undo');

  await undoBtn(page).click();
  await page.waitForFunction(t => window.__modules['src/state/store.js'].store.state.jobs.some(j => j.title === t), victim);
  assert.deepEqual(await jobTitles(page), before);
  assert.deepEqual((await state(page)).activeTimer, timer);
  assert.ok(await page.locator('#global-timer-pill:not(.hidden)').isVisible());
  assert.deepEqual(errors, []);
  await context.close();
});

// Buttons outside the message that it sits on top of
const coveredButtons = (page, scope) => page.evaluate(scope => {
  const note = document.querySelector(`${scope} .notice`).getBoundingClientRect();
  return [...document.querySelectorAll('button')].filter(b => {
    if (b.closest('.notice') || !b.checkVisibility()) return false;
    const r = b.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const overlaps = r.width && r.left < note.right && r.right > note.left && r.top < note.bottom && r.bottom > note.top;
    // Behind an open window the page's own buttons are out of reach anyway
    const behind = scope === '#modal-notice' && !b.closest('#modal-panel');
    return !behind && (overlaps || Boolean(document.elementFromPoint(x, y)?.closest('.notice')));
  }).map(b => b.id || b.textContent.trim());
}, scope);

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
  test(`errors show inline and cover no buttons (${viewport.width}px)`, async () => {
    const { context, page, errors } = await openApp(viewport);

    // In a window: a file that is not a backup
    const junk = join(dir, 'notes.json');
    writeFileSync(junk, 'not json');
    await page.click('#btn-open-data');
    await page.setInputFiles('#bk-merge-json', junk);
    await page.waitForSelector('#modal-notice .notice-error[role="alert"]');
    assert.match(await page.textContent('#modal-notice'), /Could not parse backup JSON file/);
    assert.deepEqual(await coveredButtons(page, '#modal-notice'), []);
    await page.click('#modal-close');
    assert.equal(await page.locator('.notice').count(), 0, 'it leaves with the window');

    // On the page: a broken share link
    await page.goto('about:blank');
    await page.goto(pathToFileURL(file).href + '?welcome=0#recipe=broken');
    await page.waitForSelector('#app-notice .notice-error');
    assert.match(await page.textContent('#app-notice'), /Could not read shared recipe link/);
    assert.deepEqual(await coveredButtons(page, '#app-notice'), []);
    await page.locator('#app-notice').getByRole('button', { name: 'Dismiss' }).click();
    assert.equal(await page.locator('.notice').count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  });
}
