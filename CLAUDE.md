# Branch naming

Every branch gets its own Cloudflare preview URL: `<branch>-squad-bench.mstark61.workers.dev`. So branch names must be short and URL-safe.

- Format: `<type>-<topic>`, e.g. `feat-paint-search`, `fix-queue-sort`, `ui-recipe-cards`
- Types: `feat`, `fix`, `ui`, `refactor`, `test`, `chore`
- Lowercase letters, numbers and single hyphens only. No slashes, underscores, dots, dates, ticket numbers or random suffixes
- Topic is 1-3 words; whole name 20 characters or fewer
- The long-lived testing branch is named `preview`; never rename or delete it, or `main`
- Before creating a branch, tell Matthew the name and the preview URL it will get
- If a branch already exists with a long name, suggest a short rename before pushing
