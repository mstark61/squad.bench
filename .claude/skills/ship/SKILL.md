---
name: ship
description: Take a finished Squad Bench change from branch to live. Use when a change is ready to commit, push, open as a PR, merge or deploy, and when Matthew says ship, publish, merge or make it live.
---

# Ship a Squad Bench change

Merging to `main` puts the change live for everyone within a minute or two.

## What you may merge without asking

Matthew decided this on 25 December 2026:

| Change | What to do |
|---|---|
| Docs, tests and skills | Merge once checks pass |
| Small fixes to code or UI problems found along the way | Merge once checks pass, then tell him what you fixed |
| Anything that changes what the app does | Ask first |
| Anything that changes the overall design | Ask first |

**A fix is small** when the app ends up doing what it was already meant to do, and a painter would only notice that a problem is gone: a cut-off button, a typo, an error in the console.

**Always ask first**, however small the code, about changes to saved data, sync, how paints are matched, sharing links, permissions in this table, new network requests, or removing anything. If you aren't sure which row applies, ask.

"Yes" to one change doesn't cover the next one.

## Steps

1. **Verify.** Follow the `verify` skill. Don't ship on tests alone.
2. **Branch** from the latest `main`. Tell Matthew the name and its preview address first. Naming rules are in `CLAUDE.md`. One topic per branch: keep a fix you found along the way out of the feature you're working on.
3. **Update what describes the change:** `FEATURES.md` for anything a painter would notice, `docs/ARCHITECTURE.md` for modules, `docs/clean_up.md` for anything removed, and the `CACHE` number in `sw.js` if icons, the manifest or `sw.js` changed.
4. **Commit and push.** Use `fix:`, `feat:`, `ui:`, `refactor:`, `test:` or `chore:` and say what changed for the painter.
5. **Open a draft PR:** what changed and why, how it was checked, what wasn't checked, and the preview address. The repo is public, so never describe a security hole that isn't fixed and live yet.
6. **Wait for both checks**, `test` and `Workers Builds`. If one fails, read the log and find out why. Rerun a test at most once, and only if the failure has nothing to do with your change. Tell Matthew it happened.
7. **If it needs his OK,** give him the preview link, what to try and on which device, then stop and wait.
8. **Merge** with squash, only the exact commit that passed.
9. **Confirm it's live:** check that `Workers Builds` and `test` passed on `main`. Then tell Matthew in a sentence or two what changed.

For several PRs, merge one at a time, fixes first. If something goes wrong after a merge, tell him right away and offer to revert it.

## In Claude's cloud sessions

`gh pr` commands don't work there. Use `gh api`:

```sh
R=repos/mstark61/squad.bench
gh api $R/pulls -F draft=true -f base=main -f head=BRANCH -f title="..." -f body="..."
gh api $R/commits/SHA/check-runs --jq '.check_runs[]|"\(.name): \(.status) \(.conclusion)"'
gh api -X POST $R/pulls/N/ccr/ready_for_review
gh api -X PUT $R/pulls/N/merge -f merge_method=squash -f sha=SHA
```
