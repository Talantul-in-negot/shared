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
