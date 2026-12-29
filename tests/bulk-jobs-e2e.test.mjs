// Bulk tasks: Paste / write list of tasks (one per line, one stage for the group),
// CSV export/import with a preview, and jobs no longer carrying a
// Single / Unit / Batch type (the model count says it all).
// Run: cd tests && npm install && npx playwright install chromium && node --test bulk-jobs-e2e.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INDEX_HTML } from './load-engine.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const dir = mkdtempSync(join(tmpdir(), 'squadbench-bulk-'));
const testHtml = join(dir, 'index.html');
writeFileSync(testHtml, readFileSync(INDEX_HTML, 'utf8').replace(
  'const __modules = Object.create(null);',
  'const __modules = Object.create(null); window.__modules = __modules;'
));
const APP_URL = pathToFileURL(testHtml).href;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openApp(opts = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(APP_URL);
  await page.waitForFunction(() => window.__SQUADBENCH_BOOTED);
  return { context, page, errors };
}

test('Paste task list line parser understands counts, points, tags and stage overrides', async () => {
  const { context, page } = await openApp();
  const out = await page.evaluate(() => {
    const { parseMassAddLine } = window.__modules['src/views/bulkJobs.js'];
    return [
      'Intercessors x10, 90pts',
      '5x Hellblasters, #plasma',
      '- Redemptor Dreadnought, Primed',
      'Assault Intercessors (10)',
      'Terminators, 5, 180',
      'Captain\t1\t80 points\tbase color',
      '   '
    ].map(parseMassAddLine);
  });
  assert.deepEqual(out[0], { title: 'Intercessors', modelCount: 10, points: 90, tags: [], status: null, unknown: [] });
  assert.equal(out[1].title, 'Hellblasters');
  assert.equal(out[1].modelCount, 5);
  assert.deepEqual(out[1].tags, ['plasma']);
  assert.equal(out[2].title, 'Redemptor Dreadnought');
  assert.equal(out[2].status, 'ready');
  assert.equal(out[3].modelCount, 10);
  assert.equal(out[3].title, 'Assault Intercessors');
  assert.equal(out[4].modelCount, 5);
  assert.equal(out[4].points, 180);
  assert.equal(out[5].status, 'ready');
  assert.equal(out[5].points, 80);
  assert.equal(out[6], null);
  await context.close();
});

test('Paste task list card previews, adds the group at one stage through the normal save path, and undoes', async () => {
  const { context, page, errors } = await openApp({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const before = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs.length);

  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-mass-add');
  await page.locator('#ma-lines').fill('Intercessors x10, 90pts\nCaptain, 80pts\nRedemptor Dreadnought, Complete\nIntercessor Squad (Alpha)\n\nCaptain');
  await page.locator('#ma-status').selectOption({ label: 'Ready' });
  await page.locator('#ma-tags').fill('crusade, 2027');
  await page.locator('#ma-folder').selectOption('__new__');
  await page.locator('#ma-new-folder').fill('Blood Angels');

  // Preview: the seed already has "Intercessor Squad (Alpha)" and Captain is repeated
  await page.waitForFunction(() => document.querySelector('#ma-submit').textContent.includes('Add 3 tasks'));
  const summary = await page.locator('#ma-preview .bulk-summary').textContent();
  assert.match(summary, /3\s+tasks · 12 models · 170 pts/);
  assert.match(summary, /2 skipped/);

  await page.locator('#ma-submit').click();
  await page.waitForFunction(n => window.__modules['src/state/store.js'].store.state.jobs.length === n + 3, before);
  await page.waitForFunction(() => document.querySelector('#btn-undo').title === 'Undo: Task list (3)');

  const res = await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const { loadPersistedState } = window.__modules['src/db/storage.js'];
    const jobs = store.state.jobs.slice(-3);
    const folder = store.state.folders.find(f => f.name === 'Blood Angels');
    const saved = await loadPersistedState();
    return {
      count: store.state.jobs.length,
      jobs: jobs.map(j => ({ title: j.title, status: j.status, modelCount: j.modelCount, points: j.points, tags: j.tags, folder: j.folderId === folder?.id, completedAt: Boolean(j.completedAt), hasType: 'jobType' in j })),
      savedCount: saved.state.jobs.length,
      stamped: jobs.every(j => store.state.syncMeta && JSON.stringify(store.state.syncMeta).includes(j.id))
    };
  });
  assert.equal(res.count, before + 3);
  assert.equal(res.savedCount, before + 3);
  assert.ok(res.stamped, 'new jobs carry sync stamps');
  assert.deepEqual(res.jobs.map(j => j.title), ['Intercessors', 'Captain', 'Redemptor Dreadnought']);
  assert.deepEqual(res.jobs.map(j => j.status), ['ready', 'ready', 'done']);
  assert.deepEqual(res.jobs.map(j => j.modelCount), [10, 1, 1]);
  assert.ok(res.jobs.every(j => j.folder && !j.hasType));
  assert.deepEqual(res.jobs[0].tags, ['crusade', '2027']);
  assert.equal(res.jobs[2].completedAt, true);

  await page.locator('#btn-undo').click();
  await page.waitForFunction(n => window.__modules['src/state/store.js'].store.state.jobs.length === n, before);
  assert.deepEqual(errors, []);
  await context.close();
});

test('CSV export round-trips quotes and commas, and import previews new vs. updated rows', async () => {
  const { context, page, errors } = await openApp();
  const out = await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const bulk = window.__modules['src/views/bulkJobs.js'];
    const j0 = store.state.jobs[0];
    j0.notes = 'Gold trim, "red" cloak\nsecond line';
    // No recipe and Not Ready, so Ready from the spreadsheet is a real change
    j0.appliedRecipeIds = [];
    j0.status = 'not_ready';
    j0.title = '=Sneaky formula';
    const csv = bulk.jobsToCsv();
    const table = bulk.parseCsv(csv);
    const header = table[0];
    const row0 = table.find(r => r[0] === j0.id);

    // Unchanged file: nothing to import
    const same = bulk.planCsvImport(csv);

    // Edit in a "spreadsheet": change one status by display name, add a new row, add a row for a new folder
    const statusCol = header.indexOf('Status');
    const rows = table.map(r => [...r]);
    rows.find(r => r[0] === j0.id)[statusCol] = 'Edge Highlighting';
    const blank = header.map(() => '');
    const newRow = [...blank]; newRow[header.indexOf('Name')] = 'Sanguinary Guard, Squad 2'; newRow[statusCol] = 'Base Color';
    newRow[header.indexOf('Models')] = '5'; newRow[header.indexOf('Folder')] = 'Blood Angels'; newRow[header.indexOf('Tags')] = 'elite; gold';
    rows.push(newRow);
    const bad = [...blank]; bad[header.indexOf('Name')] = 'Mystery'; bad[statusCol] = 'Sparkly';
    rows.push(bad);
    const esc = v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
    const edited = rows.map(r => r.map(esc).join(',')).join('\n');
    const plan = bulk.planCsvImport(edited);
    const before = store.state.jobs.length;
    const applied = await bulk.applyCsvImport(plan);
    const newJob = store.state.jobs.find(j => j.title === 'Sanguinary Guard, Squad 2');
    return {
      header, row0Title: row0[header.indexOf('Name')], row0Notes: row0[header.indexOf('Notes')],
      csvHasGuard: csv.includes("'=Sneaky formula"),
      same: same.counts, ignored: same.ignoredColumns,
      counts: plan.counts, newFolders: plan.newFolders.map(f => f.name),
      warnings: plan.rows.flatMap(r => r.warnings),
      applied, added: store.state.jobs.length - before,
      j0Status: store.state.jobs.find(j => j.id === j0.id).status,
      newJob: newJob && { status: newJob.status, modelCount: newJob.modelCount, tags: newJob.tags, folder: store.getFolderName(newJob.folderId), hasType: 'jobType' in newJob }
    };
  });
  assert.ok(!out.header.includes('Type'), 'no Type column');
  assert.ok(!out.header.some(h => /queue/i.test(h)), 'no queue columns');
  for (const h of ['id', 'Name', 'Status', 'Models', 'Points', 'Folder', 'Tags', 'Notes', 'Minutes Logged']) assert.ok(out.header.includes(h), h);
  assert.equal(out.row0Title, "'=Sneaky formula");
  assert.ok(out.csvHasGuard);
  assert.equal(out.row0Notes, 'Gold trim, "red" cloak\nsecond line');
  assert.equal(out.same.new, 0);
  assert.equal(out.same.update, 0);
  assert.ok(out.same.same > 0);
  assert.ok(out.ignored.includes('Minutes Logged'));
  assert.equal(out.counts.update, 1);
  assert.equal(out.counts.new, 2);
  assert.deepEqual(out.newFolders, ['Blood Angels']);
  assert.ok(out.warnings.some(w => /Unknown status "Sparkly"/.test(w)));
  assert.deepEqual(out.applied, { added: 2, updated: 1 });
  assert.equal(out.j0Status, 'ready');
  assert.deepEqual(out.newJob, { status: 'ready', modelCount: 5, tags: ['elite', 'gold'], folder: 'Blood Angels', hasType: false });
  assert.deepEqual(errors, []);
  await context.close();
});

test('CSV modal: paste from a spreadsheet (tabs), preview, import, undo', async () => {
  const { context, page, errors } = await openApp();
  const before = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs.length);
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-jobs-csv');
  await page.locator('#csv-paste-toggle').click();
  await page.locator('#csv-paste').fill('Name\tStatus\tModels\tType\tIn Queue\nKnight Errant\tShading\t1\tSingle Model\tYes\nBoyz\tbox\t20\tUnit\tNo');
  await page.waitForSelector('#csv-preview .bulk-count.is-new');
  const preview = await page.locator('#csv-preview').textContent();
  assert.match(preview, /2\s+new/);
  assert.match(preview, /Type/); // listed as ignored
  assert.match(preview, /In Queue/); // from a file exported by an older version
  assert.equal((await page.locator('#csv-apply').textContent()).trim(), 'Import 2 changes');
  await page.locator('#csv-apply').click();
  await page.waitForSelector('.notice:has-text("CSV imported: 2 added")');
  const jobs = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs.slice(-2).map(j => [j.title, j.status, j.modelCount]));
  assert.deepEqual(jobs, [['Knight Errant', 'ready', 1], ['Boyz', 'not_ready', 20]]);
  await page.locator('#btn-undo').click();
  await page.waitForFunction(n => window.__modules['src/state/store.js'].store.state.jobs.length === n, before);
  assert.deepEqual(errors, []);
  await context.close();
});

test('CSV import still accepts the old "Job" / "Job ID" headers and the new "Task" ones', async () => {
  const { context, page, errors } = await openApp();
  const res = await page.evaluate(() => {
    const { planCsvImport } = window.__modules['src/views/bulkJobs.js'];
    const pick = csv => { const p = planCsvImport(csv); return p.rows.map(r => [r.kind, r.title]); };
    return {
      oldJob: pick('Job,Status,Models\nOld Header Squad,box,5'),
      oldJobId: pick('Job ID,Job,Status\nj_none,Old Id Squad,box'),
      newTask: pick('Task,Status,Models\nNew Header Squad,box,5')
    };
  });
  assert.deepEqual(res.oldJob, [['new', 'Old Header Squad']]);
  assert.deepEqual(res.oldJobId[0].slice(1), ['Old Id Squad']);
  assert.deepEqual(res.newTask, [['new', 'New Header Squad']]);
  assert.deepEqual(errors, []);
  await context.close();
});

test('CSV export uses the share sheet alone on iPhone (no title or text)', async () => {
  const { context, page } = await openApp({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  await page.evaluate(() => {
    window.__shared = [];
    navigator.canShare = () => true;
    navigator.share = async data => { window.__shared.push({ keys: Object.keys(data), name: data.files[0].name, type: data.files[0].type, text: await data.files[0].text() }); };
  });
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-jobs-csv');
  await page.locator('#csv-export').click();
  await page.waitForFunction(() => window.__shared.length === 1);
  const s = await page.evaluate(() => window.__shared[0]);
  assert.deepEqual(s.keys, ['files']);
  assert.match(s.name, /^squadbench_tasks_\d{4}-\d{2}-\d{2}\.csv$/);
  assert.equal(s.type, 'text/csv');
  assert.ok(s.text.replace(/^\ufeff/, '').startsWith('id,Name,Status,Models'), s.text.slice(0, 40)); // File.text() drops the BOM
  await context.close();
});

test('job type is gone: old saves load without it, details show only Models, achievement sizes come from model count', async () => {
  const { context, page, errors } = await openApp();
  const out = await page.evaluate(() => {
    const { migrateStateToV2 } = window.__modules['src/db/storage.js'];
    const { store } = window.__modules['src/state/store.js'];
    const m = migrateStateToV2({ jobs: [{ id: 'a', title: 'A', jobType: 'batch', modelCount: 20 }, { id: 'b', title: 'B', jobType: 'single', inQueue: false, queueOrder: 2 }] });
    window.__oldQueueLeft = m.jobs.some(j => 'inQueue' in j || 'queueOrder' in j);
    return {
      migrated: m.jobs.map(j => ['jobType' in j, j.modelCount]),
      seedHasType: store.state.jobs.some(j => 'jobType' in j),
      typeFilter: Boolean(document.getElementById('cat-type-sel'))
    };
  });
  assert.equal(await page.evaluate(() => window.__oldQueueLeft), false, 'saved queue order is dropped');
  assert.deepEqual(out.migrated, [[false, 20], [false, 1]]);
  assert.equal(out.seedHasType, false);
  assert.equal(out.typeFilter, false);

  await page.locator('[data-open-job]').first().click();
  // Models sits on the Details tab of the task drawer
  await page.locator('[data-jm-tab="details"]').click();
  await page.locator('#jm-count').waitFor();
  assert.equal(await page.locator('#jm-type').count(), 0);
  await page.locator('#jm-count').fill('7');
  await page.locator('#jm-count').dispatchEvent('change');
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.jobs.some(j => j.modelCount === 7));

  // New Job modal has no Type select either
  await page.locator('#jm-done').click();
  await page.evaluate(() => window.__modules['src/views/catalogView.js'].openNewJobModal());
  assert.equal(await page.locator('#new-job-form [name="jobType"]').count(), 0);
  assert.equal(await page.locator('#new-job-form [name="modelCount"]').count(), 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('size achievements read the model count', async () => {
  const { context, page } = await openApp();
  const ach = await page.evaluate(() => {
    const list = window.__modules['src/views/achievementsView.js'].ACHIEVEMENTS;
    return Object.fromEntries(list.filter(a => ['job_single', 'job_unit', 'job_batch'].includes(a.id)).map(a => [a.id, a.desc]));
  });
  assert.equal(ach.job_unit, 'Finish a task of 5 or more models.');
  assert.equal(ach.job_batch, 'Finish a task of 10 or more models.');
  await context.close();
});

test('Paste task list recipe picker puts the chosen recipe and its paints on every job', async () => {
  const { context, page, errors } = await openApp({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const rec = await page.evaluate(() => {
    const { store } = window.__modules['src/state/store.js'];
    const r = store.state.recipes[0];
    const ids = new Set();
    (r.sections || []).forEach(s => (s.steps || []).forEach(st => { if (st.paintId) ids.add(st.paintId); (st.components || []).forEach(c => c.paintId && ids.add(c.paintId)); }));
    return { id: r.id, name: r.name, paints: [...ids].sort() };
  });
  await page.locator('[data-nav-tab="tools"]:visible').first().click();
  await page.click('#tool-mass-add');
  await page.locator('#ma-lines').fill('Assault Squad x5\nVanguard Veterans x5');
  await page.locator('#ma-recipe-btn').click();
  await page.locator('#ma-recipe-search').fill(rec.name.slice(0, 6));
  await page.locator(`[data-ma-recipe="${rec.id}"]`).click();
  await page.locator('#ma-recipe-btn').click(); // Done
  assert.equal(await page.locator('.bulk-recipe-chip').count(), 1);
  assert.match(await page.locator('#ma-preview').textContent(), new RegExp(`Every task gets\\s+${rec.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));

  // Remove and re-add from the chip list
  await page.locator('[data-ma-recipe-remove]').click();
  assert.equal(await page.locator('.bulk-recipe-chip').count(), 0);
  await page.locator('#ma-recipe-btn').click();
  await page.locator(`[data-ma-recipe="${rec.id}"]`).click();

  await page.locator('#ma-submit').click();
  await page.waitForFunction(() => document.querySelector('#btn-undo').title === 'Undo: Task list (2)');
  const jobs = await page.evaluate(() => window.__modules['src/state/store.js'].store.state.jobs.slice(-2)
    .map(j => ({ title: j.title, recipes: j.appliedRecipeIds, paints: [...j.paintIds].sort() })));
  for (const j of jobs) {
    assert.deepEqual(j.recipes, [rec.id]);
    assert.deepEqual(j.paints, rec.paints);
  }
  // Each job gets its own copy of the lists
  const shared = await page.evaluate(() => { const js = window.__modules['src/state/store.js'].store.state.jobs.slice(-2); return js[0].paintIds === js[1].paintIds; });
  assert.equal(shared, false);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Bulk select "No Recipe" removes attached recipes and unlinks their paints with undo', async () => {
  const { context, page, errors } = await openApp();

  // Add one extra manually-linked paint (not in the attached recipe) to the first recipe job
  const setup = await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const rec = store.state.recipes[0];
    const recPaints = new Set();
    (rec.sections || []).forEach(s => (s.steps || []).forEach(st => {
      if (st.paintId) recPaints.add(st.paintId);
      (st.components || []).forEach(c => c.paintId && recPaints.add(c.paintId));
    }));
    const manualPaint = store.state.paints.find(p => !recPaints.has(p.id));
    const firstWithRec = store.state.jobs.find(j => (j.appliedRecipeIds || []).includes(rec.id));
    if (manualPaint && firstWithRec && !firstWithRec.paintIds.includes(manualPaint.id)) {
      firstWithRec.paintIds.push(manualPaint.id);
      await store.persist();
    }
    return {
      recPaints: [...recPaints],
      manualJobId: firstWithRec?.id,
      manualPaintId: manualPaint?.id,
      initial: store.state.jobs.map(j => ({
        id: j.id,
        recipes: [...(j.appliedRecipeIds || [])],
        paints: [...(j.paintIds || [])]
      }))
    };
  });
  const withRecCount = setup.initial.filter(j => j.recipes.length > 0).length;
  assert.ok(withRecCount > 0, 'seed data has at least one job with an attached recipe');
  assert.ok(setup.recPaints.length > 0, 'seed recipe has paints');

  await page.locator('#btn-bulk-select').click();
  await page.locator('#bulk-select-bar').waitFor();

  // "No Recipe" option is present and updates the action button label
  assert.equal(await page.locator('#bulk-recipe-sel option[value="__none__"]').textContent(), 'No Recipe');
  await page.locator('#bulk-recipe-sel').selectOption('__none__');
  assert.equal((await page.locator('#bulk-apply-recipe').textContent()).trim(), 'Remove Recipe');

  // Selecting all jobs preserves the "No Recipe" dropdown selection across re-renders
  await page.locator('#bulk-toggle-all').click();
  assert.equal(await page.locator('#bulk-recipe-sel').inputValue(), '__none__');
  assert.equal((await page.locator('#bulk-apply-recipe').textContent()).trim(), 'Remove Recipe');

  // Applying "No Recipe" clears appliedRecipeIds and unlinks recipe paints on all selected jobs
  await page.locator('#bulk-apply-recipe').click();
  await page.waitForFunction(() => window.__modules['src/state/store.js'].store.state.jobs.every(j => !(j.appliedRecipeIds || []).length));
  await page.waitForFunction(() => document.querySelector('#btn-undo').title === 'Undo: Bulk remove recipes');

  const afterClear = await page.evaluate(async () => {
    const { store } = window.__modules['src/state/store.js'];
    const { loadPersistedState } = window.__modules['src/db/storage.js'];
    const saved = await loadPersistedState();
    return {
      mem: store.state.jobs.map(j => ({ id: j.id, recipes: j.appliedRecipeIds || [], paints: j.paintIds || [] })),
      saved: saved.state.jobs.map(j => ({ id: j.id, recipes: j.appliedRecipeIds || [], paints: j.paintIds || [] }))
    };
  });
  for (const snapshot of [afterClear.mem, afterClear.saved]) {
    assert.ok(snapshot.every(j => j.recipes.length === 0), 'all recipes cleared');
    for (const j of snapshot) {
      for (const pid of setup.recPaints) {
        assert.ok(!j.paints.includes(pid), `recipe paint ${pid} unlinked from ${j.id}`);
      }
    }
    if (setup.manualJobId && setup.manualPaintId) {
      const mj = snapshot.find(j => j.id === setup.manualJobId);
      assert.ok(mj.paints.includes(setup.manualPaintId), 'manually linked non-recipe paint is kept');
    }
  }

  // Re-applying when none have recipes shows an info notice
  await page.locator('#bulk-apply-recipe').click();
  await page.waitForSelector('.notice:has-text("Selected task(s) have no attached recipes")');

  // Undo restores both the removed recipes and their linked paints
  await page.evaluate(() => window.__modules['src/state/store.js'].store.popUndo());
  const afterUndo = await page.evaluate(() =>
    window.__modules['src/state/store.js'].store.state.jobs.map(j => ({
      id: j.id,
      recipes: [...(j.appliedRecipeIds || [])],
      paints: [...(j.paintIds || [])]
    }))
  );
  assert.deepEqual(afterUndo, setup.initial);
  assert.deepEqual(errors, []);
  await context.close();
});

