// Runs the test files in this folder, so a new *.test.mjs is never left out.
//   node run-tests.mjs unit   -> every *.test.mjs except the in-browser ones
//   node run-tests.mjs e2e    -> every *-e2e.test.mjs (needs Playwright)
//   node run-tests.mjs        -> all of them
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const kind = process.argv[2] || 'all';
if (!['unit', 'e2e', 'all'].includes(kind)) {
  console.error(`Unknown test kind "${kind}". Use unit, e2e or all.`);
  process.exit(2);
}
const files = readdirSync(here)
  .filter(f => f.endsWith('.test.mjs'))
  .filter(f => kind === 'all' || (kind === 'e2e') === f.endsWith('-e2e.test.mjs'))
  .sort();
if (!files.length) {
  console.error(`No ${kind} test files found.`);
  process.exit(1);
}
console.log(`Running ${files.length} ${kind} test file(s): ${files.join(', ')}`);
const result = spawnSync(process.execPath, ['--test', ...files], { cwd: here, stdio: 'inherit' });
process.exit(result.status ?? 1);
