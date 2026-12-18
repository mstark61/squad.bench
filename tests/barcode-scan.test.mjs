// Unit tests for the barcode helpers and the label matcher in the Paint Rack scanner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEX_HTML } from './load-engine.mjs';

function loadScanner() {
  const html = readFileSync(INDEX_HTML, 'utf8');
  const cut = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
  const start = '// --- Module: src/data/masterPaints.js ---';
  const code = cut(start, '// --- Module: src/utils/color.js ---')
    + cut('// --- Module: src/utils/paintKey.js ---', '// --- Module: src/sync/engine.js ---')
    + cut('// --- Module: src/views/barcodeScan.js ---', '// --- Module: src/views/paintsView.js ---');
  const modules = Object.create(null);
  // The scanner only needs these three at load time; the rest are used when it opens.
  modules['src/db/storage.js'] = { uid: p => p + '_x' };
  modules['src/state/store.js'] = { store: {}, esc: s => s, toast() {}, showModal() {} };
  new Function('__modules', code)(modules);
  return modules['src/views/barcodeScan.js'];
}
const S = loadScanner();

test('barcodeIsValid accepts real GTINs and rejects misreads', () => {
  assert.equal(S.barcodeIsValid('5011921141531'), true);
  assert.equal(S.barcodeIsValid('5011921141532'), false);
  assert.equal(S.barcodeIsValid('96385074'), true);
  assert.equal(S.barcodeIsValid('123'), false);
  assert.equal(S.barcodeIsValid('abc'), false);
});

test('a leading-zero EAN-13 and its UPC-A are the same code', () => {
  assert.equal(S.normalizeBarcode('0036000291452'), '036000291452');
  assert.equal(S.normalizeBarcode('036000291452'), '036000291452');
  assert.equal(S.normalizeBarcode(' 5011921141531 '), '5011921141531');
});

test('scoreLabelMatches finds a paint from noisy label text', () => {
  const hits = S.scoreLabelMatches('CITADEL  Base\nMEPHISTON RED\n12ml', undefined, 3);
  assert.ok(hits.length);
  assert.match(hits[0].paint.name, /Mephiston Red/i);
});

test('scoreLabelMatches returns nothing for unrelated text', () => {
  assert.deepEqual(S.scoreLabelMatches('zzqx lorem ipsum', undefined, 3), []);
  assert.deepEqual(S.scoreLabelMatches('', undefined, 3), []);
});
