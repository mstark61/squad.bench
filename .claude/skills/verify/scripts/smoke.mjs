// Opens Squad Bench at iPhone, iPad and laptop sizes, visits every tab, and
// checks the two product promises: it works offline, and data stays on the device.
//   node .claude/skills/verify/scripts/smoke.mjs [output folder]
// Needs Playwright in tests/node_modules (see SKILL.md). Exits 1 on any problem.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const { chromium } = createRequire(join(ROOT, 'tests', 'package.json'))('playwright');
const OUT = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(tmpdir(), 'squadbench-verify-'));
mkdirSync(OUT, { recursive: true });

const touch = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const DEVICES = {
  'iphone': { viewport: { width: 390, height: 844 }, ...touch },
  'ipad-portrait': { viewport: { width: 820, height: 1180 }, ...touch },
  'ipad-landscape': { viewport: { width: 1180, height: 820 }, ...touch },
  'laptop': { viewport: { width: 1280, height: 900 } }
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// A real http server, because service workers don't run on file:// pages.
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(ROOT, path.endsWith('/') ? path + 'index.html' : path));
  try {
    if (!file.startsWith(normalize(ROOT + sep)) || !statSync(file).isFile()) throw new Error('missing');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const APP = `${ORIGIN}/?welcome=0`;

// Runs in the page. Finds content too wide for the screen, or for a tall
// scrolling panel. Short sideways scrollers, such as filter chips, are fine.
function sideways(screenWidth) {
  const found = [];
  const extra = document.documentElement.scrollWidth - screenWidth;
  if (extra > 1) found.push(`the page is ${extra}px too wide`);
  for (const el of document.querySelectorAll('body *')) {
    if (el.clientHeight < 200 || el.scrollWidth <= el.clientWidth + 1) continue;
    if (!/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
    found.push(`"${el.id || el.className}" cuts off ${el.scrollWidth - el.clientWidth}px on the right`);
  }
  return found;
}

const problems = [];
const booted = page => page.waitForFunction(() => window.__SQUADBENCH_BOOTED, null, { timeout: 15000 });
const browser = await chromium.launch();
try {
  for (const [name, options] of Object.entries(DEVICES)) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const say = text => problems.push(`${name}: ${text}`);
    page.on('pageerror', e => say(`page error: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') say(`console error: ${m.text()}`); });
    context.on('request', r => {
      if (/^(https?|wss?):/.test(r.url()) && new URL(r.url()).origin !== ORIGIN) say(`contacted another site: ${r.method()} ${r.url()}`);
    });

    page.setDefaultTimeout(8000);
    await page.goto(APP);
    await booted(page);
    const look = async (label) => {
      for (const text of await page.evaluate(sideways, options.viewport.width)) say(`${label}: ${text}`);
      await page.screenshot({ path: join(OUT, `${name}-${label}.png`) });
    };
    const tabs = await page.$$eval('[data-nav-tab]', els => [...new Set(els.map(e => e.dataset.navTab))]);
    if (!tabs.length) say('found no tabs');
    for (const tab of tabs) {
      try {
        await page.locator(`[data-nav-tab="${tab}"]:visible`).first().click();
        await page.locator(`#view-${tab}`).waitFor({ state: 'visible' });
      } catch (e) {
        say(`the ${tab} tab did not open (${e.message.split('\n')[0]})`);
      }
      await look(tab);
    }
    // Session is a button of its own, not a tab.
    try {
      await page.locator('[id^="btn-open-desk"]:visible').first().click();
      await page.locator('#desk-overlay-root:not(.hidden), #modal-root:not(.hidden), #view-plan:not(.hidden)').first().waitFor({ state: 'visible' });
    } catch (e) {
      say(`Session did not open (${e.message.split('\n')[0]})`);
    }
    await look('session');

    // Offline: once the service worker controls the page, a reload must still open the app.
    if (name === 'iphone') {
      await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15000 })
        .catch(() => say('the service worker never took control'));
      await page.reload();
      await booted(page);
      await context.setOffline(true);
      await page.reload().catch(e => say(`offline reload failed: ${e.message.split('\n')[0]}`));
      await booted(page).catch(() => say('the app does not start offline'));
      await page.screenshot({ path: join(OUT, 'iphone-offline.png') });
    }
    console.log(`checked ${name}: ${[...tabs, 'session'].join(', ')}`);
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

console.log(`screenshots: ${OUT}`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ${[...new Set(problems)].join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log('no problems found');
}
