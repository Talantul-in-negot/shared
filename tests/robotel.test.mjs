// Robotul: glosarul implicit, desenul, tema întunecată și focusul (robotel.v2.js)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const COD = fs.readFileSync(path.resolve(import.meta.dirname, '../robotel.v2.js'), 'utf8');
const ferestre = [];
after(() => ferestre.forEach(w => w.close()));
function porneste(cfg) {
  const w = new JSDOM('<!doctype html><body><main></main></body>', { url: 'https://exemplu.test/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  ferestre.push(w); w.eval(COD);
  w.Robotel.init(Object.assign({ treiD: false }, cfg));
  return w;
}
const GLOSAR = ['verb', 'mod', 'gaz', 'solid', 'corp', 'subiect inclus', 'mulțime', 'ar', 'arie', 'diametru'].map(t => [t, 'tab', null, 'DEF ' + t]);

test('glosarul: termenul e cuvânt întreg, nu o bucată din alt cuvânt', () => {
  const w = porneste({ glosar: GLOSAR });
  const raspuns = q => { w.Robotel.ask(q); return (w.document.querySelector('.helper-card p').textContent.match(/^DEF (.*)/) || [])[1] || null; };
  for (const q of ['Ce este un adverb?', 'model', 'gazon', 'solidificarea', 'corporație', 'proverbe', 'care e mai mare?', 'Maria']) assert.equal(raspuns(q), null, q);
  for (const [q, t] of [['Ce este verbul?', 'verb'], ['verbelor', 'verb'], ['modului', 'mod'], ['modurile', 'mod'], ['gazele', 'gaz'], ['un solid', 'solid'], ['corpurilor', 'corp'], ['subiectul inclus', 'subiect inclus'], ['mulțimea', 'mulțime'], ['Ce este aria?', 'arie'], ['diametrul', 'diametru'], ['Câți metri are un ar?', 'ar']]) assert.equal(raspuns(q), t, q);
});

test('robotul desenat: fiecare copie are id-urile ei, iar culorile trimit la ele', () => {
  const d = porneste({}).document;
  const ids = [...d.querySelectorAll('.helper-pop svg [id], .mascot svg [id]')].map(e => e.id);
  assert.ok(ids.length >= 8); assert.equal(new Set(ids).size, ids.length);
  for (const svg of d.querySelectorAll('.helper-pop svg, .mascot svg')) {
    const trimiteri = [...svg.outerHTML.matchAll(/url\(#([^)]+)\)/g)].map(m => m[1]);
    assert.ok(trimiteri.length); trimiteri.forEach(id => assert.ok(svg.querySelector('[id="' + id + '"]'), id));
  }
});

test('tema întunecată: unde textul are culoarea --ink, fundalul nu e o culoare fixă', () => {
  const css = porneste({}).document.getElementById('robotel-css').textContent;
  for (const s of ['.askq{', '.helper-q{', '.helper-card{', ':where(.btn.sec){']) {
    const regula = css.slice(css.indexOf(s), css.indexOf('}', css.indexOf(s)));
    assert.match(regula, /background:color-mix\([^;]*var\(--card/, s);
  }
  assert.match(css, /\.helper-head\{[^}]*color:var\(--card/);
});

test('închisă din tastatură, fereastra dă focusul înapoi robotului', () => {
  const w = porneste({}), d = w.document;
  w.Robotel.open(); d.querySelector('.helper-pop input').focus();
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(d.querySelector('.helper-pop').hidden, true); assert.equal(d.activeElement, d.querySelector('.mascot'));
});

test('glosarul: cuvintele de legătură nu sunt termeni („are” nu e „ar”), iar pluralele rămân', () => {
  const w = porneste({ glosar: GLOSAR });
  const raspuns = q => { w.Robotel.ask(q); return (w.document.querySelector('.helper-card p').textContent.match(/^DEF (.*)/) || [])[1] || null; };
  for (const q of ['Câte ore are o zi?', 'cine are dreptate', 'Câte laturi are?']) assert.equal(raspuns(q), null, q);
  for (const [q, t] of [['ce este un ar', 'ar'], ['arul', 'ar'], ['cum calculez arii', 'arie'], ['ariile', 'arie']]) assert.equal(raspuns(q), t, q);
});

test('cuvinte găsite doar în textul unei lecții: robotul o spune și nu se bucură', () => {
  const spuse = [], w = porneste({ laRaspuns: ok => spuse.push(ok), cunostinte: () => [{ tab: 't', term: 'Procente', text: 'Un număr întreg poate fi scris ca procent.' }, { tab: 't', term: 'Unghiul drept', text: 'Are 90 de grade.' }, { term: 'Ioan 1:1', text: 'La început era Cuvântul', buton: false }] });
  const d = w.document, out = () => d.querySelector('[data-rb=raspuns]').textContent, m = d.querySelector('.mascot');
  w.Robotel.ask('ce este un numar intreg');
  assert.match(out(), /Nu am un răspuns exact.*Procente.*Vezi în aplicație/); assert.doesNotMatch(out(), /Du-mă la răspuns/); assert.ok(!m.classList.contains('happy') && !m.classList.contains('worry'));
  w.Robotel.ask('unghi drept'); assert.match(out(), /Unghiul drept.*Du-mă la răspuns/); assert.doesNotMatch(out(), /răspuns exact/); assert.ok(m.classList.contains('happy'));
  w.Robotel.ask('ce este un numar intreg'); assert.ok(!m.classList.contains('happy')); // nici imediat după un răspuns bun
  w.Robotel.ask('la inceput era cuvantul'); assert.doesNotMatch(out(), /răspuns exact/); // la versete textul e chiar răspunsul
  assert.deepEqual(spuse, [false, true, false, true]);
});

test('compune: potrivirea doar din textul lecției e arătată pe scurt, ca nesigură; restul rămân sigure', () => {
  const spuse = [], carduri = [];
  const KB = [{ term: 'viteza', text: 'distanta pe timp' }, { term: 'instrumente', text: 'anemometrul arata viteza vantului' }, { term: 'pranz', text: 'o zi are ore' }];
  let extra = {};
  const w = porneste({ laRaspuns: ok => spuse.push(ok), raspunde: q => w.Robotel.compune(Object.assign({ q, nesigur: true, hits: w.Robotel.cauta(KB, q).hits,
    carduri: { faq: f => w.Robotel.h('p', {}, f.a), hit: (x, mare) => { carduri.push([x.term, mare]); return w.Robotel.h('p', {}, x.term); } } }, extra)) });
  const d = w.document, out = () => d.querySelector('[data-rb=raspuns]').textContent, vesel = () => d.querySelector('.mascot').classList.contains('happy');
  const intreaba = (q, x = {}) => { extra = x; carduri.length = 0; w.Robotel.ask(q); };
  intreaba('ce este viteza'); assert.match(out(), /Am găsit asta/); assert.deepEqual(carduri[0], ['viteza', true]); assert.ok(vesel());
  intreaba('cate ore are o zi'); assert.match(out(), /Nu am un răspuns exact/); assert.doesNotMatch(out(), /Am găsit asta/); assert.deepEqual(carduri[0], ['pranz', false]); assert.ok(!vesel());
  assert.deepEqual(spuse, [true, false]);
  intreaba('ceva', { hits: [{ term: 'al aplicației', sc: 9 }] }); assert.match(out(), /Am găsit asta/); // căutarea proprie a aplicației, fără inTitlu
  intreaba('cate ore are o zi', { faq: [{ k: /ore/, a: 'O zi are 24 de ore.' }] }); assert.match(out(), /24 de ore/); assert.doesNotMatch(out(), /răspuns exact/); assert.ok(vesel());
  intreaba('cate ore are o zi', { nesigur: false }); assert.match(out(), /Am găsit asta/); assert.ok(vesel()); // aplicațiile unde textul e chiar răspunsul
  intreaba('xyzxyz'); assert.equal(spuse.at(-1), false); assert.ok(!vesel());
});

// ---------- diferențe, limite, calcule, citit cu voce tare ----------
const spune = (w, q) => { w.Robotel.ask(q); return w.document.querySelector('[data-rb="raspuns"]').textContent; };
const NOTIUNI = [['epitet', 'teorie', null, 'Epitetul arată o însușire.'], ['comparație', 'teorie', null, 'Comparația alătură doi termeni.'], ['raport procentual', 'teorie', null, 'Un raport cu numitorul 100.'], ['proporție', 'teorie', null, 'Egalitatea a două rapoarte.']];

test('„diferența dintre X și Y” pune ambele explicații alături; dacă lipsește una, o spune', () => {
  const w = porneste({ glosar: NOTIUNI });
  assert.match(spune(w, 'Care e diferența dintre epitet și comparație?'), /Una lângă alta[^]*o însușire[^]*alătură doi termeni/);
  const t = spune(w, 'diferența dintre raport și proporție'); assert.match(t, /doar una dintre ele/); assert.doesNotMatch(t, /numitorul 100/); // „raport procentual” e altceva
});

test('ce nu poate face: o spune, nu dă o lecție nepotrivită drept răspuns', () => {
  const cunostinte = () => [{ tab: 't', term: 'Rezumatul scris', text: 'Rezumatul se scrie pe scurt.' }], w = porneste({ limba: true, cunostinte, glosar: NOTIUNI });
  for (const q of ['cum se scrie s-au sau sau', 'ce parte de vorbire e frumos', 'conjugă verbul a merge', 'sinonim pentru frumos']) assert.match(spune(w, q), /Nu pot|nu pot|Nu am/, q);
  assert.doesNotMatch(spune(w, 'cum se scrie s-au sau sau'), /Rezumatul/);
  assert.match(spune(w, 'ce este epitetul'), /o însușire/);
});

test('calculatorul răspunde doar unde e încărcat și nu dezleagă exercițiul deschis', () => {
  const cod = f => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8');
  const w = porneste({ app: 'mate' }); w.eval(cod('calcul.v1.js'));
  assert.match(spune(w, 'cât face 12 x 7'), /Rezultat: 84/);
  w.eval(cod('exercitii.v1.js')); w.Exercitii.ruleaza(w.document.querySelector('main'), [{ type: 'fill', q: 'Cât face 12 · 7?', answers: ['84'] }], {});
  assert.doesNotMatch(spune(w, 'cât face 12 x 7'), /84/);
  assert.match(spune(porneste({ app: 'ro' }), 'cât face 12 x 7'), /Matematică/);
});

test('„m-am plictisit” primește ceva scurt de făcut, nu „nu am găsit”', () => assert.doesNotMatch(spune(porneste({}), 'm-am plictisit'), /Nu am găsit/));

function cuVoce(voci, cfg) {
  const w = new JSDOM('<!doctype html><body><main></main></body>', { url: 'https://exemplu.test/', runScripts: 'outside-only', pretendToBeVisual: true }).window; ferestre.push(w);
  w.citite = []; w.oprit = 0; w.SpeechSynthesisUtterance = function (t) { this.text = t; };
  w.speechSynthesis = { getVoices: () => voci, speak: u => w.citite.push(u), cancel: () => { w.oprit++; } };
  w.eval(COD); w.Robotel.init(Object.assign({ treiD: false, glosar: NOTIUNI }, cfg)); return w;
}
const citeste = w => [...w.document.querySelectorAll('[data-rb="raspuns"] button')].find(b => /Citește/.test(b.textContent));
test('citit cu voce tare: doar la apăsare, doar cu voce românească, oprit la închidere', () => {
  const w = cuVoce([{ lang: 'ro-RO', name: 'x' }]); spune(w, 'epitet');
  assert.equal(w.citite.length, 0); citeste(w).click(); assert.ok(w.citite.length); assert.match(w.citite.map(u => u.text).join(' '), /Epitetul arată o însușire/); assert.doesNotMatch(w.citite.map(u => u.text).join(' '), /Citește/);
  w.Robotel.open(); const n = w.oprit; w.Robotel.close(); assert.ok(w.oprit > n);
  const fara = cuVoce([{ lang: 'en-US', name: 'y' }]); spune(fara, 'epitet'); assert.equal(citeste(fara), undefined);
  const inchis = cuVoce([{ lang: 'ro-RO', name: 'x' }], { voce: false }); spune(inchis, 'epitet'); assert.equal(citeste(inchis), undefined);
});

test('fără calculator, un calcul merge la Matematică înaintea cuvintelor aplicației', () => {
  const w = porneste({ app: 'germana', aplicatiaIntai: true, raspunde: () => ({ noduri: [], gasit: true }) });
  assert.match(spune(w, 'cât face 3+4'), /Matematică/); assert.doesNotMatch(spune(w, 'cum se spune 21'), /Matematică/);
});
