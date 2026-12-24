// The Home Screen app's header must stay sharp on iOS 26+, which blurs the top
// of a page that draws under the status bar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the app does not draw under the iOS status bar', () => {
  const metas = html.match(/<meta name="apple-mobile-web-app-status-bar-style"[^>]*>/g) || [];
  assert.equal(metas.length, 1);
  assert.match(metas[0], /content="default"/);
});

test('the app header is solid with no backdrop filter', () => {
  const rule = html.match(/\n\.app-header \{[^}]*\}/)[0];
  assert.match(rule, /background: var\(--bg-canvas\);/);
  assert.doesNotMatch(rule, /backdrop-filter:/);
});
