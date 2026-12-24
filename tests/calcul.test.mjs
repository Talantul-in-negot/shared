// Calculatorul robotelului: rezultate exacte, cu pașii arătați (calcul.v1.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../calcul.v1.js');
const rez = q => { const r = C.raspunde(q); return r && String(r.rezultat); };

test('calcule: ordinea operațiilor, fracții, puteri, procente', () => {
  for (const [q, bun] of [['cât face 12 x 7', '84'], ['calculează 2+3*4', '14'], ['cât e -3 + 5', '2'], ['cât e 2 la puterea 3', '8'], ['cât e jumătate din 10', '5'], ['20% din 50', '10'], ['diferența dintre 8 și 3', '5']]) assert.equal(rez(q), bun, q);
  assert.match(rez('cât face 3/4 + 1/2'), /^5\/4/); assert.match(rez('compară 1/2 cu 2/3'), /1\/2 < 2\/3/);
});
test('transformări: lungime, masă, timp, volum, viteză', () => {
  for (const [q, bun] of [['transformă 3 km în m', '3000 m'], ['cât e 500 g în kg', '0,5 kg'], ['transformă 2 ore în minute', '120 min'], ['transformă 3 dm3 în litri', '3 l'], ['transformă 72 km/h în m/s', '20 m/s'], ['câte ore are o zi', '24 h']]) assert.equal(rez(q), bun, q);
  assert.equal(C.raspunde('transformă 3 km în kg'), null); // mărimi diferite
});
test('împărțirea la zero nu primește un rezultat', () => { const r = C.raspunde('cât face 5:0'); assert.ok(!r || r.zero); });
test('întrebările despre lecție nu sunt calcule', () => {
  for (const q of ['ce este o fracție', 'lecția 3', 'exercițiul 5', 'unitatea 2', 'cum adun fracții', 'diferența dintre raport și proporție', 'ce e un număr prim', 'am test pe 15']) assert.equal(C.raspunde(q), null, q);
});
test('300 de calcule la întâmplare, față de aritmetica JavaScript', () => {
  let s = 7; const nr = n => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 300; i++) {
    const n = 2 + nr(3); let e = String(1 + nr(30)); for (let k = 1; k < n; k++) e += ' ' + '+-*'[nr(3)] + ' ' + (1 + nr(30));
    assert.equal(rez('cât face ' + e).replace(/\s/g, '').replace('−', '-'), String((0, eval)(e)), e); // „11 550”: miile sunt despărțite
  }
});
test('punctul: mii la „12.500”, zecimale la „0.125”', () => {
  const r = { 'cât face 0.125 + 0': '0,125', 'cât face 0.500 · 2': '1', 'cât face 0,125 + 0': '0,125', 'cât face 12.500 + 1': '12 501', 'cât face 1.000.000 : 10': '100 000', 'cât face 1234.567 + 0': '1 234,567', 'cât face 300 000 + 1': '300 001' };
  for (const [q, x] of Object.entries(r)) assert.equal(String(rez(q)).replace(/[\u00a0\u202f]/g, ' ').replace(/\s/g, ''), x.replace(/\s/g, ''), q);
  assert.match(rez('transformă 0.250 km în m'), /^250\b/);
});
