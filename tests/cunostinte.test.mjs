// Cunoștințe de tip text pur (de ex. versetele din citim-impreuna): fără element în pagină și fără buton „Du-mă la răspuns”.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const sursa = readFileSync(fileURLToPath(new URL('../robotel.v2.js', import.meta.url)), 'utf8');

const ITEMI = [
  { term: '1 Samuel 17:4', kind: '1 Samuel', text: 'A ieșit din tabăra filistenilor un viteaz numit Goliat, din Gat, înalt de _____ coți și o palmă.', buton: false },
  { term: '1 Samuel 17:5', kind: '1 Samuel', text: 'Goliat avea o cască de aramă pe cap și era îmbrăcat cu o platoșă de zale.', buton: false },
  { term: '1 Samuel 3:10', kind: '1 Samuel', text: 'Domnul a venit și a stat acolo și a chemat ca și altădată: Samuel! Samuel!', buton: false },
];

function pagina() {
  const dom = new JSDOM('<!doctype html><body><main><p>text</p></main></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.eval(sursa);
  w.Robotel.init({ treiD: false, cunostinte: () => ITEMI });
  return w;
}
const intreaba = (w, q) => { w.Robotel.ask(q); return w.document.querySelector('[data-rb="raspuns"]'); };
const w = pagina();
after(() => w.close());

test('găsește versetul după un cuvânt din text', () => {
  const out = intreaba(w, 'Goliat');
  assert.match(out.textContent, /1 Samuel 17:4|1 Samuel 17:5/);
  assert.match(out.textContent, /Goliat/);
});

test('rezultatele cu buton:false nu au buton „Du-mă la răspuns”', () => {
  const out = intreaba(w, 'Goliat');
  assert.equal(out.querySelectorAll('button').length, 0);
  assert.doesNotMatch(out.textContent, /Du-mă la răspuns|Vezi în aplicație/);
});

test('„Vezi și” arată și celelalte versete, fără element în pagină', () => {
  const out = intreaba(w, 'Goliat');
  assert.match(out.textContent, /Vezi și/);
  const refs = [...out.textContent.matchAll(/1 Samuel 17:[45]/g)].map(m => m[0]);
  assert.deepEqual([...new Set(refs)].sort(), ['1 Samuel 17:4', '1 Samuel 17:5']);
});

test('o referință dată cu număr găsește versetul', () => {
  const out = intreaba(w, '1 Samuel 3:10');
  assert.match(out.textContent, /Samuel! Samuel!/);
});

test('cuvântul ascuns rămâne ascuns', () => {
  const out = intreaba(w, 'Goliat');
  assert.match(out.textContent, /_____/);
});

test('un element din pagină își păstrează butonul (comportamentul vechi)', () => {
  const w2 = new JSDOM('<!doctype html><body><main><h3>Puncte</h3><p>Primești zece puncte pe verset.</p></main></body>', { runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w2.eval(sursa);
  const el = w2.document.querySelector('p');
  w2.Robotel.init({ treiD: false, cunostinte: () => [{ term: 'Puncte', text: 'Primești zece puncte pe verset.', el }] });
  w2.Robotel.ask('puncte');
  const out = w2.document.querySelector('[data-rb="raspuns"]');
  assert.match(out.textContent, /Du-mă la răspuns/);
  w2.close();
});

test('titlul ferestrei se poate schimba (Salut nume) și reveni la cel din configurare', () => {
  const w3 = new JSDOM('<!doctype html><body><main><p>x</p></main></body>', { runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w3.eval(sursa);
  w3.Robotel.init({ treiD: false, titlu: 'Întreabă robotelul' });
  const titlu = () => w3.document.querySelector('.helper-title strong').textContent;
  assert.equal(titlu(), 'Întreabă robotelul');
  w3.Robotel.titlu('Salut Ana!');
  assert.equal(titlu(), 'Salut Ana!');
  assert.equal(w3.document.querySelector('.helper-pop').getAttribute('aria-label'), 'Salut Ana!');
  w3.Robotel.titlu(null);
  assert.equal(titlu(), 'Întreabă robotelul');
  w3.close();
});
