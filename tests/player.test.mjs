// Playerul de exerciții și paginile de lecții, prin interfață (exercitii.v1.js + lectii.v1.js)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const cod = n => fs.readFileSync(path.resolve(import.meta.dirname, '..', n), 'utf8');
const EX = cod('exercitii.v1.js'), LECTII = cod('lectii.v1.js');
const ferestre = [];
after(() => ferestre.forEach(w => w.close()));
function fereastra(html, hash = '') {
  const w = new JSDOM('<!doctype html><title>T</title><body>' + html, { url: 'https://exemplu.test/' + hash, runScripts: 'outside-only', pretendToBeVisual: true }).window;
  ferestre.push(w); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  return w;
}
const buton = (d, re) => [...d.querySelectorAll('button')].find(b => re.test(b.textContent) && b.style.display !== 'none');
const apasa = (d, re) => { const b = buton(d, re); b.focus(); b.click(); }; // ca din tastatură: butonul are focusul
const TF = (q, answer = true) => ({ type: 'tf', q, answer });

function player(items, o) {
  const w = fereastra('<div id="x"></div>'); w.eval(EX);
  w.Exercitii.ruleaza(w.document.getElementById('x'), items, o);
  return w;
}

test('exersare: după „Următoarea” focusul e pe întrebarea nouă, iar la final pe rezultat', () => {
  const d = player([TF('Prima'), TF('A doua')], {}).document;
  apasa(d, /^Adevărat/); apasa(d, /Următoarea/);
  assert.equal(d.activeElement.textContent, 'A doua');
  apasa(d, /^Adevărat/); apasa(d, /rezultatul/);
  assert.equal(d.activeElement.textContent, '100%');
});

test('exersare: focusul din afara exercițiului nu e mutat', () => {
  const w = player([TF('Prima'), TF('A doua')], {}), d = w.document;
  const alt = d.createElement('input'); d.body.append(alt); alt.focus();
  buton(d, /^Adevărat/).click(); buton(d, /Următoarea/).click();
  assert.equal(d.activeElement, alt);
});

test('test: varianta aleasă are aria-pressed, și după întoarcere', () => {
  const d = player([{ type: 'mcq', q: 'M', options: ['a', 'b'], answer: 0 }, TF('T')], { mod: 'test' }).document;
  const apasate = () => [...d.querySelectorAll('.opt')].map(b => b.getAttribute('aria-pressed') + b.classList.contains('sel') + b.textContent).filter(x => x.startsWith('true'));
  assert.deepEqual(apasate(), []);
  apasa(d, /^b$/); assert.deepEqual(apasate(), ['truetrueb']);
  apasa(d, /Înainte/); assert.deepEqual(apasate(), []);
  apasa(d, /^Fals/); assert.deepEqual(apasate(), ['truetrueFals']);
  apasa(d, /Înapoi/); assert.deepEqual(apasate(), ['truetrueb']);
});

test('corectarea testului: ce a scris elevul e text, nu HTML', () => {
  const w = fereastra('<div id="x"></div>'), d = w.document; w.eval(EX);
  const rich = s => { const t = d.createElement('template'); t.innerHTML = s; return t.content; }; // ca în mate, ro și fizica
  w.Exercitii.ruleaza(d.getElementById('x'), [{ type: 'fill', q: 'Cât <b>e</b>?', answers: ['3'] }], { mod: 'test', rich });
  const inp = d.querySelector('input'); inp.value = '<img src=x> 1<2'; inp.oninput();
  apasa(d, /Termină/);
  assert.equal(d.querySelector('.ex-corectare img'), null);
  assert.match(d.querySelector('.ex-nu').textContent, /<img src=x> 1<2/);
  assert.ok(d.querySelector('.ex-corectare b')); // textul aplicației rămâne cu marcaje
});

// ---------- lecții ----------
const notiune = term => ({ kind: 'definition', term, text: 'Text ' + term });
function lectii(hash, salvat) {
  const w = fereastra('<header class="top"></header><button id="theme"></button><main id="app"></main>', hash);
  if (salvat !== undefined) w.localStorage.setItem('k', salvat);
  const lectie = { id: 'a', number: 1, title: 'Verbul', theory: [notiune('Unu'), notiune('Doi')], flashcards: [{ front: 'f1', back: 's1' }, { front: 'f2', back: 's2' }], quiz: [{ ...TF('Q1'), n: [0] }, { ...TF('Q2'), n: [1] }] };
  w.DATA = { units: [{ unit: { id: 'u', number: 1, title: 'U' }, lessons: [lectie] }] };
  w.THEMES = [{ id: 't', icon: '*', title: 'Tema', blurb: '', lessons: ['a'] }];
  w.eval(EX); w.eval(LECTII); w.Lectii.start({ cheie: 'k', titlu: 'T' });
  return w;
}
const salvat = w => JSON.parse(w.localStorage.getItem('k'));

test('două file: ce a salvat cealaltă filă nu se șterge', () => {
  const w = lectii('#/l/a/theory');
  apasa(w.document, /Declar că/); assert.deepEqual(Object.keys(salvat(w).notions), ['a#0']);
  w.localStorage.setItem('k', JSON.stringify({ ...salvat(w), studied: { b: true }, best: { b: 90 } })); // cealaltă filă
  apasa(w.document, /Declar că/);
  assert.deepEqual(Object.keys(salvat(w).notions).sort(), ['a#0', 'a#1']);
  assert.equal(salvat(w).studied.b, true); assert.equal(salvat(w).best.b, 90);
});

test('un câmp stricat în progres pornește gol, iar restul rămâne', () => {
  for (const k of ['studied', 'best', 'known', 'wrong', 'ok', 'notions']) {
    const w = lectii('', JSON.stringify({ studied: { a: true }, known: { x: true }, [k]: null }));
    assert.match(w.document.getElementById('app').textContent, /Verbul|U/, k);
    w.document.getElementById('theme').click();
    assert.deepEqual(salvat(w)[k], {}, k);
    if (k !== 'known') assert.deepEqual(salvat(w).known, { x: true });
  }
});

test('„Marchează ca învățată” se actualizează când ultima noțiune e declarată, iar focusul rămâne pe buton', () => {
  const w = lectii('#/l/a/theory', JSON.stringify({ ok: { 'a#0': true, 'a#1': true } })), d = w.document;
  assert.ok(buton(d, /^Marchează ca învățată/));
  apasa(d, /Declar că/); assert.match(d.activeElement.textContent, /Declarată/);
  apasa(d, /Declar că/);
  assert.equal(salvat(w).studied.a, true); assert.ok(buton(d, /✓ Marcată ca învățată/));
  apasa(d, /Marcată ca învățată/); assert.equal(salvat(w).studied.a, false); assert.ok(buton(d, /^Marchează/));
});

test('definițiile acoperite se descoperă din tastatură și nu se citesc cât sunt acoperite', () => {
  const d = lectii('#/l/a/theory').document;
  apasa(d, /Acoperă definițiile/);
  const def = d.querySelector('.def'), corp = def.querySelector('.body');
  assert.equal(corp.getAttribute('aria-hidden'), 'true');
  apasa(def, /Arată definiția/);
  assert.equal(corp.getAttribute('aria-hidden'), 'false'); assert.ok(!def.classList.contains('hidden'));
  assert.ok(d.querySelectorAll('.def')[1].classList.contains('hidden'), 'doar cea aleasă');
});

test('flashcarduri: după „Știu” focusul e pe cardul următor', () => {
  const d = lectii('#/l/a/cards').document;
  apasa(d, /✓ Știu/); assert.ok(d.activeElement.classList.contains('flash'));
  apasa(d, /✓ Știu/); assert.match(d.activeElement.textContent, /Reia toate/);
});

test('pagina temei: cifrele se schimbă după exerciții, și după „Reia greșelile”', () => {
  const d = lectii('#/topic/t').document, cifre = () => d.querySelector('.card .muted').textContent;
  assert.match(cifre(), /0 de repetat/);
  apasa(d, /Toate întrebările/);
  for (let i = 0; i < 2; i++) { apasa(d, /^Fals/); apasa(d, /Următoarea|rezultatul/); }
  assert.match(cifre(), /2 de repetat/);
  apasa(d, /Reia greșelile/); assert.ok(d.activeElement.classList.contains('q'));
  for (let i = 0; i < 2; i++) { apasa(d, /^Adevărat/); apasa(d, /Următoarea|rezultatul/); }
  assert.match(cifre(), /0 de repetat/);
});
