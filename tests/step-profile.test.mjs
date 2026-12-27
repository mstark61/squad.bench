// Unit tests for Phase 1: Step time profile engine (src/state/stepProfile.js)
// Run: cd tests && node --test step-profile.test.mjs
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
    const code = html.slice(start, end);
    new Function('__modules', code)(modules);
  }
  return modules;
}

const mods = loadModules(['src/state/stepProfile.js']);
const {
  activeElapsedMs,
  median,
  idleThresholdMinutes,
  isIdleGap,
  recordStepCompletion
} = mods['src/state/stepProfile.js'];

function makeFixtureState() {
  return {
    paints: [
      { id: 'p_base', name: 'Macragge Blue', paintType: 'Base', hex: '#0D407F', stock: 'in_stock' },
      { id: 'p_shade', name: 'Nuln Oil', paintType: 'Shade', hex: '#141414', stock: 'in_stock' },
      { id: 'p_layer', name: 'Calgar Blue', paintType: 'Layer', hex: '#4272B8', stock: 'in_stock' },
      { id: 'p_contrast', name: 'Ultramarines Blue', paintType: 'Contrast', hex: '#12468F', stock: 'in_stock' }
    ],
    recipes: [
      {
        id: 'rec_1',
        name: 'Test Armor',
        sections: [
          {
            id: 'sec_1',
            partName: 'Armor',
            steps: [
              { id: 'st_1', paintId: 'p_base', components: [{ paintId: 'p_base', parts: 1 }], technique: 'Basecoat' },
              { id: 'st_2', paintId: 'p_shade', components: [{ paintId: 'p_shade', parts: 1 }], technique: 'Recess Shade' },
              { id: 'st_3', paintId: 'p_layer', components: [{ paintId: 'p_layer', parts: 1 }], technique: 'Edge Highlight' }
            ]
          },
          {
            id: 'sec_2',
            partName: 'Cloak',
            steps: [
              { id: 'st_4', paintId: 'p_contrast', components: [{ paintId: 'p_contrast', parts: 1 }], technique: 'Contrast / Speedpaint' }
            ]
          }
        ]
      }
    ],
    jobs: [
      {
        id: 'job_single',
        title: 'Captain',
        modelCount: 1,
        status: 'base',
        appliedRecipeIds: ['rec_1'],
        completedSteps: [],
        batchMatrix: {},
        stepDoneAt: {},
        batchDoneAt: {},
        stepSamples: []
      },
      {
        id: 'job_batch',
        title: 'Intercessors',
        modelCount: 5,
        status: 'base',
        appliedRecipeIds: ['rec_1'],
        completedSteps: [],
        batchMatrix: {},
        stepDoneAt: {},
        batchDoneAt: {},
        stepSamples: []
      }
    ],
    activeTimer: null
  };
}

test('pause subtraction removes overlapping and multiple pauses from elapsed time', () => {
  const t0 = 1_000_000;
  const MIN = 60_000;
  const pauses = [
    { start: t0 + 5 * MIN, end: t0 + 15 * MIN },   // 10m pause
    { start: t0 + 12 * MIN, end: t0 + 20 * MIN },  // overlapping 5m extension -> total 15m
    { start: t0 + 30 * MIN, end: t0 + 35 * MIN }   // separate 5m pause -> total 20m paused
  ];
  const elapsed = activeElapsedMs(t0, t0 + 40 * MIN, pauses);
  assert.equal(elapsed, 20 * MIN);
});

test('idle-gap exclusion drops gaps > max(3 * techniqueMedian, 45 min) and gaps crossing timer stop/start', () => {
  assert.equal(idleThresholdMinutes(0), 45);
  assert.equal(idleThresholdMinutes(10), 45);
  assert.equal(idleThresholdMinutes(20), 60);
  assert.equal(isIdleGap(44, 10), false);
  assert.equal(isIdleGap(46, 10), true);
  assert.equal(isIdleGap(55, 20), false);
  assert.equal(isIdleGap(61, 20), true);

  const state = makeFixtureState();
  const job = state.jobs[0];
  const MIN = 60_000;
  const t0 = 10_000_000;

  // Session 1: tick st_1 after 10 min -> recorded
  state.activeTimer = { jobId: job.id, startedAt: t0, pausedAt: null, pauses: [] };
  const s1 = recordStepCompletion(state, job, 'st_1', { now: t0 + 10 * MIN });
  assert.ok(s1);
  assert.equal(s1.totalMin, 10);

  // Idle gap of 50 min (> 45 min floor) -> dropped
  const sIdle = recordStepCompletion(state, job, 'st_2', { now: t0 + 60 * MIN });
  assert.equal(sIdle, null);
  assert.equal(job.stepDoneAt.st_2, t0 + 60 * MIN, 'timestamp is still recorded');
  assert.equal(job.stepSamples.length, 1, 'idle gap did not poison samples');

  // Timer stopped and restarted later -> next step measures from NEW session start, not across stop/start
  const tNewSession = t0 + 300 * MIN;
  state.activeTimer = { jobId: job.id, startedAt: tNewSession, pausedAt: null, pauses: [] };
  const s3 = recordStepCompletion(state, job, 'st_3', { now: tNewSession + 8 * MIN });
  assert.ok(s3);
  assert.equal(s3.totalMin, 8, 'measured from new session start, ignoring 240m gap across stop/start');
  assert.equal(s3.startedAt, tNewSession);
});

test('pause subtraction applies during live step completion recording', () => {
  const state = makeFixtureState();
  const job = state.jobs[0];
  const MIN = 60_000;
  const t0 = 20_000_000;
  state.activeTimer = {
    jobId: job.id,
    startedAt: t0,
    pausedAt: null,
    pauses: [{ start: t0 + 4 * MIN, end: t0 + 14 * MIN }] // 10 min paused
  };
  const s = recordStepCompletion(state, job, 'st_1', { now: t0 + 22 * MIN });
  assert.ok(s);
  assert.equal(s.totalMin, 12);
  assert.equal(s.perModelMin, 12);
});

