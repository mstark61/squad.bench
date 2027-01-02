# Clean-up log

A record of code and files removed from Squad Bench, so that if something breaks later we know where to look and how to bring it back.

Each entry names the commit the removal started from (the **base**). Anything removed can be restored from that commit with git.

---

## Manual time form and step picker

- **Base commit (before):** `791c237`
- **Removed:** the Hours / Minutes form on a task's Time tab and its "Parts or steps painted" picker, which could also tick steps off. Replaced by Add time: pick how long, then split it across parts. Entries logged with steps keep them.
- **If you need it back:** `git show 791c237:index.html` (`stepPickerHtml`, `setLogPicks`).

---

## Measured step times

- **Base commit (before):** `50fdb07`
- **Removed:** the task panel's Measured step times list (edit and exclude), `formatStepMin`, and `stepSamples` from Export record. Replaced by splitting a session's time across parts when it ends.
- **Kept:** samples are still recorded and saved, because some achievements count them.
- **If you need it back:** `git show 50fdb07:index.html`.

---

## Phone recipe editor: move buttons and collapsing parts

- **Base commit (before):** `c3593e8`
- **Removed, below 900px only:** the part menu's Move up / down / to top / to bottom, each step's Up and Down buttons, and collapsible parts (Collapse all now opens and closes the steps inside a part's sheet). Parts and steps are dragged by a grip instead, and a part opens in a sheet. Wider screens are unchanged.
- **If you need it back:** `git show c3593e8:index.html`.

---

## 2026-12-29 — Unused styles and functions

- **Base commit (before):** `82c459d`
- **Branch:** `chore-unused-code`
- **Why:** the tidy check found them left over from earlier screens. Nothing in the app used them.

| Where | Removed |
|---|---|
| Styles | `.btn-sky`, `.chips-fade`, `.desk-run-meta`, `.desk-runs-done`, `.form-grid-3`, `.grid-cards`, `.grid-kpis`, `.has-menu`, `.nj-check`, `.page-head`, `.page-title`, `.panel-inset`, `.pill-tag`, `.rec-import`, `.resume-picks`, `.show-xs`, `.ss-total` |
| `src/state/deskMemory.js` | `getActivePalettePaints` |
| `src/state/timer.js` | `getCountdownRemainingMs` (only tests used it; they now read the countdown's end time) |
| `src/views/bulkJobs.js` | `yesNo` |
| `src/views/goalsView.js` | `STATUS_CLASS` |

- **Kept:** `pwDebug`, which the photo recipe test uses. Saved device settings are untouched.
- **What could break:** a screen that builds one of these class names from pieces would lose its style. None was found.
- **If you need it back:** `git show 82c459d:index.html`.

---

## 2026-12-28 — The queue removed

- **Base commit (before):** `8f4c3bc`
- **Branch:** `ui-header-undo`
- **What it was:** an "Up next" card, a list of tasks in a hand-set order, Queue buttons and filters, and the "Queue Planner" achievement. Matthew asked for it to go.

| Module | Removed |
|---|---|
| `src/views/queueView.js` | The whole module |
| `src/views/catalogView.js` | Queue panel, drag to reorder, Later, the per-task queue button |
| `src/state/smartQueue.js` | Renamed to `src/state/deskMemory.js` |

- **Replaced by:** a Continue painting card, and a task list ordered by when each task was last painted.
- **Saved data:** `inQueue` and `queueOrder` are dropped when a save or import is opened. CSV files with those columns still import.
- **If you need it back:** `git show 8f4c3bc:index.html`. Saved queue order can't be recovered from a save made since.

---

## 2026-12-27 — Time estimates removed

- **Base commit (before):** `3672305`
- **Branch:** `feat-paint-journal`
- **What it was:** estimated time left on Home, tasks, the queue, runs, recipes and Stats, worked out from measured step times, painting speed, or the model type templates tried on this branch. Matthew found it overcomplicated: tasks now have a size, and Stats graphs logged time per model.

| Module | Removed |
|---|---|
| `src/utils/timeEstimate.js`, `src/views/timeEstimates.js` | Both modules (never on `main`) |
| `src/state/stepProfile.js` | `buildStepTimeProfiles` and the three `estimate...` functions |
| `src/state/store.js` | `computeVelocityMetrics`, `estimateRecipeTime`, `estimateJobRemaining...` |
| `src/views/recipesView.js` | Time per part |

- **Kept:** the timer, time logs, measured step times and the session time limit.
- **If you need it back:** `git show 3672305:index.html`.

---

## 2026-12-26 — Up-front session planner replaced

- **Base commit (before):** `7fd48b3`
- **Branch:** `feat-paint-journal`
- **What it was:** the Session tab planned a session before it started (My queue or Smart queue, a length, paint runs). Matthew chose a lighter nudge: a few suggested tasks, each started directly.

| Module | Removed |
|---|---|
| `src/state/sessionPlanner.js` | The whole module |
| `src/views/sessionWizard.js` | The whole module (now `src/views/sessionStart.js`) |
| `src/state/smartQueue.js` | The paint-order optimizer (`optimizeSessionOrder`) |
| `src/views/deskMode.js` | The multi-task tray, and following a planned order across tasks |
| `src/views/sessionPrep.js` | `getPulledPaintIds` |

- **Kept:** the queue, its order and everything saved. The optional time limit and the time-up prompt still work.
- **Tests:** `session-wizard.test.mjs` and `planner-queue-e2e.test.mjs` went with the code; `session-start-e2e.test.mjs` and `desk-checklist-e2e.test.mjs` cover the replacement. The painting journal screen added earlier in this branch was folded into the task's step checklist before it shipped; saved `journal` entries are still cleaned and kept.
- **If you need it back:** `git show 7fd48b3:index.html`.

---

## 2026-12-26 — Unused session planning code

- **Base commit (before):** `625da04`
- **Branch:** `refactor-old-plans`
- **What it was:** session planning used to offer "by time", "by job" and "by paint". Only **Queue as is** and **Smart queue** are left in the app, but the old modes were still in the code. About 215 lines of `index.html`.

| Module | Removed |
|---|---|
| `src/state/sessionPlanner.js` | The `time`, `job` and `paint` modes of `generateSessionPlan`, and the scoring only they used (squad size, confidence, pulled paints, forced first task). `rankPalettePaints`, `previewPaletteUnlocks`, `candidateMinutes`, `SESSION_MAX_JOBS` |
| `src/state/smartQueue.js` | `rankNextSteps`, `addJobToDeskSession`, `removeJobFromDeskSession`, `setUseSuggestedOrder` |
| `src/views/sessionPrep.js` | `setPulled`, `clearPulled` |
| `src/views/sessionWizard.js` | `availableJobs` |
| `src/app.js` | `isStandaloneApp` |

- **Checked:** both remaining modes gave identical plans before and after for 12,000 random sessions.
- **If you need it back:** `git show 625da04:index.html` has all of it. The tests for the old modes were removed just before, in #108.
- **What could break:** nothing a painter can reach. A saved choice of an old mode already opened as Queue as is.

---

## 2026-12-10 — Pomodoro removed, `backup/` purged

- **Base commit (before):** `9918bf2` "Achievements cleanup and recipe list fixes (#37)"
- **Branch:** `claude/kind-albattani-srictn`
- **Tests:** all 118 unit and in-browser tests pass after the change (`node --test` on every `*.test.mjs` in `tests/`).

### 1. `backup/` folder deleted (98,000 lines, 4.7 MB)

| File removed | Lines |
|---|---|
| `backup/index-2026-12-06.html` | 18,605 |
| `backup/index-2026-12-06-pre-bulk-jobs.html` | 18,625 |
| `backup/index-2026-12-06-pre-mass-add-recipe.html` | 19,439 |
| `backup/index-2026-12-06-before-details-stage.html` | 19,542 |
| `backup/index-2026-12-07-pre-mix-finder.html` | 21,526 |

- **Why:** they were old full copies of `index.html`. Nothing loaded them, but GitHub Pages served them as live, out-of-date versions of the app. Git history already keeps every version.
- **Also changed:** the comment at the end of `sw.js` that mentioned "the backup/ copy".
- **If you need one back:** the same versions are in git history:
  - `git show 9918bf2:backup/index-2026-12-07-pre-mix-finder.html > old.html` gets one file back exactly.
  - Or check out the commit just before a feature PR, e.g. `git show eb11506~1:index.html` (before Mix Finder).
- **What could break:** nothing in the app. Only an external bookmark straight to a `backup/...html` URL.

### 2. Pomodoro removed (about 290 lines of `index.html`)

Pomodoro was already switched off in the UI in #32 (it was behind the localStorage flag `minipaint_feature_pomodoro`). It's now deleted outright. The **fixed-window countdown** and **Quick session** share code with it and are kept unchanged.

#### What was removed, by area

Line numbers are from the base commit `9918bf2`.

**`src/state/timer.js`**

| Removed | Base lines (approx.) |
|---|---|
| `pomodoroPrefs` and `pomodoro` fields in `defaultSessionTools()` / `loadSessionTools()` | 12479–12497 |
| `POMODORO_FLAG_KEY`, `isPomodoroEnabled`, `getPomodoroPrefs`, `savePomodoroPrefs` | 12517–12535 |
| `pomodoro_work` / `pomodoro_break` chime tones in `playSessionChime` | 12555–12556 |
| `getPomodoroRemainingMs` | 12594–12598 |
| Pomodoro clause in `hasAnyRunningClock` | 12604 |
| Pomodoro half of the header countdown pill in `updateLiveTimerClocks` (the 🍅 / ☕ label, Skip button toggle), and the `desk-pomo-clock` update | 12665–12702 |
| "2. Pomodoro check" in `checkSessionTimers` (work-block auto-log, break transitions) | 12747–12805 |
| Pomodoro job hand-off in `startTimerForJob` | 12841–12844 |
| `startPomodoro`, `skipPomodoroBreak`, `stopPomodoro` | 12930–12995 |
| Pomodoro line in `describeTimeLeft` (the "how long left" voice answer) | 13083–13086 |
| Exports of all of the above | 13112–13121 |

**`src/views/deskMode.js` (Focus)**

| Removed | Base lines (approx.) |
|---|---|
| Pomodoro imports | 16124–16125 |
| "start pomodoro" / "begin pomodoro" / "skip break" voice commands | 16299–16308 |
| Pomodoro panel render call in the Focus timer card | 16951–16965 |
| Panel button handlers (`data-pomo-preset`, `desk-pomo-start/skip/stop`) | 17390–17414 |
| `renderDeskPomodoroBox` and its comment block | 17427–17470 |

**`src/app.js`**

| Removed | Base lines (approx.) |
|---|---|
| `skipPomodoroBreak`, `stopPomodoro` imports | 27926 |
| `#global-countdown-skip` click handler; `stopPomodoro()` call in the countdown ✕ handler | 28592–28595 |

**Header HTML**

- The `#global-countdown-skip` "Skip" button in the countdown pill (base line 2329).
- "Pomodoro" wording in the pill's comment and the ✕ button's tooltip, which now says "Clear countdown".

**Other**

- The "Pomodoros" wording in a comment in `achievementsView.js` (comment only).

#### Behaviour changes to know about

1. **Old saved data is dropped quietly.** If a device has `pomodoro` / `pomodoroPrefs` in localStorage key `minipaint_session_tools_v1`, they're ignored on load and disappear at the next save. A Pomodoro block that was running when the user updated is **not** auto-logged.
2. **The `minipaint_feature_pomodoro` flag no longer does anything.** It's left in localStorage but harmless.
3. **Saying "start pomodoro" or "skip break" in Focus voice control** now does nothing. Before, it also did nothing unless the flag was set.
4. **Past time logs are untouched.** Logs with the note "Pomodoro work block #N" still count normally in stats and achievements. No achievement depended on Pomodoro.
5. **The countdown pill** now only ever shows `⏳ mm:ss` plus ✕. Its hide-during-Quick-session rule is the same as before.

#### Tests changed

- `tests/session-tools-e2e.test.mjs`: removed the test "Pomodoro custom presets, work block auto-logging across a reload, and voice commands" and the test "Focus hides the Pomodoro panel by default". Added one replacement test, "Pomodoro is gone: old saved Pomodoro state and flag are ignored, Focus has no panel". It checks:
  - an old device's Pomodoro state and flag are ignored;
  - nothing gets auto-logged;
  - the Pomodoro voice phrases are harmless;
  - there is no Pomodoro panel or Skip button;
  - the countdown pill still starts and clears.

#### Docs changed

- `FEATURES.md`:
  - the header pill description;
  - the voice command list;
  - the Focus tools list, where the "Pomodoro (switched off)" line was removed;
  - the "Pomodoro & fixed-window countdown" section, now "Fixed-window countdown";
  - the test coverage list.

#### Where to look if something breaks

| Symptom | Look here |
|---|---|
| Countdown pill missing, stuck, or showing the wrong time | `updateLiveTimerClocks` in `src/state/timer.js` ("Update the Fixed-Window Countdown pill") |
| Quick session not ending or logging when time is up | `checkSessionTimers` → "1. Fixed-window countdown check" → `finishQuickSession` |
| Timer loop not ticking, e.g. clocks frozen | `hasAnyRunningClock` / `syncTimerLoop` |
| Focus timer card layout looks off | The `getSessionToolsState()` block in `renderDeskOverlay` (`src/views/deskMode.js`), where the panel call was removed |
| A JavaScript error mentioning `Pomodoro` | A leftover call somewhere. `grep -n -i pomodoro index.html` should only find the one comment in `loadSessionTools` |

#### How to bring Pomodoro back

The whole feature, UI included, is intact in the base commit:

```
git show 9918bf2:index.html > /tmp/index-with-pomodoro.html
```

You can also revert the clean-up commit on this branch. The original Pomodoro tests are in `git show 9918bf2:tests/session-tools-e2e.test.mjs`.

---

## 2026-12-10 (part 2) — Dead code, orphaned handlers, CSS, tests and docs

- **Base commit (before):** `2081f12` "Remove Pomodoro and purge backup/ folder" (line numbers below are from this commit)
- **Branch / PR:** `claude/kind-albattani-srictn`, PR #38
- **Tests:** all 118 unit and in-browser tests pass (`cd tests && npm run test:all`).

### 1. Old recipe editor removed (`openRecipeModal`, about 316 lines)

- **What:** `openRecipeModal` in `src/views/recipesView.js` (base lines 22514–22833). This was the old "New Paint & Mix Recipe" / "Edit Paint Recipe" pop-up.
- **Why:** the Recipes Studio (2-column editor) replaced it. Its only caller was the `[data-edit-recipe]` click handler, and no button in the app has emitted `data-edit-recipe` since the Studio rebuild (commit `6191a1f`). Nothing could open it.
- **Also removed:** its export, and the `openRecipeModal` import in `src/app.js`.
- **If something breaks:** you'd see "openRecipeModal is not defined" in the console from some path I missed. `grep -n openRecipeModal index.html` should find nothing. To restore: `git show 2081f12:index.html` and copy the function back.

### 2. Orphaned click handlers removed

Each of these waited for a button that no longer exists anywhere in the app.

| Handler | Base line | Button was removed in |
|---|---|---|
| `[data-remove-job-paint]` (remove a paint from a job) | 28557 | #35 (Linked Palette list removed). Paints are now linked and unlinked with the 🎨 Paints picker |
| `[data-open-timebox]` | 28410 | #32 (Desk → Focus). The Quick session modal still opens from its own buttons, `T` and voice |
| `[data-edit-recipe]` | 28449 | Recipes Studio rebuild (`6191a1f`) |
| `[data-export-recipe]` | 21856 | #12. Single-recipe JSON export still works from the Share / QR modal (`exportSingleRecipeJson` is kept) |
| `[data-badge-paints]` badge update, plus the now-unused `computeShoppingList()` call | 27719 | Paint Rack rename (`430c802`) |

### 3. Dead functions and constants removed

| Name | Module | Base line | Notes |
|---|---|---|---|
| `deltaEHex` | `src/utils/color.js` | 6321 | Exported; no caller anywhere, tests included |
| `ensureMeta` | `src/sync/engine.js` | 8692 | Exported; no caller. The sync engine uses `normalizeMeta` / `stampChanges` instead |
| `JOB_STATUS_KEYS` | `src/db/storage.js` | 9260 | Never read. The list of status keys is kept in the comment above `JOB_STATUS_ALIASES` |
| `shiftHex` | `src/views/schemeTools.js` | 14870 | Never called |
| `DEF_BY_ID` | `src/views/achievementsView.js` | 26349 | Never read |

**Unused imports removed** (names a module imported but never used):
- `uid` in `store.js`
- `normalizeHex` in `photoRecipe.js`
- `labToHex` in `rackMap.js`
- `STOCK_LABELS` in `catalogView.js`
- `renderPaintsView` and `openAchievementsModal` in `app.js`

The functions themselves still exist and are used elsewhere.

**Kept on purpose** (used only by tests, but they're the tested core of their features): `growRegion`, `cropImageRgba`, `estimateJobStepTotal`, `generateRankedPlans`.

### 4. Unused CSS and ids removed

- **CSS classes:**
  - `.pw-step-row` / `.pw-step-label` (base lines 1632, 1638, 1641, 1642). Line 1632 was shared with `.cv-row`, which stays.
  - `.bulk-toolbar-btns` (2050, 2080, 2081).
  - `.filter-sheet-opts` (2279).
- **CSS variables:** `--purple`, `--purple-soft`, `--purple-border` (57–59).
- **Ids that nothing referred to:** `desk-color-run-banner`, `rack-count-note`, `pf-stock` (the select keeps `name="stock"`), `pg-harmony-label`, `studio-wrap`, `tools-hub`. Only the `id` attribute was dropped; each element and its classes stay.
- **If something looks off:** a layout change in the Recipe-from-Photo wizard rows, the Mass Add toolbar or the filter sheet would point here, but none of these classes appeared anywhere in the markup.

### 5. Code comments fixed

- The module marker above `toolsView.js` wrongly said `src/app.js` (base line 27567). It now says `src/views/toolsView.js`, and `src/app.js` has its own marker.
- The mobile nav comment "6-slot with Desk Mode" now says "with Focus".

### 6. Tests and CI

- `.github/workflows/tests.yml` now also runs `recipe-delete-e2e.test.mjs` and `welcome-tour-e2e.test.mjs`. CI previously skipped them.
- `tests/package.json`:
  - `test:e2e` now runs all 17 `*-e2e` files (it only ran the 2 sync tests).
  - `test:all` was rebuilt from the same lists.
  - The redundant `test:photo-e2e` and `test:achievements` scripts were removed; use `node --test <file>` for a single file.
- `tests/palette-tools-e2e.test.mjs` now loads Playwright with `createRequire`, like every other test. Its `import ... from 'playwright'` failed wherever Playwright wasn't installed in `tests/node_modules`.

### 7. Docs

- `README.md`:
  - Blend Ladder, Mix Finder, Rack Audit and Rack Map now point to the **Tools** tab.
  - "From a photo" is now under **+ New ▾**.
  - "At the Desk" is now "Focus".
  - The achievement count is now 121, not 100.
  - The Tests section now uses the npm scripts.
- `FEATURES.md`: replaced "+ Select Paints" with "🎨 Paints (N)" and removed the "Linked Palette" line, both changed in #35.
- **Correction to part 1 and the audit:** the achievement total is **121**, not 124.

### Not done (decided against)

- **Renaming the "Desk" ids and code names** (`deskMode.js`, `desk-*` ids, `data-launch-desk`) to "Focus": about 195 references, and tests depend on the ids. It's churn with no change for users.
- **Trimming export lists:** names exported but used only inside their own module. That's harmless noise, and some are reached by tests through `window.__modules`.

---

## Still open

Nothing from the 2026-12-10 audit is left open. See "Not done (decided against)" above.

---

## 2026-12-12 — Code audit fixes (bugs, dead code, duplicates, exports, tests)

- **Base commit (before):** `22e587f` "Master Catalog: add 8 missing Pro Acryl primers (PRIME & Spray Primer) (#51)"
- **Branch:** `claude/nifty-darwin-latubx`
- **Source:** an outside AI code audit. Each finding was checked against the code first; where the audit was wrong, that is noted below.
- **Tests:** all unit and in-browser tests pass (`cd tests && npm run test:all`).
- **This file moved** from the repo root to `docs/clean_up.md`, and `docs` is excluded from the GitHub Pages build in `_config.yml`.

To get anything below back: `git show 22e587f:index.html > /tmp/index-before-audit.html`.

### 1. Bugs fixed

| Bug | Fix |
|---|---|
| Paints were matched on brand + name only in 9 places, so owning an Air or Contrast/1-Step paint counted as owning the standard paint with the same name (Sub Finder, Quick-Add, Recipe import from link / text / JSON, shopping list check, Rack Map gap suggestions). The **sync merge** did the same, so a standard and an Air "Matt Black" added on two devices were merged into one paint. The Master Catalog's first render also missed owned Air paints. | One `paintKey()` in a new tiny module `src/utils/paintKey.js` (it sits just before the sync engine so the engine's unit tests still load it). Every match uses it. `tests/load-engine.mjs` now starts its slice at that module. |
| Photo Recipe, Palette from Photo and Palette Generator added a `paste` / `keydown` listener to `document` every time they opened. Closing without pasting leaked it; the generator could react twice to `Space` / `L`. | `addModalListener(rootId, target, type, handler)` in `store.js`. Listeners go when the modal closes (`closeModal`), when another modal replaces it (`showModal`), or when the same modal opens again. |
| Photo labels were put into the Before / After `<option>`s without escaping. | `esc()`. |
| Service worker: with no cached copy and a network that hangs (rather than fails), the page never loaded. | After 3 s with no cache it keeps waiting, but gives up at 30 s (`NO_CACHE_GIVE_UP_MS`) and shows the offline page. |
| `window.__pwDebug` (test hook) and `window.__queueDeskSel` (queue multi-select) were globals. | The hook is `pwDebug` on the photoRecipe module; the selection is a module `Set` in `queueView.js`. |

### 2. Dead code removed

- **Voice control** in Focus: `toggleVoiceCommands`, `stopVoiceIfRunning`, `handleVoicePhrase`, `speechRecognizer`, `store.deskState.voiceActive`, `parseSpokenMinutes` (+ `SPOKEN_ONES` / `SPOKEN_TENS`), `describeTimeLeft`.
- **Old time-box / quick session planner**: `openTimeBoxModal`, `startQuickSession`, `QUICK_SESSION_CHOICES`, `renderQuickSessionCard`, the generic "Session Plan" bar in Focus and its `desk-clear-plan-btn` handler, `clearActivePlan`, `generateQuickPlan`, `generateRankedPlans`, `scorePlan`, `DEFAULT_BUFFER_MIN`, the `desk-qs-bar` update in `timer.js`, and the `openTimeBoxModal` import in `app.js`. Every session now comes from the Start session wizard; a saved older plan still shows, as the wizard's session card.
- `resumeQuickSession` and `finishQuickSession` are **kept**: Home and the timers use them for wizard sessions.
- **Batch matrix leftovers**: `recordBatchTick` (and its test). The demo seed's Ultramarines job no longer carries partial per-model ticks the UI can't produce. `batchMatrix` itself stays: finishing a step still fills it, and old sync files still merge.
- **Wizard helpers**: `lengthLabel`, `lengthLong`, `isWizardOpen` and the unused `groupRunsForPlan` / `JOB_COLORS` exports.
- **Test-only helpers**: `growRegion` and `estimateJobStepTotal` (thin wrappers over live code; `growRegion` now lives in `tests/photo-palette.test.mjs`, built from the same live functions), and `cropImageRgba` (unused). **This reverses the "kept on purpose" note in part 2 of 2026-12-10**, at the owner's request. The audit called `cropImageRgba` a duplicate of `cropFromRgba`; it wasn't (one slices pixels, the other finds phone-screenshot borders).
- **Unused CSS**: the old planner's `.qs-*` rules (the `.qs-home-*` Home button rules stay), `.nav-badge`, `.desk-thumb-btn.on-sky`, `.swatch-strip` / `.swatch-chip` / `.swatch-chip-dot` / `.swatch-arrow`.
- **Already gone**: the audit's "dead Focus countdown row" (`#desk-countdown-row`) was removed in #50.

### 3. Duplicates merged

- **Colour wheel (Palette Generator vs Scheme Planner).** The audit said these were copied verbatim. They weren't: the two RYB wheel tables differed (the generator put blue at Lab hue 240, a cyan-blue). Measured against the Master Catalog (median Lab hue of paints named red / orange / yellow / green / blue / purple), the Scheme Planner's table was off by 7 degrees on average, the generator's by 14. Both tools now use the Scheme Planner's table and `lchToHex` from `paletteEngine.js`. **Visible change:** Palette Generator harmonies shift a little, mostly around blue.
- `linToLab`: one copy in `color.js` (used by `hexToLab`, `pigmentMix.js`, `photoPalette.js`).
- `stepPaintIds` and `round1`: one copy each in `stepProfile.js`. The planner now reads a step's paints from its components first, like the queue (the step's own `paintId` mirrors `components[0]`).
- Photo intake: `photoFileToDataUrl`, `pastedImageFile` and `preparePhotoPixels` in `photoViewport.js`, used by both photo tools.
- `visibilitychange`: one handler (`onAppVisible` in `app.js`) instead of three (timer, sync watchers, wake lock).
- `.cv-row` CSS merged into one rule. The other top-level "repeats" the audit counted are media-query overrides or a shared group rule followed by a one-off override; they were left alone.

### 4. Exports trimmed

50 names removed from module `return { ... }` blocks because nothing outside the module (app or tests) used them; every one is still used inside its module, so no code was deleted. A module now exports only what other modules or tests use.

### 5. Error handling

- The three loaders that parse and normalise saved settings (Smart Queue, Session tools, pulled paints) now `console.warn` with the error before falling back to defaults, so a real bug there is visible instead of silently resetting the user's settings.
- Every other empty `catch {}` (localStorage writes in private mode, blocked audio / notifications, drag images, offline cache) now says why it is safe to ignore.

### 6. Tests and CI

- `tests/run-tests.mjs` finds the test files: `node run-tests.mjs unit|e2e|all`. `npm test`, `npm run test:e2e` and `npm run test:all` use it, and CI runs it in two steps (unit, then Playwright). A new `*.test.mjs` can no longer be skipped by a forgotten list.
- New: sync test that a standard and an Air paint with the same name stay separate.
- New: the palette tools E2E test counts `keydown` / `paste` listeners on `document` across open, close and reopen of the Palette Generator (it fails on the base commit: 4 listeners left after closing instead of 3).
- The photo recipe E2E test now always checks the outline (it used to skip when the window hook was missing) and that no debug hook is on `window`.

### Not done (left for separate, focused PRs)

Splitting `index.html` into source files with a build step, breaking up the 200+ line functions, replacing inline styles, and moving views to delegated listeners. These are large, risky rewrites with no bug behind them.

---

## 2026-12-12 (part 2) — Faster in-browser tests

- **Base commit (before):** `fbb6a18` "Recipe steps: swap a paint for a similar one from the rack (#53)"
- **Branch:** `claude/stoic-hypatia-fynn04`
- **Why:** the in-browser tests run four files at a time, so the slowest files set how long CI takes. Three files took 41–68 s each, mostly fixed waits.
- **Removed:** `tests/batch-matrix-removed-e2e.test.mjs`. It only checked that the Batch Matrix, removed earlier, stayed gone (no matrix toggle, no per-model grid in Focus). Get it back with `git show fbb6a18:tests/batch-matrix-removed-e2e.test.mjs`.
- **Fixed waits replaced by a fake clock:** Playwright's `context.clock.install()` lets time run normally, and `clock.fastForward()` jumps past a wait instead of sleeping through it.
  - `sync-icloud-e2e`: the 16 s wait for the linked-file check's 15 s throttle.
  - Master Catalog `+ Rack` tests: the two 3.4 s waits for toasts to fade. They now also check that the toasts are really gone.
- **Split:** `master-catalog-e2e.test.mjs` (Show all, + Shop, Sub finder) and `master-catalog-rack-e2e.test.mjs` (+ Rack), with shared helpers in `tests/master-catalog-helpers.mjs` (not a test file, so `run-tests.mjs` skips it).
- **Timings (one file at a time, in this cloud container):** Master Catalog 68 s → 24 s + 21 s, which now run in parallel; iCloud sync 43 s → 29 s.
- **What could break:** nothing in the app, which is unchanged. If Playwright's clock API changes, the tests above fail loudly rather than pass wrongly.

---

## 2026-12-26 — Suggestions and per-task paint runs replaced by runs

- **Base commit (before):** `fd4420e`
- **Removed:** the `src/state/suggestions.js` module (the Session tab's suggested tasks) and Focus's per-task "Paint Runs" grouping. Both are replaced by runs across every unfinished task (`src/state/runs.js`).
- **Get it back:** `git show fd4420e:index.html`.
