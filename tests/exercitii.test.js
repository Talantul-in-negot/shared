// Rulare: node --test tests/exercitii.test.js
const test = require('node:test');
const assert = require('node:assert');
const E = require('../exercitii.v1.js');

test('variante (mcq): doar indexul corect', () => {
  const q = { type: 'mcq', q: '?', options: ['a', 'b', 'c'], answer: 1 };
  assert.equal(E.corect(q, 1), true);
  assert.equal(E.corect(q, 0), false);
  assert.equal(E.corect(q, null), false);
  assert.equal(E.solutie(q), 'b');
  assert.equal(E.textRaspuns(q, 2), 'c');
});

test('adevărat / fals', () => {
  const q = { type: 'tf', q: '?', answer: false };
  assert.equal(E.corect(q, false), true);
  assert.equal(E.corect(q, true), false);
  assert.equal(E.corect(q, null), false, 'fără răspuns nu înseamnă „Fals”');
  assert.equal(E.solutie(q), 'Fals');
});

test('completare: fără diacritice, majuscule și spații în plus; oricare răspuns acceptat', () => {
  const q = { type: 'fill', q: '?', answers: ['pădure', 'codru'], show: 'pădure (sau codru)' };
  assert.equal(E.corect(q, '  PADURE '), true);
  assert.equal(E.corect(q, 'codru'), true);
  assert.equal(E.corect(q, 'deal'), false);
  assert.equal(E.corect(q, ''), false);
  assert.equal(E.solutie(q), 'pădure (sau codru)');
});

test('completare: regula proprie a aplicației (de ex. 0,5 = 1/2 la matematică)', () => {
  const q = { type: 'fill', q: '?', answers: ['1/2'] };
  const same = (scris, corect) => scris.replace(',', '.') === '0.5' && corect === '1/2';
  assert.equal(E.corect(q, '0,5', same), true);
  assert.equal(E.corect(q, '1/2', same), false, 'regula aplicației înlocuiește comparația implicită');
});

test('potrivire: toate perechile', () => {
  const q = { type: 'match', q: '?', pairs: [['câine', 'latră'], ['pisică', 'miaună']] };
  assert.equal(E.corect(q, ['latră', 'miaună']), true);
  assert.equal(E.corect(q, ['miaună', 'latră']), false);
  assert.equal(E.corect(q, ['latră', '']), false);
  assert.equal(E.textRaspuns(q, ['latră', '']), 'câine → latră; pisică → —');
  assert.equal(E.solutie(q), 'câine → latră; pisică → miaună');
});

test('clasificare: valorile din liste vin ca text', () => {
  const q = { type: 'classify', q: '?', categories: ['verb', 'substantiv'], items: [{ t: 'merge', c: 0 }, { t: 'casă', c: 1 }] };
  assert.equal(E.corect(q, ['0', '1']), true);
  assert.equal(E.corect(q, ['1', '1']), false);
  assert.equal(E.corect(q, ['0', '']), false);
  assert.equal(E.textRaspuns(q, ['1', '']), 'merge → substantiv; casă → —');
});

test('nota de la 1 la 10', () => {
  assert.equal(E.nota(0, 20), 1);
  assert.equal(E.nota(20, 20), 10);
  assert.equal(E.nota(10, 20), 5.5);
  assert.equal(E.nota(7, 30), 3.1);
  assert.equal(E.nota(0, 0), 1);
});

test('mesajul după notă', () => {
  assert.match(E.TEXTE.mesaj(9.5), /Excelent/);
  assert.match(E.TEXTE.mesaj(8), /Foarte bine/);
  assert.match(E.TEXTE.mesaj(6), /Bine/);
  assert.match(E.TEXTE.mesaj(3), /teoria/);
});

test('răspuns numeric: semnul și virgula contează', () => {
  const ok = (a, v) => E.corect({ type: 'fill', answers: [a] }, v);
  assert.equal(ok('-3', '3'), false); assert.equal(ok('-3', '-3'), true); assert.equal(ok('-3', '−3'), true);
  assert.equal(ok('2,5', '25'), false); assert.equal(ok('2,5', '2,5'), true); assert.equal(ok('2,5', '2.5'), true);
  assert.equal(ok('1/2', '12'), false); // rămâne comparația pe text pentru ce nu e număr
  assert.equal(ok('Verbul', ' verbul '), true);
});
