// The sample data covers more than one game, and every unit in it is usable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INDEX_HTML } from './load-engine.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const testHtml = join(mkdtempSync(join(tmpdir(), 'squadbench-games-')), 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));

test('sample armies for other games have folders, catalog paints and no duplicate paints', async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(testHtml).href + '?welcome=0');
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  const found = await page.evaluate(() => {
    const { folders, jobs, recipes, paints } = window.__modules['src/state/store.js'].store.state;
    const { MASTER_PAINTS } = window.__modules['src/data/masterPaints.js'];
    const { paintKey } = window.__modules['src/utils/paintKey.js'];
    const catalog = new Set(MASTER_PAINTS.map(paintKey));
    const owned = new Set(paints.map(p => p.id));
    return {
      games: [...new Set(folders.map(f => f.name.split(' / ')[0]))],
      emptyFolders: folders.filter(f => f.name.includes(' / ') && !jobs.some(j => j.folderId === f.id)).map(f => f.name),
      unknownPaints: paints.filter(p => !catalog.has(paintKey(p))).map(p => p.name),
      doubled: paints.length - new Set(paints.map(paintKey)).size,
      brokenSteps: recipes.flatMap(r => r.sections.flatMap(s => s.steps)).filter(s => s.components.some(c => !owned.has(c.paintId))).length
    };
  });
  for (const game of ['40K', 'Star Wars', 'Bolt Action', 'Trench Crusade']) assert.ok(found.games.includes(game), game);
  assert.deepEqual(found.emptyFolders, []);
  assert.deepEqual(found.unknownPaints, []);
  assert.equal(found.doubled, 0);
  assert.equal(found.brokenSteps, 0);
  assert.deepEqual(errors, []);
  await browser.close();
});
