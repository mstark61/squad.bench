// Unit tests for the session wizard planner (src/state/sessionPlanner.js):
// Queue as is, Smart queue and groupPaintRuns.
// Run: cd tests && node --test session-wizard.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML } from './load-engine.mjs';

function loadModules(names) {
  const html = readFileSync(INDEX_HTML, 'utf8');
  const modules = Object.create(null);
  let seq = 0;
  modules['src/db/storage.js'] = { uid: p => `${p}_${++seq}` };
  for (const name of names) {
    const marker = `// --- Module: ${name} ---`;
    const start = html.indexOf(marker);
    if (start < 0) throw new Error(`Module not found: ${name}`);
    const nextMod = html.indexOf('// --- Module: ', start + marker.length);
    const end = nextMod > 0 ? nextMod : html.indexOf('</script>', start);
    new Function('__modules', html.slice(start, end))(modules);
  }
  return modules;
}

const mods = loadModules(['src/state/stepProfile.js', 'src/state/sessionPlanner.js']);
const { generateSessionPlan, groupPaintRuns, buildSmartPool } = mods['src/state/sessionPlanner.js'];

const step = (id, paintId, technique = 'Layer', dryMinutes = 0) => ({ id, paintId, components: [{ paintId, parts: 1 }], technique, dryMinutes });

function makeState() {
  return {
    paints: [
      { id: 'blue', name: 'Calgar Blue', paintType: 'Layer', hex: '#4272B8', stock: 'in_stock' },
      { id: 'white', name: 'Titanium White', paintType: 'Layer', hex: '#ffffff', stock: 'in_stock' },
      { id: 'gold', name: 'Retributor Armour', paintType: 'Metallic', hex: '#C39B4B', stock: 'in_stock' },
      { id: 'wash', name: 'Agrax Earthshade', paintType: 'Shade', hex: '#5a4632', stock: 'in_stock' },
      { id: 'yellow', name: 'Ice Yellow', paintType: 'Layer', hex: '#f5d547', stock: 'out' },
      { id: 'black', name: 'Abaddon Black', paintType: 'Base', hex: '#111111', stock: 'in_stock' }
    ],
    recipes: [
      { id: 'r_marine', name: 'Marine', sections: [
        { id: 'armour', partName: 'Armour', steps: [step('m1', 'blue', 'Basecoat'), step('m2', 'white', 'Edge Highlight'), step('m3', 'yellow', 'Lenses')] },
        { id: 'trim', partName: 'Trim', steps: [step('m4', 'gold', 'Basecoat'), step('m5', 'wash', 'Wash')] }
      ] },
      { id: 'r_captain', name: 'Captain', sections: [
        { id: 'body', partName: 'Body', steps: [step('c1', 'black', 'Basecoat'), step('c2', 'blue', 'Basecoat'), step('c3', 'gold', 'Trim')] }
      ] },
      { id: 'r_bug', name: 'Bug', sections: [
        { id: 'carapace', partName: 'Carapace', steps: [step('b1', 'black', 'Basecoat'), step('b2', 'wash', 'Wash')] }
      ] },
      { id: 'r_ork', name: 'Ork', sections: [
        { id: 'skin', partName: 'Skin', steps: [step('o1', 'gold', 'Basecoat')] }
      ] }
    ],
    jobs: [
      { id: 'j_marine', title: 'Intercessors', modelCount: 1, status: 'base', inQueue: true, queueOrder: 1, appliedRecipeIds: ['r_marine'], completedSteps: [], batchMatrix: {}, stepSamples: [] },
      { id: 'j_captain', title: 'Captain', modelCount: 1, status: 'primed', inQueue: true, queueOrder: 2, appliedRecipeIds: ['r_captain'], completedSteps: [], batchMatrix: {}, stepSamples: [] },
      { id: 'j_bug', title: 'Termagants', modelCount: 1, status: 'built', inQueue: true, queueOrder: 3, appliedRecipeIds: ['r_bug'], completedSteps: [], batchMatrix: {}, stepSamples: [] },
      { id: 'j_ork', title: 'Ork Boyz', modelCount: 1, status: 'highlights', inQueue: true, queueOrder: 4, appliedRecipeIds: ['r_ork'], completedSteps: [], batchMatrix: {}, stepSamples: [] },
      { id: 'j_shelf', title: 'Hive Tyrant', modelCount: 1, status: 'box', inQueue: false, queueOrder: 5, appliedRecipeIds: ['r_ork'], completedSteps: [], batchMatrix: {}, stepSamples: [] }
    ]
  };
}

// 45 min per model spread over the steps: every step is ~9 min for the marine (5 steps).
const OPTS = { velocityPerModel: 30 };

function assertRecipeOrder(state, plan) {
  const seen = new Map(); // jobId::section -> last index in recipe
  for (const it of plan.items) {
    const job = state.jobs.find(j => j.id === it.jobId);
    const rec = state.recipes.find(r => r.id === it.recipeId);
    const sec = rec.sections.find(s => s.id === it.sectionId);
    const idx = sec.steps.findIndex(s => s.id === it.stepKey);
    // every earlier step in this part is done or already in the plan
    for (const earlier of sec.steps.slice(0, idx)) {
      const planned = plan.items.slice(0, plan.items.indexOf(it)).some(x => x.jobId === it.jobId && x.stepKey === earlier.id);
      assert.ok((job.completedSteps || []).includes(earlier.id) || planned, `${it.stepKey} planned before ${earlier.id}`);
    }
    seen.set(`${it.jobId}::${it.sectionId}`, idx);
  }
}

test('only queued jobs are available (the Queue toggle limits the wizard)', () => {
  const state = makeState();
  const plan = generateSessionPlan(state, { ...OPTS, mode: 'asis', minutes: 'open' });
  assert.ok(!plan.availableJobIds.includes('j_shelf'));
  assert.ok(!plan.jobIds.includes('j_shelf'));
  assert.equal(plan.openEnded, true);
  assert.equal(plan.bufferMin, 0);
});

test('out-of-stock steps are skipped and block later steps of the same part', () => {
  const state = makeState();
  const plan = generateSessionPlan(state, { ...OPTS, mode: 'smart', jobIds: ['j_marine'], minutes: 'open' });
  assertRecipeOrder(state, plan);
  const keys = plan.items.map(it => it.stepKey);
  assert.ok(!keys.includes('m3'), 'Ice Yellow is out');
  assert.ok(keys.includes('m1') && keys.includes('m2') && keys.includes('m4'));
});

test('groupPaintRuns joins consecutive steps that share a paint', () => {
  const paints = new Map(makeState().paints.map(p => [p.id, p]));
  const runs = groupPaintRuns([
    { paintIds: ['blue'], estMin: 5 }, { paintIds: ['blue', 'white'], estMin: 4 },
    { paintIds: ['gold'], estMin: 6 }, { paintIds: ['gold'], estMin: 3 }, { paintIds: ['blue'], estMin: 2 }
  ], paints);
  assert.deepEqual(runs.map(r => r.paintName), ['Calgar Blue', 'Retributor Armour', 'Calgar Blue']);
  assert.deepEqual(runs.map(r => r.itemIdxs), [[0, 1], [2, 3], [4]]);
  assert.equal(runs[1].estMin, 9);
});

test('queue as is: walks the queue job by job and step by step, never skipping ahead', () => {
  const state = makeState();
  const plan = generateSessionPlan(state, { ...OPTS, mode: 'asis', minutes: 'open' });
  const order = plan.items.map(it => `${it.jobId}:${it.stepKey}`);
  assert.deepEqual(order.slice(0, 5), ['j_marine:m1', 'j_marine:m2', 'j_marine:m3', 'j_marine:m4', 'j_marine:m5']);
  assert.deepEqual([...new Set(plan.items.map(it => it.jobId))], ['j_marine', 'j_captain', 'j_bug', 'j_ork']);
  // A short window stops inside the first job rather than jumping to a later one.
  const short = generateSessionPlan(state, { ...OPTS, mode: 'asis', minutes: 15 });
  assert.ok(short.items.length >= 1);
  assert.ok(short.items.every(it => it.jobId === 'j_marine'));
});

test('smart queue pool: jobs sharing a top-10 paint within two steps, at most 20, picks drive the plan', () => {
  const state = makeState();
  // Twenty-two more queued jobs on the Bug recipe (black, wash) behind the first four.
  for (let i = 0; i < 22; i++) {
    state.jobs.push({ id: `j_extra${i}`, title: `Extra ${i}`, modelCount: 1, status: 'built', inQueue: true, queueOrder: 10 + i, appliedRecipeIds: ['r_bug'], completedSteps: [], batchMatrix: {}, stepSamples: [] });
  }
  const { pool, anchorIds } = buildSmartPool(state);
  assert.deepEqual(anchorIds, ['j_marine', 'j_captain', 'j_bug', 'j_ork', 'j_extra0', 'j_extra1', 'j_extra2', 'j_extra3', 'j_extra4', 'j_extra5']);
  assert.equal(pool.length, 20, 'never more than 20 suggestions');
  const extra = pool.find(x => x.jobId === 'j_extra0');
  assert.ok(extra, 'a job sharing Abaddon Black with the Captain/Bug is suggested');
  assert.ok(extra.shared.some(sh => sh.paintId === 'black' && sh.kind === 'exact'));
  assert.ok(!pool.some(x => x.jobId === 'j_shelf'), 'jobs off the queue are never suggested');

  const ids = ['j_bug', 'j_extra0', 'j_extra1'];
  const plan = generateSessionPlan(state, { ...OPTS, mode: 'smart', jobIds: ids, minutes: 'open' });
  assert.deepEqual([...new Set(plan.items.map(it => it.jobId))].sort(), [...ids].sort());
  // The three Abaddon Black basecoats are batched into one paint run.
  assert.equal(plan.runs[0].paintId, 'black');
  assert.equal(plan.runs[0].itemIdxs.length, 3);
});
