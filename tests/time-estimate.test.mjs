// Time estimates: the sums, saved settings and learning from finished tasks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML, loadEngine } from './load-engine.mjs';

const html = readFileSync(INDEX_HTML, 'utf8');
const start = html.indexOf('// --- Module: src/utils/timeEstimate.js ---');
const modules = {};
new Function('__modules', html.slice(start, html.indexOf('// --- Module: ', start + 10)))(modules);
const T = modules['src/utils/timeEstimate.js'];

const done = (extra, minutes) => ({ status: 'done', baseType: 'heavy', modelCount: 5, effort: 'normal', batchTask: true, subassembly: false, timeLogs: [{ minutes }], ...extra });

test('effort, models, batch savings and subassemblies', () => {
  const heavy = { normal: 110, models: 5, savings: 30, sub: 15 };
  assert.equal(Math.round(T.estimateMinutes(heavy)), 385);
  assert.equal(Math.round(T.estimateMinutes({ ...heavy, factor: 1.5, batch: false })), 825);
  assert.equal(Math.round(T.estimateMinutes({ ...heavy, subassembly: true })), 460);
  assert.equal(T.estimateMinutes({ ...heavy, models: '' }), 0);
});

test('three finished, timed tasks of a type set its Normal time', () => {
  // 385 logged for 5 batched models is 110 a model; effort and subassemblies are taken out.
  const jobs = [done({}, 385), done({ effort: 'extra' }, 578), done({ subassembly: true }, 460)];
  const two = T.modelTypes({ jobs: jobs.slice(0, 2) }).find(t => t.id === 'heavy');
  assert.equal(two.learned, null);
  assert.equal(two.normal, 110);
  const faster = T.modelTypes({ jobs: [done({}, 350), done({}, 350), done({}, 350)] }).find(t => t.id === 'heavy');
  assert.equal(faster.normal, 100);
  assert.equal(T.modelTypes({ jobs }).find(t => t.id === 'heavy').normal, 110);
});

test('unfinished, untimed and untyped tasks teach nothing', () => {
  const jobs = [done({ status: 'ready' }, 100), done({ timeLogs: [] }, 0), done({ baseType: undefined }, 100)];
  assert.equal(T.learnedTimes({ jobs }).size, 0);
});

test('a time the painter typed wins over their average', () => {
  const state = { jobs: [done({}, 350), done({}, 350), done({}, 350)], estimateTypes: [{ id: 'heavy', normal: 90, models: null, savings: null }] };
  const heavy = T.modelTypes(state).find(t => t.id === 'heavy');
  assert.equal(heavy.normal, 90);
  assert.equal(heavy.learned.normal, 100);
});

test('saved settings drop unknown entries and keep unset fields unset', () => {
  assert.deepEqual(T.normalizeEstimateSettings(undefined), []);
  assert.deepEqual(T.normalizeEstimateSettings([{ id: 'nope' }, { id: 'light', normal: '40', savings: 'x' }]),
    [{ id: 'light', updatedAt: 0, normal: 40, models: null, savings: null }]);
});

test('two devices keep each other’s settings', () => {
  const { mergeSyncStates } = loadEngine();
  const state = (entry, t) => ({ estimateTypes: [entry], syncMeta: { t } });
  const a = state({ id: 'heavy', updatedAt: 1, normal: 90, models: null, savings: null }, { 'estimateTypes/heavy.normal': 5 });
  const b = state({ id: 'heavy', updatedAt: 2, normal: null, models: 10, savings: null }, { 'estimateTypes/heavy.models': 6 });
  const [heavy] = mergeSyncStates(a, b).merged.estimateTypes;
  assert.equal(heavy.normal, 90);
  assert.equal(heavy.models, 10);
});
