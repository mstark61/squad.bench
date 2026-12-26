// Unit tests for step logging with a model count, the what-to-paint suggestions
// and the painting journal's merge between devices.
// Run: cd tests && node --test journal.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML, loadEngine } from './load-engine.mjs';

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

const mods = loadModules(['src/state/stepProfile.js', 'src/state/suggestions.js']);
const { logStepWork, stepClockMs, recordStepCompletion } = mods['src/state/stepProfile.js'];
const { suggestTasks } = mods['src/state/suggestions.js'];

const MIN = 60000;
const T0 = 1_700_000_000_000;
const step = (id, paintId) => ({ id, paintId, components: [{ paintId, parts: 1 }], technique: 'Basecoat' });
const job = (id, extra = {}) => ({ id, title: id, modelCount: 1, status: 'ready', queueOrder: 1, appliedRecipeIds: ['r'], completedSteps: [], batchMatrix: {}, stepSamples: [], timeLogs: [], ...extra });
const makeState = (jobs) => ({
  paints: [{ id: 'blue', name: 'Calgar Blue', paintType: 'Layer' }, { id: 'red', name: 'Mephiston Red', paintType: 'Base' }],
  recipes: [{ id: 'r', name: 'R', sections: [{ id: 's', partName: 'Armor', steps: [step('a', 'blue'), step('b', 'red'), step('c', 'blue')] }] }],
  jobs,
  activeTimer: null
});

test('part of a batch is logged with its time per model, and the step stays open until the rest is done', () => {
  const j = job('j', { modelCount: 33 });
  const state = makeState([j]);
  const first = logStepWork(state, j, 'b', { models: 20, minutes: 60, now: T0 });
  assert.deepEqual(first, { models: 20, minutes: 60, finished: false });
  assert.equal(j.batchMatrix.b.length, 20);
  assert.ok(!j.completedSteps.includes('b'));
  assert.equal(j.stepSamples[0].perModelMin, 3);
  // Asking for more than are left counts only what is left.
  const rest = logStepWork(state, j, 'b', { models: 99, minutes: 26, now: T0 + MIN });
  assert.deepEqual(rest, { models: 13, minutes: 26, finished: true });
  assert.ok(j.completedSteps.includes('b'));
  assert.equal(j.stepSamples[1].perModelMin, 2);
});

test('an untimed log ticks the models without inventing a time', () => {
  const j = job('j', { modelCount: 4 });
  const state = makeState([j]);
  logStepWork(state, j, 'a', { models: 4, minutes: '' });
  assert.equal(j.stepSamples.length, 0);
  assert.ok(j.completedSteps.includes('a'));
});

test('the step clock starts at the last check-off or the step pick, and skips pauses', () => {
  const j = job('j', { stepDoneAt: { a: T0 + 10 * MIN } });
  const state = makeState([j]);
  state.activeTimer = { jobId: 'j', startedAt: T0, pausedAt: null, pauses: [{ start: T0 + 12 * MIN, end: T0 + 15 * MIN }] };
  assert.equal(stepClockMs(state, j, T0 + 30 * MIN), 17 * MIN);
  state.activeTimer.stepSince = T0 + 25 * MIN;
  assert.equal(stepClockMs(state, j, T0 + 30 * MIN), 5 * MIN);
  assert.equal(stepClockMs(state, job('other'), T0), null);
});

test('a long batch is not thrown away as a break: the gap is judged per model', () => {
  const j = job('j', { modelCount: 33, stepDoneAt: {}, batchDoneAt: {} });
  const state = makeState([j]);
  state.activeTimer = { jobId: 'j', startedAt: T0, pausedAt: null, pauses: [] };
  const sample = recordStepCompletion(state, j, 'a', { now: T0 + 90 * MIN });
  assert.equal(sample.totalMin, 90);
});

test('suggestions: last painted first, then a recently used paint, at most three, never a finished task', () => {
  const state = makeState([
    job('top', { queueOrder: 1, completedSteps: ['a'] }),
    job('second', { queueOrder: 2 }),
    job('last', { queueOrder: 3, completedSteps: ['a'], timeLogs: [{ endedAt: T0 }] }),
    job('finished', { queueOrder: 4, completedSteps: ['a', 'b', 'c'] }),
    job('fifth', { queueOrder: 5 })
  ]);
  const picks = suggestTasks(state, { recentPaintIds: new Set(['red']) });
  assert.deepEqual(picks.map(p => p.jobId), ['last', 'top', 'second']);
  assert.equal(picks[0].reason, 'You painted this last');
  assert.match(picks[1].reason, /Mephiston Red/);
  assert.equal(picks[1].step.stepKey, 'b', 'any open step, not only the next one');
});

test('journal entries from two devices merge, keeping steps from both', () => {
  const { mergeSyncStates } = loadEngine();
  const entry = steps => ({ id: 'jrn_1', title: 'Squad', date: '2026-01-02', photos: [], steps });
  const state = steps => ({ folders: [], paints: [], recipes: [], jobs: [], shoppingExtras: [], palettes: [], goals: [], journal: [entry(steps)], achievements: [], syncMeta: { v: 1, t: {} } });
  const { merged } = mergeSyncStates(state([{ id: 'a' }]), state([{ id: 'b' }]));
  assert.deepEqual(merged.journal[0].steps.map(s => s.id).sort(), ['a', 'b']);
});
