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

// ---------- testul neterminat ----------
const SET = [{ type: 'mcq', q: 'G1', options: ['a', 'b', 'c', 'd', 'e', 'f'], answer: 2 }, TF('G2'), { type: 'match', q: 'G3', pairs: [['1', 'x'], ['2', 'y'], ['3', 'z']] }];
const variante = d => [...d.querySelectorAll('.opt')].map(b => b.textContent).join();
test('testul: la întoarcere variantele rămân în aceeași ordine', () => {
  const d = player(SET, { mod: 'test' }).document;
  for (let k = 0; k < 6; k++) { const v = variante(d); apasa(d, /Înainte/); apasa(d, /Înapoi/); assert.equal(variante(d), v); }
});
test('testul păstrat se continuă de unde a rămas; după corectare se uită', () => {
  const w = player(SET, { mod: 'test', pastreaza: 't' }), d = w.document;
  apasa(d, /^c$/); const v = variante(d); apasa(d, /Înainte/); apasa(d, /Adevărat/); apasa(d, /Înainte/);
  const x = w.Exercitii.inceput('t'); assert.equal(x.i, 2); assert.deepEqual([...x.ans], [2, true, null]);
  const cutie = d.getElementById('x'); cutie.replaceChildren();
  w.Exercitii.ruleaza(cutie, x.items, { mod: 'test', pastreaza: 't', continua: x });
  assert.match(cutie.textContent, /Întrebarea 3 din 3/); apasa(d, /Înapoi/); apasa(d, /Înapoi/);
  assert.equal(variante(d), v); assert.equal(d.querySelector('.sel').textContent, 'c');
  apasa(d, /Înainte/); apasa(d, /Înainte/); apasa(d, /Termină/);
  assert.match(cutie.textContent, /2 \/ 3/); assert.equal(w.Exercitii.inceput('t'), null);
});
test('testul păstrat: date stricate sau stocare blocată nu strică nimic', () => {
  const w = player([TF('Q')], { mod: 'exersare' });
  for (const s of ['{', 'null', '{"items":[]}', '{"items":[{"q":"a"}],"ans":[],"ordine":[null],"i":0}', '{"items":[{"q":"a"}],"ans":[null],"ordine":[null],"i":5}']) { w.sessionStorage.setItem('t', s); assert.equal(w.Exercitii.inceput('t'), null, s); }
});
test('lecții: „Înapoi” în timpul testului nu îl pierde', async () => {
  const w = lectii('#/review'), d = w.document;
  const testNou = () => { buton(d, /Test cu notă/).disabled = false; apasa(d, /Test cu notă/); }; // aici sunt doar 2 întrebări, butonul cere 5
  testNou(); apasa(d, /Adevărat/); apasa(d, /Înainte/);
  const mergi = async x => { w.location.hash = x; await new Promise(r => setTimeout(r, 30)); };
  await mergi('#/glossary'); assert.equal(buton(d, /Termină/), undefined);
  await mergi('#/review');
  let intrebat = 0; w.confirm = () => { intrebat++; return false; }; testNou(); assert.equal(intrebat, 1); // un test nou nu îl șterge fără întrebare
  apasa(d, /Continuă testul \(întrebarea 2 din 2\)/);
  assert.match(d.getElementById('app').textContent, /Întrebarea 2 din 2/); assert.equal(buton(d, /Continuă testul/), undefined);
  apasa(d, /Înapoi/); assert.equal(d.querySelector('.sel').textContent, 'Adevărat');
});

test('tema: „Ce n-am dovedit încă” scade cu fiecare răspuns corect, iar la zero trimite la declarație', () => {
  const d1 = lectii('#/topic/t', JSON.stringify({ ok: { 'a#0': true }, wrong: {} })).document;
  assert.ok(buton(d1, /dovedit încă \(1\)/));
  const d2 = lectii('#/topic/t', JSON.stringify({ ok: { 'a#0': true, 'a#1': true } })).document;
  assert.ok(buton(d2, /dovedit încă \(0\)/)); assert.match(d2.getElementById('app').textContent, /Mai rămâne să apeși „Declar că am înțeles”/);
  const d3 = lectii('#/topic/t', JSON.stringify({ ok: { 'a#0': true, 'a#1': true }, notions: { 'a#0': true, 'a#1': true } })).document;
  assert.doesNotMatch(d3.getElementById('app').textContent, /Mai rămâne să apeși/);
  assert.ok(buton(lectii('#/topic/t').document, /dovedit încă \(2\)/));
});

test('„1.000” e o mie; punctul în loc de virgulă merge când se cere un număr cu zecimale', () => {
  const E = player([TF('x')], {}).Exercitii, bun = (scris, corect) => E.corect({ type: 'fill', q: '?', answers: [corect] }, scris);
  for (const [a, b] of [['1.000', '1000'], ['300.000', '300000'], ['1.000.000', '1000000'], ['12.500,5', '12500,5'], ['-1.000', '-1000'], ['1 000', '1000'], ['2.125', '2,125'], ['2.125', '2.125'], ['0.125', '0,125'], ['2.5', '2,5']]) assert.ok(bun(a, b), a + ' = ' + b);
  for (const [a, b] of [['1.000', '1'], ['300.000', '300'], ['1.00', '100'], ['12.500,5', '12,5005']]) assert.ok(!bun(a, b), a + ' ≠ ' + b);
});

test('la final greșelile se pot relua: după exersare și după test, până nu mai rămâne niciuna', () => {
  const d = player([TF('Una'), TF('Două')], { mod: 'test', dinNou: () => {} }).document;
  apasa(d, /^Fals/); apasa(d, /Înainte/); apasa(d, /^Adevărat/); apasa(d, /Termină/);
  assert.ok(buton(d, /Test nou/)); apasa(d, /Mai încearcă greșelile \(1\)/);
  assert.equal(d.querySelector('.q').textContent, 'Una'); assert.equal(d.activeElement, d.querySelector('.q')); apasa(d, /^Fals/); apasa(d, /rezultatul/);
  assert.match(d.body.textContent, /0 din 1/); apasa(d, /Mai încearcă greșelile \(1\)/); apasa(d, /^Adevărat/); apasa(d, /rezultatul/);
  assert.match(d.body.textContent, /1 din 1/); assert.ok(!buton(d, /Mai încearcă/)); assert.ok(buton(d, /Exerciții noi/));
});

test('lecția: la sfârșit vin întrebări din lecțiile trecute, fără să schimbe scorul ei', () => {
  const lectia = id => ({ id, number: 1, title: 'Lecția ' + id, theory: [notiune('N' + id)], flashcards: [], quiz: [{ ...TF(id + '1'), n: [0] }, { ...TF(id + '2'), n: [0] }] });
  const porneste = s => { const w = fereastra('<header class="top"></header><button id="theme"></button><main id="app"></main>', '#/l/a/quiz'); w.localStorage.setItem('k', JSON.stringify(s));
    w.DATA = { units: [{ unit: { id: 'u', number: 1, title: 'U' }, lessons: ['a', 'b', 'c', 'd'].map(lectia) }] }; w.THEMES = []; w.eval(EX); w.eval(LECTII); w.Lectii.start({ cheie: 'k', titlu: 'T' }); return w; };
  const w = porneste({ ok: { 'b#0': true }, wrong: { 'c#1': 1 } }), d = w.document, vazute = [];
  assert.match(d.body.textContent, /La sfârșit: 2 întrebări din lecțiile trecute/);
  while (d.querySelector('.q')) { const q = d.querySelector('.q').textContent; vazute.push(q); if (q[0] !== 'a') assert.match(d.body.textContent, new RegExp('din lecția „Lecția ' + q[0])); apasa(d, q === 'c2' ? /^Fals/ : /^Adevărat/); apasa(d, /Următoarea|rezultatul/); }
  assert.deepEqual(vazute.slice(0, 2).sort(), ['a1', 'a2']); assert.deepEqual(vazute.slice(2).sort(), ['b1', 'c2']); // d nu a fost începută
  assert.equal(salvat(w).best.a, 100); assert.match(d.body.textContent, /2 din 2 corecte\. Din lecțiile trecute: 1 din 2/);
  assert.doesNotMatch(porneste({}).document.body.textContent, /lecțiile trecute/);
});
