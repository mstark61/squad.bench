---
name: verify
description: Prove a Squad Bench change works before calling it done. Use after any change to index.html, sw.js, manifest.webmanifest or icons, before opening or updating a PR, and whenever Matthew asks to test, check or verify the app.
---

# Verify Squad Bench

A change is done when you have seen it work on iPhone, iPad and laptop sizes, and the three promises still hold: **it works offline**, **data stays on the device**, and **updates never cost a painter their data**.

## 1. Set up (once per checkout)

```sh
cd tests && npm install --no-audit --no-fund && npx playwright install chromium
```

If the browser download is blocked, as it is in Claude's cloud sessions, use the Playwright version that matches the browser already there:

```sh
npm install --no-save playwright@$(node -p "require('$(npm root -g)/playwright/package.json').version")
```

"Executable doesn't exist" means this step was missed. It is not an app failure.

## 2. While working

Run the tests for the part you changed, from `tests/`:

```sh
node --test recipe-swap-e2e.test.mjs   # one file
node run-tests.mjs unit                # all unit tests, a few seconds
```

## 3. Look at it on every device

From the repo root, in a few seconds:

```sh
node .claude/skills/verify/scripts/smoke.mjs /tmp/shots
```

It opens each tab and Session at iPhone, iPad (both ways up) and laptop sizes. It fails on page errors, content cut off on the right, any request to another site, or an app that won't reopen offline.

It only sees the opening screens with sample data. So also:

1. Drive the changed feature itself in Playwright at 390x844, 820x1180, 1180x820 and 1280x900: use it the way a painter would, then try an empty, a very long and a wrong input.
2. If it saves anything, reload and confirm it is still there. If you changed how data is stored, save data with the version on `main`, then open it with your version and confirm nothing is missing. If the change overwrites or bulk-deletes, confirm a restore point was saved first.
3. Open the screenshots and look at them. Check for clipped buttons, overlaps and unreadable text. If you touched colors, check a light theme as well as a dark one.

## 4. Before a PR

```sh
cd tests && node run-tests.mjs all     # about 4 minutes
```

- A new behavior needs a test. A bug fix needs one that fails without the fix. Files named `*.test.mjs` are picked up automatically, and `*-e2e.test.mjs` means it needs a browser.
- Never delete, skip or loosen a test to get a pass. If a test is wrong, say why.
- If something already fails on `main`, report it separately from your change.

## 5. Report

Tell Matthew what you tried on each device, the test totals, and anything you could not check. Show a screenshot when the look changed.

These runs use Chromium at Apple screen sizes, not Safari. Say so, and ask Matthew to try the preview link on his iPhone or iPad when a change touches the Home Screen app, the status bar or safe areas, the camera or photos, voice control, file sync or the on-screen keyboard.
