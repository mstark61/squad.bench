// Time per model graph: which tasks count, and how they group by size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML } from './load-engine.mjs';

const html = readFileSync(INDEX_HTML, 'utf8');
const start = html.indexOf('// --- Module: src/utils/paintTimes.js ---');
const modules = {};
new Function('__modules', html.slice(start, html.indexOf('// --- Module: ', start + 10)))(modules);
const { timesBySize, leftOff, sizeOf } = modules['src/utils/paintTimes.js'];

const job = (id, extra) => ({ id, title: id, status: 'done', size: 'large', modelCount: 2, completedAt: '2026-05-01', timeLogs: [{ minutes: 30 }, { minutes: 10 }], ...extra });

test('finished, timed tasks give time per model for their size, oldest first', () => {
  const large = timesBySize([job('b'), job('a', { completedAt: '2026-04-01' })]).find(s => s.id === 'large');
  assert.deepEqual(large.points.map(p => [p.id, p.perModel]), [['a', 20], ['b', 20]]);
});

test('unfinished and untimed tasks are left out', () => {
  const all = timesBySize([job('open', { status: 'ready' }), job('untimed', { timeLogs: [] })]);
  assert.equal(all.flatMap(s => s.points).length, 0);
});

test('a task with no size counts as Medium', () => {
  assert.equal(sizeOf({}), 'medium');
  assert.equal(sizeOf({ size: 'huge' }), 'medium');
  assert.equal(timesBySize([job('old', { size: undefined })]).find(s => s.id === 'medium').points.length, 1);
});

const HOUR = 3600000;
const session = { minutes: 60, date: '2026-12-10', source: 'timer', startedAt: 100 * HOUR, endedAt: 101 * HOUR };
const timedJob = (id, stepDoneAt, timeLogs = [session]) => job(id, { stepDoneAt, timeLogs });
const ids = jobs => timesBySize(jobs).flatMap(s => s.points.map(p => p.id)).sort();

test('a task timed as a whole counts, with steps checked off during or after the session', () => {
  const during = timedJob('during', { s1: 100.5 * HOUR });
  const after = timedJob('after', { s1: 103 * HOUR, s2: 103 * HOUR });
  assert.deepEqual(ids([during, after]), ['after', 'during']);
});

test('a step checked off away from the timer keeps the task off the graph and names it', () => {
  const before = timedJob('before', { s1: 50 * HOUR, s2: 100.5 * HOUR });
  const daysLater = timedJob('later', { s1: 200 * HOUR });
  assert.deepEqual(ids([before, daysLater]), []);
  assert.deepEqual(leftOff([before, daysLater]).map(j => j.id), ['before', 'later']);
});

test('time added by hand counts as the whole task', () => {
  const byHand = timedJob('hand', { s1: 50 * HOUR }, [session, { minutes: 30, date: '2026-12-11', source: 'manual' }]);
  assert.deepEqual(ids([byHand]), ['hand']);
  assert.deepEqual(leftOff([byHand]), []);
});

test('a task with no models has no time per model', () => {
  assert.equal(timesBySize([job('none', { modelCount: 0 })]).flatMap(s => s.points).length, 0);
});
