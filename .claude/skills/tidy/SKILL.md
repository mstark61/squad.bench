---
name: tidy
description: Clean up Squad Bench by finding unused code and styles, stale docs, and slow, outdated or unreliable tests. Use only when Matthew asks for a tidy, clean-up or code health check. Never start one on your own or put it on a schedule.
---

# Tidy Squad Bench

The goal is code that's easier to work in, with **nothing a painter would notice**. If a clean-up would change what the app does or looks like, it isn't tidying: write it down for Matthew.

## 1. Look

Work through all four, and collect findings before changing anything.

**Unused code and styles**

```sh
node .claude/skills/tidy/scripts/find-unused.mjs
```

These are leads, not proof. For each one, search the whole repo for the name, including names built from pieces, `data-` attributes and tests. If only tests use it, decide whether the test or the code is the leftover. Also look for options and modes that no screen offers, which the script can't see.

**Docs that have drifted**

- Numbers in `README.md` and `FEATURES.md`: catalog paints, achievements, themes, presets. Count them in the code.
- Features described that no longer exist, and features nobody described.
- `docs/ARCHITECTURE.md`: does each module still do what its line says?
- Commands and file names in the skills: do they still work?

**Tests**

- Tests for things the app no longer does, or that only check a removed thing is still gone.
- Near-identical variants that would fail together.
- Slow ones: anything over 5 seconds is usually waiting for something. Find out what. It may be a real problem for painters too: tests stuck behind a pop-up once led to a bug that lost people's recipes.
- Unreliable ones: check failed runs on GitHub. Look for a wait that finishes too early, such as waiting for something already on the page.

**Small problems** seen along the way: console errors, typos, misaligned or cut-off controls.

## 2. Sort

| Finding | Do |
|---|---|
| Stale docs, outdated tests, small bugs | Fix. The `ship` skill says what can merge without asking |
| Unused code and styles | Show Matthew examples in plain words, and remove once he agrees |
| Anything touching saved data, sync, or what the app does | Describe it and ask |

Never delete a test just because it fails or is hard to fix. First check whether anything else covers what it does.

## 3. Change

- One kind of clean-up per branch, so each is easy to undo.
- **Before removing code that's tangled with code still in use, prove nothing changes.** Run the old and new versions on the same few thousand random inputs and compare the results.
- Run the finder again afterwards. Removing one thing often strands another.
- Log removed code in `docs/clean_up.md`, following the entries there: the commit before, what went, how to get it back, and what could break.
- Follow the `verify` skill.

## 4. Report

Tell Matthew what you removed, what you fixed and what needs his decision, with one example of each in plain words. If the code is already in good shape, say so. Don't invent work.
