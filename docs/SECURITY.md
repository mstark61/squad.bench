# Squad Bench: security

Read this before touching imports, sharing, sync, saving, or anything that puts text on the page. It says what to protect, what to be suspicious of, and what not to worry about.

## What we protect, in order

1. **The painter's saved work.** There is no account, so their device may hold the only copy.
2. **Their privacy.** Tasks, notes and photos never leave the device unless they share them.
3. **The page itself.** Code that runs in the page can read and change everything saved, so nothing from outside may ever run as code.

## Where outside content gets in

Treat all of these as if a stranger wrote them:

| Source | Risk |
|---|---|
| `#recipe=` and `#palette=` links | Highest: opening the link is enough |
| Sync and backup files (merge, replace, linked file) | High: they hold every field, including photos |
| Recipe `.json` files, CSV files, pasted text | Medium |
| Photos picked by the painter | Low: decoded as images only |

A file from the painter's own iCloud counts too. Someone may have sent it to them.

## Rules

- **Escape everything.** Any value placed in an HTML string goes through `esc()`, including ids, colors, photo addresses and values that "should" be numbers. Or set it with `textContent`.
- **Clean on the way in.** Every import goes through `migrateStateToV2`. It keeps unknown fields, so give each new field a type or a list of allowed values there.
- **Colors** go through `normalizeHex()`.
- **Images must be embedded** `data:image/` data. A web address would tell another site when the painter opens the app.
- **Ask before applying.** Links and merges show what will change, and the painter confirms. Save a restore point before overwriting.
- **Never fail silently.** If a save doesn't work, tell the painter.
- **No new network requests.** The only one allowed is the read-me fallback to GitHub, which sends nothing about the painter. Adding another needs Matthew's yes.
- **No outside code.** No CDN scripts, fonts, analytics or packages in the app.
- **No secrets.** The repo and everything in `index.html` are public. Never commit keys, tokens or a real painter's data.

## What not to worry about

- Someone holding the painter's unlocked device, or editing their own data with browser tools.
- Logins, passwords, sessions or a server. There aren't any.
- Copying the app or its paint catalog. Both are public.
- Cheating at achievements.

Don't add warnings, confirmations or limits for these.

## Checking a change

If a change adds an import, or a new field that gets shown, extend `tests/import-safety-e2e.test.mjs`: put `"><img src=x onerror="window.__ran = true">` in the field, import it the way a painter would, open the screen that shows it, and confirm nothing ran and nothing was requested.

## If you find a hole

Tell Matthew before writing it up anywhere public, including a PR or issue. Fix it first, then describe it.
