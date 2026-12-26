// Keeps docs/ARCHITECTURE.md honest: its map must list every module in
// index.html, in order, and no module may use a later one at the top of its code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const parts = read('index.html').split(/^\/\/ --- Module: (\S+) ---$/m);
const modules = [];
for (let i = 1; i < parts.length; i += 2) modules.push({ name: parts[i], code: parts[i + 1] });

test('the module map matches index.html', () => {
  const mapped = [...read('docs/ARCHITECTURE.md').matchAll(/^\| `(src\/[^`]+)` \|/gm)].map(m => m[1]);
  assert.ok(modules.length > 30, 'found the modules');
  assert.deepEqual(mapped, modules.map(m => m.name));
});

test('modules only use earlier modules at the top of their code', () => {
  const seen = new Set();
  for (const { name, code } of modules) {
    for (const [, dep] of code.matchAll(/^const \{[^}]*\} = __modules\['([^']+)'\]/gm)) {
      assert.ok(seen.has(dep), `${name} uses ${dep} before it exists`);
    }
    seen.add(name);
  }
});
