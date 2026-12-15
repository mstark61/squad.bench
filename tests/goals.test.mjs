// Unit tests for Goals (src/state/goals.js): progress, pace and forecast, plus
// goals going through the multi-device Smart Merge.
// Run: cd tests && node --test goals.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML, loadEngine } from './load-engine.mjs';

const html = readFileSync(INDEX_HTML, 'utf8');
const marker = '// --- Module: src/state/goals.js ---';
const start = html.indexOf(marker);
const end = html.indexOf('// --- Module: ', start + marker.length);
const modules = Object.create(null);
new Function('__modules', html.slice(start, end))(modules);
const { dayIndex, isoOf, goalProgress, goalPace, goalForecast, goalLabel, taskFraction } = modules['src/state/goals.js'];
const { createTracker, mergeSyncStates } = loadEngine();

const NOW = Date.UTC(2026, 11, 15, 12); // Dec 15 2026
const T = n => isoOf(Math.floor(NOW / 86400000) - n); // n days ago

function state(extra = {}) {
  return {
    folders: [{ id: 'f1', name: 'Marines' }, { id: 'f2', name: 'Orks' }],
    paints: [], goals: [],
    recipes: [{ id: 'r1', name: 'Gold', sections: [{ id: 's1', steps: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] }] }],
    jobs: [
      { id: 'j1', title: 'Squad', status: 'done', completedAt: T(3), points: 100, modelCount: 5, folderId: 'f1', appliedRecipeIds: ['r1'], completedSteps: [], timeLogs: [{ minutes: 120, date: T(2) }] },
      { id: 'j2', title: 'Captain', status: 'done', completedAt: T(10), points: 80, modelCount: 1, folderId: 'f1', appliedRecipeIds: [], completedSteps: [], timeLogs: [{ minutes: 60, date: T(9) }] },
      { id: 'j3', title: 'Boyz', status: 'done', completedAt: T(40), points: 60, modelCount: 10, folderId: 'f2', appliedRecipeIds: [], completedSteps: [], timeLogs: [] },
      { id: 'j4', title: 'Dread', status: 'ready', points: 120, modelCount: 1, folderId: 'f1', appliedRecipeIds: ['r1'], completedSteps: ['a', 'b'], timeLogs: [] }
    ],
    ...extra
  };
}
const goal = o => ({ id: 'g', name: 'G', type: 'count', start: T(30), due: '', target: 4, taskIds: [], recipeIds: [], paintIds: [], folderId: '', ...o });

test('dayIndex and isoOf round-trip', () => {
  assert.equal(isoOf(dayIndex('2026-12-15')), '2026-12-15');
  assert.equal(dayIndex('nope'), null);
});

test('task progress follows recipe steps until the task is Complete', () => {
  const s = state();
  assert.equal(taskFraction(s.jobs[3], s), 0.5);
  const p = goalProgress(goal({ type: 'task', taskIds: ['j4'] }), s);
  assert.equal(p.fraction, 0.5); assert.equal(p.complete, false); assert.equal(p.done, 0);
  s.jobs[3].status = 'done';
  assert.equal(goalProgress(goal({ type: 'task', taskIds: ['j4'] }), s).complete, true);
});

test('set goals count Complete tasks and flag deleted ones', () => {
  const p = goalProgress(goal({ type: 'set', taskIds: ['j1', 'j2', 'j4', 'gone'] }), state());
  assert.equal(p.done, 2); assert.equal(p.total, 3); assert.equal(p.missing, true);
});

test('count, points and time only count work from the start date', () => {
  const s = state();
  assert.equal(goalProgress(goal({ type: 'count', start: T(30) }), s).done, 2);
  assert.equal(goalProgress(goal({ type: 'count', start: T(60) }), s).done, 3);
  assert.equal(goalProgress(goal({ type: 'count', folderId: 'f2', start: T(60) }), s).done, 1);
  assert.equal(goalProgress(goal({ type: 'points', target: 500 }), s).done, 180);
  assert.equal(goalProgress(goal({ type: 'time', target: 10 }), s).done, 3);
  assert.equal(goalProgress(goal({ type: 'time', target: 10, start: T(5) }), s).done, 2);
});

test('recipe goals match by recipe or by color', () => {
  const s = state();
  s.paints = [{ id: 'p1' }];
  s.jobs[1].paintIds = ['p1'];
  assert.equal(goalProgress(goal({ type: 'recipe', recipeIds: ['r1'] }), s).done, 1);
  assert.equal(goalProgress(goal({ type: 'recipe', recipeIds: ['r1'], paintIds: ['p1'] }), s).done, 2);
});

test('pace is the last 4 weeks, per week', () => {
  const s = state();
  assert.equal(goalPace(goal({ type: 'count' }), s, NOW), 2 / 4);
  assert.equal(goalPace(goal({ type: 'points' }), s, NOW), 180 / 4);
  assert.equal(goalPace(goal({ type: 'time' }), s, NOW), 3 / 4);
});

test('forecast: on track, behind, overdue, open-ended, done', () => {
  const s = state();
  const ok = goalForecast(goal({ type: 'count', target: 3, due: T(-60) }), s, NOW);
  assert.equal(ok.state, 'ok'); assert.equal(ok.projectedDay, dayIndex(T(0)) + 14);
  const late = goalForecast(goal({ type: 'count', target: 40, due: T(-30) }), s, NOW);
  assert.equal(late.state, 'risk'); assert.ok(late.lateDays > 0); assert.ok(late.neededPerWeek > late.pace);
  const over = goalForecast(goal({ type: 'count', target: 40, due: T(2) }), s, NOW);
  assert.equal(over.state, 'risk'); assert.equal(over.overdue, true); assert.equal(over.lateDays, 2);
  assert.equal(goalForecast(goal({ type: 'count', target: 40 }), s, NOW).state, 'open');
  assert.equal(goalForecast(goal({ type: 'count', target: 2 }), s, NOW).state, 'done');
});

test('no recent finished work means no forecast, and no warning before the date', () => {
  const s = state({ jobs: [] });
  const f = goalForecast(goal({ type: 'count', target: 3, due: T(-30) }), s, NOW);
  assert.equal(f.state, 'ok'); assert.equal(f.projectedDay, null);
});

test('labels read naturally', () => {
  const s = state();
  assert.equal(goalLabel(goal({ type: 'points', target: 500 }), goalProgress(goal({ type: 'points', target: 500 }), s)), '180 / 500 pts');
  assert.equal(goalLabel(goal({ target: 4 }), goalProgress(goal({ target: 4 }), s)), '2 of 4 tasks');
});

// ---- Smart Merge ----
function device(st) {
  const tracker = createTracker();
  const d = { state: structuredClone(st), tracker };
  tracker.track(d.state);
  d.edit = fn => { fn(d.state); tracker.stamp(d.state, ++clock); };
  d.pull = other => { const r = mergeSyncStates(d.state, structuredClone(other.state), { now: ++clock }); d.state = r.merged; tracker.track(d.state); return r; };
  return d;
}
let clock = 5_000_000;

test('goals added on two devices both survive a merge, and edits merge by field', () => {
  const base = { ...state(), goals: [goal({ id: 'g1', name: 'Squad', type: 'set', taskIds: ['j1'] })] };
  const a = device(base), b = device(base);
  a.edit(s => { s.goals.push(goal({ id: 'g2', name: 'From desktop' })); s.goals[0].taskIds.push('j2'); });
  b.edit(s => { s.goals.push(goal({ id: 'g3', name: 'From phone' })); s.goals[0].name = 'Renamed'; s.goals[0].taskIds.push('j4'); });
  const r = a.pull(b);
  assert.equal(r.stats.goalsAdded, 1);
  assert.deepEqual(a.state.goals.map(g => g.id).sort(), ['g1', 'g2', 'g3']);
  const g1 = a.state.goals.find(g => g.id === 'g1');
  assert.equal(g1.name, 'Renamed');
  assert.deepEqual([...g1.taskIds].sort(), ['j1', 'j2', 'j4']);
});

test('a goal deleted on one device stays deleted after the merge', () => {
  const base = { ...state(), goals: [goal({ id: 'g1' }), goal({ id: 'g2' })] };
  const a = device(base), b = device(base);
  b.edit(s => { s.goals = s.goals.filter(g => g.id !== 'g1'); });
  a.pull(b);
  assert.deepEqual(a.state.goals.map(g => g.id), ['g2']);
});
