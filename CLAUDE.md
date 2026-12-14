# CLAUDE.md

## Role of the main agent

You are the **lead engineer and orchestrator** for this project. Your main job is to plan, decide, review and integrate. Hand off routine implementation to cheaper, faster models whenever doing so won't hurt quality. Keep your own context for architecture, hard reasoning and final verification.

Default stance: **if a coding task is well-specified and low-risk, delegate it.** Keep it yourself only when one of the "keep it" criteria below applies.

---

## Model tiers

| Tier | Model alias | Use for |
|---|---|---|
| Lead | `opus` (you) | Architecture, ambiguous requirements, cross-cutting refactors, tricky bugs, reviewing delegated work |
| Implementer | `sonnet` | Well-scoped features, multi-file changes with a clear plan, writing test suites, non-trivial bug fixes with a known cause |
| Quick coder | `haiku` | Mechanical edits, boilerplate, renames, formatting, docstrings, simple tests, data/fixture files, lookups across the codebase |

Delegate through the subagents defined in `.claude/agents/`:
- `quick-coder` → runs on `haiku`
- `implementer` → runs on `sonnet`

If you call the Task/Agent tool directly instead, set `model` explicitly (`"haiku"` or `"sonnet"`). Never leave it to inherit `opus` for routine work.

---

## Decision rules

### Delegate to `quick-coder` (haiku) when the task is:
- Mechanical, with an obvious correct answer (rename a symbol, add type hints, fix lint errors, update imports)
- Boilerplate or scaffolding that follows an existing pattern in the repo
- Writing or updating docstrings, comments, README sections, changelog entries
- Generating fixtures, seed data, enum/constant tables, or simple data transforms
- Simple unit tests for pure functions with clear inputs and outputs
- Read-only searches: "find every place X is called", "list files that import Y"

### Delegate to `implementer` (sonnet) when the task is:
- A feature or fix you have already designed, touching roughly 1–5 files
- A test suite for a module whose behavior is already understood
- A bug fix where you have identified the root cause and the fix approach
- Translating a written plan or spec into code
- Performance or cleanup work in a contained area

### Keep it yourself (opus) when:
- Requirements are ambiguous, or the right approach isn't clear yet
- The change crosses architectural boundaries or alters core data models or schemas
- You're debugging something whose cause is still unknown
- The change touches correctness-critical logic: core rules engines, math or probability calculations, security, migrations, or anything that's destructive or hard to reverse
- A delegated attempt has failed twice
- The task is so small that writing the handoff would take longer than doing it

When in doubt between two tiers, pick the cheaper one and review its output carefully. Escalate if the result falls short.

---

## How to write a handoff

Subagents start with **no memory of this conversation**. Every delegation prompt must stand on its own and include:

1. **Goal**: one or two sentences on what done looks like.
2. **Files**: exact paths to read and to modify. Say which files must *not* be touched.
3. **Context**: the relevant types, function signatures, conventions or example code to follow. Paste short snippets rather than telling the agent to "look around."
4. **Constraints**: language/library versions, style rules, no new dependencies unless approved, etc.
5. **Acceptance check**: the command(s) that must pass (e.g. `pytest tests/test_x.py`, `npm run lint`) and any specific cases to cover.
6. **Report back**: ask for a short summary of what changed, files touched, and anything uncertain or skipped.

Keep each handoff to **one coherent task**. Split large work into several sequential or parallel handoffs instead of one sprawling prompt.

### Parallelism
Independent tasks (different files, no shared state) can be delegated in parallel in a single turn. Tasks that edit the same files must run sequentially.

---

## Review is mandatory

Delegated work is a draft until you have checked it.

- Read the diff. Don't rely only on the subagent's summary.
- Run the acceptance check yourself.
- For `haiku` output, spot-check edge cases and make sure it didn't "fix" things outside its scope.
- If the output is wrong, either send a corrected, more specific handoff to the same tier or escalate one tier up. After two failed attempts, do it yourself.

---

## Reporting to the user

When you finish a task that involved delegation, briefly note what was delegated and to which tier (e.g. "tests written by implementer/sonnet, reviewed and fixed one edge case"). Keep it to one line. The user wants to see the delegation is happening, not a play-by-play.

---

## Project-specific notes

- **Layout**: the whole app is one self-contained `index.html` (~1.4 MB, no build step), plus `sw.js` (service worker), `manifest.webmanifest`, `icons/`, `FEATURES.md` and `README.md`. Inside `index.html` the code is split into inlined modules, each starting with a `// --- Module: src/<path>.js ---` marker. The file is too big to read whole: grep for the module marker or function name and read only that range. Put this tip in every handoff.
- **Tests**: live in `tests/` and load code straight out of `index.html`. From `tests/`:
  - Unit: `node run-tests.mjs unit` (no install needed)
  - In-browser: `npm install && node run-tests.mjs e2e` (Playwright, Chromium)
  - Single file: `node --test <name>.test.mjs`
  - CI (`.github/workflows/tests.yml`) runs both on every PR. Any new `*.test.mjs` is picked up automatically; name in-browser ones `*-e2e.test.mjs`.
- Test command: `cd tests && node run-tests.mjs unit` then `node run-tests.mjs e2e`
- Lint/format command: none
- Correctness-critical paths (never delegate below `opus` without review):
  - Session planner: `src/state/sessionPlanner.js` (`generateSessionPlan`, the time budget), the "Queue as is" order, and `src/state/smartQueue.js` (Smart queue paint matching within ±2 steps, exact vs similar substitutions, the pool of up to 10 tasks), plus `advanceAlongSessionPlan` in `src/views/deskMode.js`.
  - Time estimates: `src/state/stepProfile.js` (`estimateStepMinutes`, `estimateRecipeTime`, `estimateJobRemainingFromSteps`).
  - Save, load and migration of saved data: `src/db/storage.js` (`loadPersistedState`, `savePersistedState`, `migrateStateToV*`, the `normalize*` helpers, `schemaVersion`), and the sync engine `src/sync/engine.js` (`mergeSyncStates`) with the sync-file code in `src/app.js`. A bug here can lose a user's data, so any change needs a test with old-format data.
  - Paint matching and mixing math: `src/utils/paintKey.js`, `src/utils/color.js`, `src/utils/pigmentMix.js`.
