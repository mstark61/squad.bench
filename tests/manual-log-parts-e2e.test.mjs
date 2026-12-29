// Parts and steps on time added by hand.
// Run: cd tests && node --test manual-log-parts-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

test('a part labels the time, ticked steps are also checked off, and both can be changed', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(INDEX_HTML).href + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('[data-open-job]').first().click();
  const checked = () => page.locator('[data-toggle-step-check]:checked').count();
  const before = await checked();
  await page.locator('[data-jm-tab="time"]').click();

  const form = page.locator('#jm-manual-time-form');
  await form.locator('summary').click();
  const part = form.locator('.jm-pick-part').first();
  const partName = (await part.innerText()).trim();
  await part.click();
  await form.locator('[name="minutes"]').fill('25');
  await form.locator('button[type="submit"]').click();
  const row = page.locator('.jm-log').first();
  assert.equal(await row.locator('.jm-log-steps').innerText(), partName);
  assert.equal(await checked(), before, 'a part alone checks nothing off');

  await row.locator('[data-log-steps]').click();
  const edit = page.locator('.jm-pick-edit');
  assert.ok(await edit.locator('.jm-pick-part input').first().isChecked());
  const step = edit.locator('[name="step"]:not(:checked)').last();
  const key = await step.getAttribute('value');
  await step.check();
  await edit.locator('button[type="submit"]').click();
  await page.locator(`[data-toggle-step-check="${key}"]:checked`).waitFor({ state: "attached" });
  assert.match(await page.locator('.jm-log-steps').first().innerText(), /: /);

  await page.reload();
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  await page.locator('[data-open-job]').first().click();
  await page.locator('[data-jm-tab="time"]').click();
  assert.ok((await page.locator('.jm-log-steps').first().innerText()).includes(partName));
  assert.deepEqual(errors, []);
  await context.close();
});
