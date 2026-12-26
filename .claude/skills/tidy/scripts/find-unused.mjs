// Lists things in index.html that look unused. These are leads, not proof:
// check each one by hand before removing it.
//   node .claude/skills/tidy/scripts/find-unused.mjs
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../../../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const code = html.replace(/^\s*\/\/.*$/gm, '');
const tests = readdirSync(new URL('tests/', root)).filter(f => f.endsWith('.mjs'))
  .map(f => readFileSync(new URL(`tests/${f}`, root), 'utf8')).join('\n');
const count = (name, text) => (text.match(new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`, 'g')) || []).length;

// Functions and constants used nowhere but their own definition and export.
const parts = code.split(/^\s*__modules\['(src\/[^']+)'\] = /m);
const unused = [];
for (let i = 1; i < parts.length; i += 2) {
  const body = parts[i + 1];
  const exports = body.slice(body.lastIndexOf('return {'));
  for (const [, name] of body.matchAll(/^(?:(?:async )?function|const|let) ([\w$]+)/gm)) {
    if (new RegExp(`\\w+: ${name.replace(/\$/g, '\\$')}\\b`).test(exports)) continue; // exported under another name
    if (count(name, code) - count(name, exports) > 1) continue;
    unused.push(`${parts[i]}  ${name}${count(name, tests) ? '  (tests use it)' : ''}`);
  }
}

// CSS classes that no markup or script mentions, not even as a prefix built up in code.
const styleEnd = html.lastIndexOf('</style>');
const styles = html.slice(html.indexOf('<style'), styleEnd).replace(/\/\*[\s\S]*?\*\//g, '');
const rest = html.slice(styleEnd);
const classes = new Set([...styles.matchAll(/\.(-?[a-z][\w-]*)(?=[^{}]*\{)/gi)].map(m => m[1]));
const css = [...classes].filter(c => {
  if (rest.includes(c)) return false;
  const pieces = c.split('-');
  return !pieces.some((_, n) => {
    const start = `${pieces.slice(0, n).join('-')}-`;
    return n > 0 && [`${start}\${`, `${start}' +`, `${start}" +`].some(x => rest.includes(x));
  });
});

const show = (title, list) => console.log(`${title}: ${list.length}\n${list.map(x => `  ${x}`).join('\n')}\n`);
show('Functions and constants that look unused', unused);
show('CSS classes that look unused', css.sort());
