# Product principles

Read `docs/PRODUCT.md` before adding, changing or removing a feature. Its three promises come first.

Read `docs/SECURITY.md` before touching imports, sharing, sync or saving, or putting new content on the page.

Read `docs/DESIGN.md` before changing how anything looks, moves or reads.

Read `docs/ARCHITECTURE.md` before working in `index.html`. Use its map to find the right module instead of reading the whole file.

# Branch naming

Every branch gets its own Cloudflare preview URL: `<branch>-squad-bench.mstark61.workers.dev`. So branch names must be short and URL-safe.

- Format: `<type>-<topic>`, e.g. `feat-paint-search`, `fix-queue-sort`, `ui-recipe-cards`
- Types: `feat`, `fix`, `ui`, `refactor`, `test`, `chore`
- Lowercase letters, numbers and single hyphens only. No slashes, underscores, dots, dates, ticket numbers or random suffixes
- Topic is 1-3 words; whole name 20 characters or fewer
- The long-lived testing branch is named `preview`; never rename or delete it, or `main`
- Before creating a branch, tell Matthew the name and the preview URL it will get
- If a branch already exists with a long name, suggest a short rename before pushing

# Cloudflare previews

- The Worker must stay named `squad-bench`; `name` in `wrangler.jsonc` has to match it
- Branch builds use Workers Previews. In the dashboard (Settings > Builds > Previews Base) the preview command is `npx wrangler preview`, and `WRANGLER_CI_OVERRIDE_NAME=squad-bench` is set as a variable
- `wrangler.jsonc` needs `"previews": {}`, or `wrangler preview` fails with a missing `previews` block error
- Branch builds don't appear in the Deployments list. On the Worker page, switch from Production to the branch to see them
