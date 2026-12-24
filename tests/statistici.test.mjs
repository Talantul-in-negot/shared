// Statistici: jurnalul de răspunsuri, rezumatul pe secțiuni, greșelile de reluat, robotul și ecranul.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';

const cale = n => fileURLToPath(new URL('../' + n, import.meta.url));
const sursaStat = readFileSync(cale('statistici.v1.js'), 'utf8');
const sursaRobot = readFileSync(cale('robotel.v2.js'), 'utf8');

// ---------- logica pură, în node, cu un localStorage de test ----------
const mem = {};
globalThis.localStorage = {
  getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; },
  get length() { return Object.keys(mem).length; }, key: i => Object.keys(mem)[i] ?? null,
};
const S = createRequire(import.meta.url)(cale('statistici.v1.js'));
const ziua = (d) => new Date(2026, 11, d, 10, 0, 0);
const curat = () => { for (const k of Object.keys(mem)) delete mem[k]; };

test('numără răspunsurile, corecte și greșite, pe secțiuni', () => {
  curat();
  S.log('ro', { e: 'Română', s: 'Substantiv', ok: true, q: 'Q1' }, ziua(10));
  S.log('ro', { s: 'Substantiv', ok: false, q: 'Q2', c: 'masă', a: 'mase' }, ziua(10));
  S.log('ro', { s: 'Verb', ok: true, q: 'Q3' }, ziua(10));
  const r = S.rezumat('ro', ziua(10));
  assert.equal(r.n, 3); assert.equal(r.ok, 2); assert.equal(r.gresite, 1); assert.equal(r.pct, 67);
  assert.deepEqual(r.sectiuni.map(s => [s.s, s.n, s.ok, s.pct]), [['Substantiv', 2, 1, 50], ['Verb', 1, 1, 100]]);
  assert.equal(r.e, 'Română');
});

test('greșeala păstrează răspunsul corect și cel dat; se repetă → contor, nu dublură', () => {
  curat();
  for (let i = 0; i < 3; i++) S.log('ro', { s: 'Verb', ok: false, q: 'Care e infinitivul?', c: 'a merge', a: 'a mere' }, ziua(10));
  const r = S.rezumat('ro', ziua(10));
  assert.equal(r.deReluat.length, 1);
  assert.deepEqual([r.deReluat[0].n, r.deReluat[0].c, r.deReluat[0].a], [3, 'a merge', 'a mere']);
});

test('o greșeală răspunsă ulterior corect rămâne în „de reluat”, marcată corectată', () => {
  curat();
  S.log('ro', { s: 'Verb', ok: false, q: 'Infinitivul', c: 'a merge', a: 'x' }, ziua(10));
  S.log('ro', { s: 'Verb', ok: true, q: 'Infinitivul' }, ziua(11));
  const r = S.rezumat('ro', ziua(11));
  assert.equal(r.gresite, 1); assert.equal(r.deReluat.length, 1); assert.equal(r.deReluat[0].r, true);
  S.log('ro', { s: 'Verb', ok: false, q: 'Infinitivul', c: 'a merge', a: 'y' }, ziua(12)); // greșită din nou
  assert.equal(S.rezumat('ro', ziua(12)).deReluat.length, 1);
});

test('azi și ultimele 7 zile', () => {
  curat();
  S.log('ro', { s: 'A', ok: true, q: 'a' }, ziua(3)); // în afara ferestrei de 7 zile
  S.log('ro', { s: 'A', ok: true, q: 'b' }, ziua(9));
  S.log('ro', { s: 'A', ok: false, q: 'c' }, ziua(10));
  S.log('ro', { s: 'A', ok: true, q: 'd' }, ziua(10));
  const r = S.rezumat('ro', ziua(10));
  assert.deepEqual(r.azi, { n: 2, ok: 1 }); assert.deepEqual(r.sapt, { n: 3, ok: 2 });
});

test('lista de greșeli e limitată, iar datele stricate nu strică aplicația', () => {
  curat();
  for (let i = 0; i < 150; i++) S.log('ro', { s: 'A', ok: false, q: 'întrebarea numărul ' + i }, ziua(10));
  assert.equal(S.rezumat('ro', ziua(10)).deReluat.length, 120);
  mem['stat:rupt'] = '{nu e json'; assert.equal(S.rezumat('rupt').n, 0);
  mem['stat:rau'] = JSON.stringify({ n: 'abc', s: [1], g: 'x', z: 5 }); assert.equal(S.rezumat('rau').n, 0);
});

test('aplicațiile cu răspunsuri sunt listate, cele goale nu', () => {
  curat();
  S.log('ro', { e: 'Română', s: 'A', ok: true, q: 'x' }, ziua(10));
  S.log('mate', { e: 'Matematică', s: 'B', ok: true, q: 'y' }, ziua(10));
  S.log('mate', { s: 'B', ok: true, q: 'z' }, ziua(10));
  mem['stat:gol'] = JSON.stringify({ e: 'Gol', n: 0 });
  mem['alt:cheie'] = '1';
  assert.deepEqual(S.aplicatii().map(a => [a.app, a.n]), [['mate', 2], ['ro', 1]]);
});

test('pluralul românesc', () => {
  assert.equal(S.plural(1, 'întrebare', 'întrebări'), '1 întrebare');
  assert.equal(S.plural(5, 'întrebare', 'întrebări'), '5 întrebări');
  assert.equal(S.plural(19, 'întrebare', 'întrebări'), '19 întrebări');
  assert.equal(S.plural(21, 'întrebare', 'întrebări'), '21 de întrebări');
  assert.equal(S.plural(0, 'întrebare', 'întrebări'), '0 întrebări');
});

// ---------- în pagină: jurnal din evenimentul playerului, robot, ecran ----------
const ferestre = [];
function pagina() {
  const dom = new JSDOM('<!doctype html><body><main><p>x</p></main></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://exemplu.test/' });
  const w = dom.window; ferestre.push(w);
  w.eval(sursaStat); w.eval(sursaRobot);
  return w;
}
const raspuns = (w, q, ok, sol, dat) => w.document.dispatchEvent(new w.CustomEvent('exercitii:raspuns', { detail: { q, ok, mod: 'exersare', sol, dat } }));
after(() => ferestre.forEach(w => w.close()));

test('jurnalizează singur răspunsurile playerului, cu secțiunea dată de aplicație', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română', sectiune: q => q.key });
  raspuns(w, { q: 'Alege substantivul', key: 'Substantiv' }, true, 'masă', 'masă');
  raspuns(w, { q: 'Alege verbul', key: 'Verb' }, false, 'a merge', 'a mere');
  const r = w.Statistici.rezumat('ro');
  assert.equal(r.n, 2); assert.equal(r.gresite, 1);
  assert.deepEqual(Array.from(r.sectiuni, s => s.s).sort(), ['Substantiv', 'Verb']); // Array.from: tablou din realmul node, nu jsdom
  assert.equal(r.deReluat[0].c, 'a merge'); assert.equal(r.deReluat[0].a, 'a mere');
});

test('robotul răspunde la „Cum mă descurc?” și „Ce greșeli am făcut?”, cu butonul spre ecran', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română', sectiune: q => q.key });
  raspuns(w, { q: 'Alege substantivul', key: 'Substantiv' }, true, 'masă', 'masă');
  raspuns(w, { q: 'Alege verbul', key: 'Verb' }, false, 'a merge', 'a mere');
  w.Robotel.init({ treiD: false });
  w.Robotel.open(); w.Robotel.ask('Cum mă descurc?');
  let text = w.document.querySelector('.helper-pop').textContent;
  assert.match(text, /Ai răspuns la 2 întrebări: 1 corecte, 1 greșite \(50%\)/);
  assert.doesNotMatch(text, /Pe secțiuni/); assert.ok(![...w.document.querySelectorAll(".helper-pop .helper-card button")].some(b => /Deschide statisticile/.test(b.textContent)));
  w.Robotel.ask('Ce greșeli am făcut?');
  text = w.document.querySelector('.helper-pop').textContent;
  assert.match(text, /Greșeli azi \(1\)/); assert.match(text, /Greșeli în ultimele 7 zile \(1\)/); assert.match(text, /Alege verbul → a merge/);
  assert.ok([...w.document.querySelectorAll('.helper-pop button')].some(b => /Deschide statisticile/.test(b.textContent)));
});

test('fără răspunsuri robotul o spune; alte întrebări rămân la robot', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română' });
  w.Robotel.init({ treiD: false, faq: [{ q: 'Ce e un substantiv?', a: 'Numește ființe.' }] });
  w.Robotel.open(); w.Robotel.ask('câte întrebări am răspuns?');
  assert.match(w.document.querySelector('.helper-pop').textContent, /Încă nu ai răspuns la nimic/);
  assert.equal(w.Statistici.raspunde('Ce e un substantiv?', w.Robotel), null);
});

test('ecranul arată cifrele, secțiunile și greșelile, apoi se închide', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română', sectiune: q => q.key });
  raspuns(w, { q: 'Alege verbul', key: 'Verb' }, false, 'a merge', 'a mere');
  raspuns(w, { q: 'Alege substantivul', key: 'Substantiv' }, true, 'masă', 'masă');
  w.Statistici.deschide();
  const f = w.document.querySelector('.st-fond');
  assert.ok(f);
  assert.match(f.textContent, /2\s*răspunsuri/); assert.match(f.textContent, /Pe secțiuni/);
  assert.match(f.textContent, /Ai răspuns: a mere/); assert.match(f.textContent, /Corect: a merge/);
  f.querySelector('.st-x').click();
  assert.equal(w.document.querySelector('.st-fond'), null);
});

test('„Cum mă descurc?” e o sugestie fixă în fereastra robotului', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română' });
  w.Robotel.init({ treiD: false, sugestii: ['Ce e un verb?'] });
  w.Robotel.open();
  const chips = Array.from(w.document.querySelectorAll('[data-rb="sugestii"] button'), b => b.textContent);
  assert.deepEqual(chips, ['Ce e un verb?', 'Cum mă descurc?', 'Deschide statisticile']);
});

test('„Deschide statisticile” deschide direct ecranul', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română' });
  w.Robotel.init({ treiD: false });
  w.Robotel.open(); w.Robotel.ask('Deschide statisticile');
  assert.ok(w.document.querySelector('.st-fond'));
});

test('greșelile se împart pe azi și ultimele 7 zile', () => {
  const app = 'perioade';
  S.log(app, { e: 'T', s: 'A', ok: false, q: 'vechea', c: 'x' }, ziua(1));
  S.log(app, { e: 'T', s: 'A', ok: false, q: 'din saptamana', c: 'y' }, ziua(8));
  S.log(app, { e: 'T', s: 'A', ok: false, q: 'de azi', c: 'z' }, ziua(14));
  const r = S.rezumat(app, ziua(14));
  assert.deepEqual(Array.from(r.greseliAzi, g => g.q), ['de azi']);
  assert.deepEqual(Array.from(r.greseliSapt, g => g.q), ['de azi', 'din saptamana']);
  assert.equal(r.deReluat.length, 3);
});

test('„Cum mă descurc?” nu repetă aceeași cifră pe perioade', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română', sectiune: q => q.key });
  raspuns(w, { q: 'a', key: 'X' }, true, 'a', 'a'); raspuns(w, { q: 'b', key: 'X' }, true, 'b', 'b');
  w.Robotel.init({ treiD: false }); w.Robotel.open(); w.Robotel.ask('Cum mă descurc?');
  const text = w.document.querySelector('.helper-pop').textContent;
  assert.match(text, /Ai răspuns la 2 întrebări/);
  assert.doesNotMatch(text, /Azi:|Ultimele 7 zile:/); // totul e de azi: nimic nou de spus
});

test('fereastra robotului se închide la clic în afara ei, nu și în ea sau pe robot', () => {
  const w = pagina();
  w.Robotel.init({ treiD: false });
  const pop = w.document.querySelector('.helper-pop');
  const apasa = el => el.dispatchEvent(new w.Event('pointerdown', { bubbles: true }));
  w.Robotel.open(); apasa(pop); assert.equal(pop.hidden, false);
  apasa(w.document.querySelector('.mascot')); assert.equal(pop.hidden, false); // robotul are propriul comutator
  apasa(w.document.body); assert.equal(pop.hidden, true);
  w.Robotel.open(); apasa(pop.querySelector('.helper-head, *')); assert.equal(pop.hidden, false);
});

test('robotul sărbătorește la evenimentul „robotel:bucurie”; un al doilea eveniment repornește animația; apoi revine singur', async () => {
  const w = pagina(), ceas = w.setTimeout;
  w.setTimeout = (f, ms) => ceas(f, ms / 100); // cele 3 secunde de sărbătoare trec în 30 ms
  w.Robotel.init({ treiD: false });
  const m = w.document.querySelector('.mascot');
  w.document.dispatchEvent(new w.CustomEvent('robotel:bucurie'));
  assert.ok(m.classList.contains('party') && m.classList.contains('happy'));
  m.classList.remove('party');
  w.Robotel.sarbatoreste(); assert.ok(m.classList.contains('party'));
  await new Promise(gata => setTimeout(gata, 150));
  assert.ok(!m.classList.contains('party'));
});

test('sărbătoarea cu iconiță: apare doar cu detalii, se înlocuiește, iconița necunoscută devine steluță, textul nu e HTML', async () => {
  const w = pagina();
  w.Robotel.init({ treiD: false });
  w.document.dispatchEvent(new w.CustomEvent('robotel:bucurie')); // fără detalii: doar robotul
  assert.equal(w.document.querySelector('.rb-sarb'), null);
  w.document.dispatchEvent(new w.CustomEvent('robotel:bucurie', { detail: { icon: 'bible', text: '+1 capitol', mare: true } }));
  let s = w.document.querySelectorAll('.rb-sarb');
  assert.equal(s.length, 1);
  assert.ok(s[0].classList.contains('mare'));
  assert.match(s[0].querySelector('.ic').innerHTML, /#rbi-bible/);
  assert.equal(s[0].querySelector('.tx').textContent, '+1 capitol');
  assert.equal(s[0].querySelector('.nr'), null, 'fără puncte nu apare numărul');
  assert.ok(w.document.getElementById('rb-sprite') && w.document.getElementById('rb-sarb-css'));
  w.Robotel.sarbatoreste({ icon: 'nu-exista', puncte: 120, text: '<img src=x onerror=alert(1)>' });
  s = w.document.querySelectorAll('.rb-sarb');
  assert.equal(s.length, 1, 'o sărbătoare nouă o înlocuiește pe cea veche');
  assert.match(s[0].querySelector('.ic').innerHTML, /#rbi-star/);
  assert.equal(s[0].querySelector('.nr').textContent.startsWith('+'), true);
  assert.equal(s[0].querySelector('.tx img'), null, 'textul se afișează ca text');
  w.Robotel.sarbatoreste({ puncte: -5 }); // fără iconiță, text și puncte valide: nimic nou
  assert.equal(w.document.querySelectorAll('.rb-sarb').length, 1);
  assert.equal(w.document.querySelectorAll('#rb-sprite').length, 1, 'sprite-ul se adaugă o singură dată');
});

// ---------- reparații după review ----------
test('statisticile răspund doar la întrebări despre progresul tău, nu la conținut', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română' });
  w.Robotel.init({ treiD: false });
  const R = w.Robotel;
  for (const q of ['Ce este un studiu statistic?', 'populație statistică', 'câte întrebări sunt despre Spring?', 'ce greșeli sunt frecvente în română?', 'indicatori statistici'])
    assert.equal(w.Statistici.raspunde(q, R), null, q);
  for (const q of ['Cum mă descurc?', 'câte întrebări am răspuns?', 'Ce greșeli am făcut?', 'statistici', 'statisticile mele', 'Statistici la toate aplicațiile', 'deschide statisticile', 'arată-mi statisticile'])
    assert.ok(w.Statistici.raspunde(q, R), q);
});

test('Escape închide doar statisticile când sunt deschise, apoi robotul', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română' });
  w.Statistici.log('ro', { e: 'Română', s: 'A', ok: true, q: 'x' });
  w.Robotel.init({ treiD: false });
  const pop = w.document.querySelector('.helper-pop');
  const esc = () => w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  w.Robotel.open(); w.Statistici.deschide({ app: 'ro' });
  esc(); assert.equal(w.document.querySelector('.st-fond'), null); assert.equal(pop.hidden, false);
  esc(); assert.equal(pop.hidden, true);
  w.Statistici.deschide({ app: 'ro' }); w.Statistici.deschide({ app: 'ro' }); // redeschidere: fără ferestre sau listeneri în plus
  assert.equal(w.document.querySelectorAll('.st-fond').length, 1);
  esc(); assert.equal(w.document.querySelectorAll('.st-fond').length, 0);
});

// ---------- materii cu notație proprie: text și cheie ----------
const formule = s => s.replace(/\{\{(.+?)\/\/(.+?)\}\}/g, '$1/$2');
test('cu `text`, notația se păstrează citeț, iar greșelile vechi se curăță o dată', () => {
  const w = pagina();
  w.localStorage.setItem('stat:mat', JSON.stringify({ e: 'M', n: 1, ok: 0, s: {}, z: {}, g: [{ k: 'calculati 1 2', q: 'Calculați **1//2**', c: '**3//4**', a: '9', s: 'S', n: 1, t: 1 }] }));
  w.Statistici.start({ app: 'mat', eticheta: 'M', text: formule, cheie: q => q.q });
  const g = () => JSON.parse(w.localStorage.getItem('stat:mat')).g;
  assert.deepEqual([g()[0].q, g()[0].c], ['Calculați 1/2', '3/4']);
  raspuns(w, { q: 'Calculați {{1//2}}' }, false, '{{3//4}}', '8'); // aceeași greșeală veche, nu una nouă
  assert.equal(g().length, 1); assert.equal(g()[0].n, 2); assert.equal(g()[0].k, 'Calculați {{1//2}}');
  raspuns(w, { q: 'Cât e {{5//6}}?' }, false, '{{5//6}}', '1');
  assert.deepEqual([g()[0].q, g()[0].c], ['Cât e 5/6?', '5/6']);
});

test('cu `cheie`, întrebările care diferă doar prin semne rămân separate; și fără ea', () => {
  for (const cheie of [q => q.q, undefined]) {
    const w = pagina();
    w.Statistici.start({ app: 'mat', eticheta: 'M', cheie });
    raspuns(w, { q: '(−2)³ = ?' }, false, '−8', '8');
    raspuns(w, { q: '2³ = ?' }, false, '8', '6');
    raspuns(w, { q: '2³ = ?' }, true, '8', '8');
    const g = JSON.parse(w.localStorage.getItem('stat:mat')).g;
    assert.deepEqual(g.map(x => x.r).sort(), [false, true]);
  }
});

test('„Resetează progresul” șterge și cheile din `resetare`, dar numai pe ele', () => {
  for (const resetare of [undefined, ['k-xp', 'stat:k']]) {
    const dom = new JSDOM('<body><div id="app"></div><button id="theme"></button></body>', { url: 'https://talantul-in-negot.github.io/app/#/stats', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window; w.scrollTo = () => {}; w.DATA = { units: [] };
    for (const k of ['k', 'k-xp', 'stat:k', 'alta-aplicatie']) w.localStorage.setItem(k, '{}');
    let intrebare = ''; w.confirm = m => { intrebare = m; return true; };
    w.eval(readFileSync(cale('lectii.v1.js'), 'utf8'));
    w.Lectii.start({ cheie: 'k', titlu: 'Test', resetare });
    [...w.document.querySelectorAll('button')].find(b => /Resetează/.test(b.textContent)).click();
    assert.deepEqual(Object.keys(w.localStorage).sort(), resetare ? ['alta-aplicatie'] : ['alta-aplicatie', 'k-xp', 'stat:k']);
    assert.match(intrebare, resetare ? /puncte.*statistici/ : /^Ștergi tot progresul\?$/);
    w.close();
  }
});

test('lecțiile pornesc și cu stocare coruptă sau blocată', () => {
  const ruleaza = (pregateste) => {
    const dom = new JSDOM('<body><div id="app"></div><button id="theme"></button></body>', { url: 'https://talantul-in-negot.github.io/app/', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window; w.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    w.Element.prototype.scrollIntoView ??= function () {}; w.scrollTo = () => {};
    pregateste(w); w.DATA = { units: [] };
    w.eval(readFileSync(cale('lectii.v1.js'), 'utf8'));
    w.Lectii.start({ cheie: 'k', titlu: 'Test' });
    return w;
  };
  const coruptă = ruleaza(w => w.localStorage.setItem('k', '{nu e json'));
  assert.ok(coruptă.document.getElementById('app').children.length > 0);
  const nenumeric = ruleaza(w => w.localStorage.setItem('k', '"text"'));
  assert.ok(nenumeric.document.getElementById('app').children.length > 0);
  const blocata = ruleaza(w => { Object.defineProperty(w, 'localStorage', { get() { throw new w.DOMException('blocat', 'SecurityError'); } }); });
  assert.ok(blocata.document.getElementById('app').children.length > 0);
});

// ---------- reluarea greșelilor (repetare spațiată) ----------
const cheia = () => S.rezumat('ro').deReluat[0].k;
test('o greșeală e de reluat imediat; după reușite revine peste 1 și 3 zile, apoi e stăpânită', () => {
  curat();
  S.log('ro', { e: 'R', s: 'A', ok: false, q: 'Infinitivul', c: 'a merge' }, ziua(10));
  assert.equal(S.rezumat('ro', ziua(10)).scadente.length, 1);
  S.reluare('ro', cheia(), true, ziua(10));                       // prima reușită: peste 1 zi
  assert.equal(S.rezumat('ro', ziua(10)).scadente.length, 0);
  assert.equal(S.rezumat('ro', ziua(11)).scadente.length, 1);
  S.reluare('ro', cheia(), true, ziua(11));                       // a doua: peste 3 zile
  assert.equal(S.rezumat('ro', ziua(13)).scadente.length, 0);
  assert.equal(S.rezumat('ro', ziua(14)).scadente.length, 1);
  S.reluare('ro', cheia(), true, ziua(14));                       // a treia: stăpânită
  const r = S.rezumat('ro', ziua(30));
  assert.equal(r.scadente.length, 0); assert.equal(r.stapanite, 1); assert.equal(r.deReluat.length, 1); // rămâne în istoric
});

test('„nu știam” o readuce mâine; o nouă greșeală în aplicație o face din nou scadentă', () => {
  curat();
  S.log('ro', { e: 'R', s: 'A', ok: false, q: 'Q', c: 'x' }, ziua(10));
  S.reluare('ro', cheia(), true, ziua(10)); S.reluare('ro', cheia(), false, ziua(11));
  assert.equal(S.rezumat('ro', ziua(11)).scadente.length, 0);
  assert.equal(S.rezumat('ro', ziua(12)).scadente.length, 1);
  S.reluare('ro', cheia(), true, ziua(12));
  S.log('ro', { e: 'R', s: 'A', ok: false, q: 'Q', c: 'x' }, ziua(12));
  assert.equal(S.rezumat('ro', ziua(12)).scadente.length, 1);
  assert.equal(S.reluare('ro', 'inexistenta', true), null);
});

test('reluarea nu schimbă cifrele de răspunsuri', () => {
  curat();
  S.log('ro', { e: 'R', s: 'A', ok: false, q: 'Q', c: 'x' }, ziua(10));
  const inainte = S.rezumat('ro', ziua(10));
  S.reluare('ro', cheia(), true, ziua(10));
  const dupa = S.rezumat('ro', ziua(10));
  assert.equal(dupa.n, inainte.n); assert.equal(dupa.ok, inainte.ok);
});

test('ecranul de reluare: arată răspunsul, apoi „știam / nu știam”, apoi încheie', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română', sectiune: q => q.key });
  raspuns(w, { q: 'Alege verbul', key: 'Verb' }, false, 'a merge', 'a mere');
  raspuns(w, { q: 'Alege nume', key: 'Nume' }, false, 'masă', 'masa');
  w.Statistici.deschide({ app: 'ro' });
  const btn = t => [...w.document.querySelectorAll('.st-fond button')].find(b => b.textContent.includes(t));
  assert.match(btn('Reia greșelile').textContent, /\(2\)/);
  btn('Reia greșelile').click();
  let text = w.document.querySelector('.st-fond').textContent;
  assert.match(text, /Reluare · 1 din 2/); assert.doesNotMatch(text, /Corect:/);   // răspunsul se vede doar după „Arată”
  btn('Arată răspunsul').click();
  assert.match(w.document.querySelector('.st-fond').textContent, /Corect: /);
  btn('Știam').click();
  assert.match(w.document.querySelector('.st-fond').textContent, /Reluare · 2 din 2/);
  btn('Arată răspunsul').click(); btn('Nu știam').click();
  text = w.document.querySelector('.st-fond').textContent;
  assert.match(text, /Reluare încheiată/); assert.match(text, /1 știute, 1 de mai repetat/);
  btn('Înapoi la statistici').click();
  assert.match(w.document.querySelector('.st-fond').textContent, /Nimic de reluat acum/);
});

// ---------- export / import progres ----------
test('exportul ia doar chei cunoscute, nu și date de cont; importul le pune înapoi', () => {
  curat();
  mem['stat:ro'] = JSON.stringify({ n: 3, ok: 2 }); mem['verbul-xp'] = '{"xp":40}'; mem['mat6-v1'] = '{"studied":{}}';
  mem['sb-token'] = '"secret"'; mem['ci_pending_events'] = '[]'; mem['theme'] = '"dark"';
  const o = S.exportaProgres(ziua(10));
  assert.deepEqual(Object.keys(o.chei).sort(), ['mat6-v1', 'stat:ro', 'verbul-xp']);
  curat();
  const rez = S.importaProgres(JSON.parse(JSON.stringify(o)));
  assert.equal(rez.ok, true); assert.equal(rez.n, 3);
  assert.equal(mem['verbul-xp'], '{"xp":40}'); assert.equal(mem['sb-token'], undefined);
});

test('importul respinge fișierele greșite și ignoră cheile nepermise sau valorile stricate', () => {
  curat();
  assert.equal(S.importaProgres(null).ok, false);
  assert.equal(S.importaProgres({ de: 'altceva', v: 1, chei: {} }).ok, false);
  assert.equal(S.importaProgres({ de: 'talantul', v: 2, chei: {} }).ok, false);
  const rez = S.importaProgres({ de: 'talantul', v: 1, chei: { 'sb-token': '"x"', 'ci_pending_events': '[]', '__proto__': '{}', 'verbul-xp': 'nu e json', 'rom6-xp': '{"xp":1}', 'stat:ro': 5 } });
  assert.equal(rez.ok, true); assert.equal(rez.n, 1);
  assert.deepEqual(Object.keys(mem), ['rom6-xp', 'talantul-inainte']); // și copia de dinainte, ca să se poată pune la loc
  assert.equal(S.importaProgres({ de: 'talantul', v: 1, chei: { 'sb-token': '"x"' } }).ok, false);
});

test('ecranul oferă salvarea și încărcarea progresului, chiar fără statistici', () => {
  const w = pagina();
  w.Statistici.start({ app: 'ro', eticheta: 'Română' });
  w.Statistici.deschide({ app: 'ro' });
  const text = w.document.querySelector('.st-fond').textContent;
  assert.match(text, /Salvează progresul/); assert.match(text, /Încarcă progres/); assert.match(text, /Încă nu ai răspuns/);
});

test('cuvântul îngroșat din întrebare rămâne marcat în greșeli', () => {
  const d = S._aplica({ n: 0, ok: 0, s: {}, z: {}, g: [] }, { ok: false, s: 'x', q: 'Ce timp are verbul îngroșat?<br>Ea <b>fugi</b> repede.' }, new Date());
  assert.equal(d.g[0].q, 'Ce timp are verbul îngroșat? Ea **fugi** repede.');
  assert.equal(S.taie('Cuvântul [[căuta{{se}}m]] și sufixul {{se}}'), 'Cuvântul **căutasem** și sufixul **se**');
});

test('un marcaj tăiat la jumătate nu rămâne ca steluțe în text', () => {
  const t = S.taie('a '.repeat(77) + '<b>cuvânt foarte lung</b> final');
  assert.ok(t.endsWith('…'));
  assert.ok(!t.includes('*'), t);
});

// ---------- întrebări diferite cu același text; salvarea completă; ora de iarnă ----------
test('întrebări cu același text, dar alt răspuns corect sau alt cuvânt îngroșat, sunt greșeli diferite', () => {
  curat();
  const enunt = c => ({ s: 'A', q: 'Care enunț este corect?', c });
  S.log('ro', { ...enunt('Ei vin.'), ok: false, a: 'x' }, ziua(10));
  S.log('ro', { ...enunt('Noi mergem.'), ok: false, a: 'y' }, ziua(10));
  S.log('ro', { ...enunt('Noi mergem.'), ok: true }, ziua(10));
  assert.deepEqual(S.rezumat('ro', ziua(10)).deReluat.map(g => [g.c, g.n, g.r]).sort(), [['Ei vin.', 1, false], ['Noi mergem.', 1, true]]);
  curat();
  S.log('ro', { s: 'A', ok: false, q: 'Ce e îngroșat? Merge <b>cu viteză</b> pe hol.', c: 'complement' }, ziua(10));
  S.log('ro', { s: 'A', ok: false, q: 'Ce e îngroșat? Merge cu viteză <b>pe hol</b>.', c: 'complement' }, ziua(10));
  assert.equal(S.rezumat('ro', ziua(10)).deReluat.length, 2);
});

test('greșelile păstrate cu cheia veche sunt recunoscute, nu dublate', () => {
  curat();
  mem['stat:ro'] = JSON.stringify({ n: 1, ok: 0, s: {}, z: {}, g: [{ k: 'care enunt este corect', q: 'Care enunț este corect?', c: 'Ei vin.', a: 'x', s: 'A', n: 1, t: 1, r: false }] });
  S.log('ro', { s: 'A', ok: false, q: 'Care enunț este corect?', c: 'Noi mergem.' }, ziua(10)); // altă întrebare
  S.log('ro', { s: 'A', ok: true, q: 'Care enunț este corect?', c: 'Ei vin.' }, ziua(10));     // cea veche, acum corectă
  assert.deepEqual(S.rezumat('ro', ziua(10)).deReluat.map(g => [g.c, g.r]).sort(), [['Ei vin.', true], ['Noi mergem.', false]]);
});

test('exportul cuprinde progresul de la pian și cel mai bun scor de la engleză', () => {
  curat();
  const chei = ['pian.progress.v1', 'pian.scores.v1', 'pian.edits.v1', 'best', 'best_Ana'];
  chei.forEach(k => { mem[k] = '1'; }); mem['pian.altceva'] = '1';
  assert.deepEqual(Object.keys(S.exportaProgres().chei).sort(), [...chei].sort());
});

test('import fără loc destul: datele vechi rămân toate, cum spune și mesajul', () => {
  curat();
  const LIMITA = 100, set = localStorage.setItem;
  localStorage.setItem = (k, v) => { const alte = Object.keys(mem).filter(x => x !== k).reduce((n, x) => n + mem[x].length, 0); if (alte + v.length > LIMITA) throw new Error('quota'); mem[k] = v; };
  try {
    const plin = n => JSON.stringify('x'.repeat(n));
    mem['a-xp'] = plin(60); mem['b-xp'] = plin(10); const inainte = { ...mem };
    const rez = S.importaProgres({ de: 'talantul', v: 1, chei: { 'a-xp': plin(5), 'b-xp': plin(80), 'c-xp': plin(50) } });
    assert.equal(rez.ok, false); assert.deepEqual(mem, inainte);
  } finally { localStorage.setItem = set; }
});

test('reluarea de mâine rămâne mâine și când se schimbă ora', () => {
  const tz = process.env.TZ; process.env.TZ = 'Europe/Bucharest';
  try {
    curat();
    S.log('ro', { s: 'A', ok: false, q: 'Q', c: 'x' }, new Date(2026, 9, 24, 18));
    const d = new Date(S.reluare('ro', cheia(), true, new Date(2026, 9, 25, 12)).d); // 25 octombrie are 25 de ore
    assert.deepEqual([d.getDate(), d.getHours()], [26, 0]);
  } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});

test('fereastra de statistici: Tab rămâne în ea, iar la închidere focusul revine unde era', () => {
  const w = pagina(), d = w.document;
  const b = d.createElement('button'); d.body.append(b); b.focus();
  w.Statistici.start({ app: 'ro', eticheta: 'Română' });
  raspuns(w, { q: 'Q' }, false, 'a', 'b');
  w.Statistici.deschide({ app: 'ro' });
  const butoane = [...d.querySelectorAll('.st-fer button')], tab = shiftKey => d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }));
  assert.equal(d.activeElement, butoane[0]);
  tab(true); assert.equal(d.activeElement, butoane.at(-1));
  tab(false); assert.equal(d.activeElement, butoane[0]);
  const sapt = butoane.find(x => /Ultimele 7 zile/.test(x.textContent)); sapt.focus(); sapt.click();
  assert.match(d.activeElement.textContent, /Ultimele 7 zile/);
  d.querySelector('.st-x').click(); assert.equal(d.activeElement, b);
});

// ---------- fișierul de progres vine de oriunde ----------
test('importul: un fișier meșterit nu poate aduce marcaje HTML sau valori de alt fel', () => {
  curat();
  const rau = '<img src=x onerror=alert(1)>', chei = o => S.importaProgres({ v: 1, de: 'talantul', chei: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)])) });
  for (const [k, v] of [['best_Ana', rau], ['best', '90'], ['best_Ana', { a: 1 }], ['best_Ana', 1000], ['prof_Ana', { xp: rau }], ['prof_Ana', { daily: { d: { x: [rau] } } }], ['xp_Ana', { zile: { serie: rau } }], ['st_Ana', { k: { w: rau } }],
    ['friends', { Ion: { x: rau } }], ['players', { length: 1 }], ['players', []], ['players', [1]], ['cur', 7], ['stat:ro', 'text'], ['rom6-v1', null]]) assert.equal(chei({ [k]: v }).ok, false, k + ' ' + JSON.stringify(v));
  const bune = { best_Ana: 95, players: ['Ana', 'I <3 U'], cur: 'Ana', prof_Ana: { xp: 10, badges: ['first'], last: '2026-12-1', daily: { d: '', done: false, sc: 0 } }, st_Ana: { 'be|I ___ here': { b: 1, d: 2, w: 0, n: 1 } }, 'xp_Ana': { xp: 10 }, friends: { Ion: { x: 5, b: 1, d: '2026-12-1' } }, 'rom6-xp': { xp: 3 } };
  assert.deepEqual(chei(bune), { ok: true, n: 8, inapoi: true });
  assert.equal(chei({ best_Ana: rau, cur: 'Ana' }).n, 1); // restul fișierului se încarcă
});

// ---------- greșelile se pot rezolva din nou ----------
const btnSt = (w, t) => [...w.document.querySelectorAll('.st-fond button')].find(b => b.textContent.includes(t));
const GRILA = { type: 'mcq', q: 'Care pereche conține antonime?', options: ['glas - voce', '[[jilav]] - uscat', 'geam - <b>fereastră</b>'], answer: 1 };
test('reluarea unei grile arată variantele, iar aplicația verifică alegerea', () => {
  const w = pagina(); w.Statistici.start({ app: 'ro', eticheta: 'R' });
  raspuns(w, GRILA, false, GRILA.options[1], GRILA.options[0]);
  w.Statistici.deschide({ app: 'ro' }); btnSt(w, 'Reia greșelile').click();
  const fer = w.document.querySelector('.st-fond');
  assert.equal(fer.querySelectorAll('.st-var button').length, 3); assert.doesNotMatch(fer.textContent, /corect|null|undefined/i);
  btnSt(w, 'glas').focus(); btnSt(w, 'glas').click();
  assert.match(fer.textContent, /Răspunsul corect: jilav - uscat/); assert.doesNotMatch(fer.textContent, /null|undefined/);
  assert.match(w.document.activeElement.textContent, /Mai departe/); // focusul nu rămâne pe un buton dezactivat
  btnSt(w, 'Mai departe').click(); assert.match(fer.textContent, /0 știute, 1 de mai repetat/);
});
test('alegerea corectă la reluare amână greșeala; „Nu știu” nu', () => {
  for (const [t, ok] of [['jilav', true], ['Nu știu', false]]) {
    const w = pagina(); w.Statistici.start({ app: 'ro', eticheta: 'R' });
    raspuns(w, GRILA, false, GRILA.options[1], GRILA.options[0]);
    w.Statistici.deschide({ app: 'ro' }); btnSt(w, 'Reia greșelile').click(); btnSt(w, t).click();
    const g = w.Statistici.rezumat('ro').deReluat[0];
    assert.equal(g.r, ok); assert.equal(g.b, ok ? 1 : 0); assert.equal(w.Statistici.rezumat('ro').n, 1);
  }
});
test('adevărat/fals se poate apăsa; la potrivire și grupare se văd listele, fără să dea răspunsul de gol', () => {
  const w = pagina(); w.Statistici.start({ app: 'ro', eticheta: 'R' });
  raspuns(w, { type: 'tf', q: 'Verbul e o parte de vorbire.', answer: true }, false, 'Adevărat', 'Fals');
  w.Statistici.deschide({ app: 'ro' }); btnSt(w, 'Reia greșelile').click(); btnSt(w, 'Adevărat').click();
  assert.match(w.document.querySelector('.st-fond').textContent, /Corect!/);
  assert.deepEqual(S.variante({ type: 'match', pairs: [['x', 'c'], ['y', 'a'], ['z', 'b']] }), { l: ['x', 'y', 'z'], r: ['a', 'b', 'c'] });
  assert.deepEqual(S.variante({ type: 'classify', items: [{ t: 'casă', c: 1 }], categories: ['verb', 'substantiv'], figure: 'f' }), { l: ['casă'], r: ['verb', 'substantiv'], f: 1 });
  assert.equal(S.variante({ type: 'fill', q: 'x', answers: ['y'] }), null);
});
test('variante lungi, egale după tăiere, sau fără răspunsul corect printre ele: se văd, dar nu se apasă', () => {
  const w = pagina(), lung = 'a'.repeat(200); w.Statistici.start({ app: 'ro', eticheta: 'R' });
  raspuns(w, { type: 'mcq', q: 'Q', options: [lung + 'x', lung + 'y'], answer: 0 }, false, lung + 'x', lung + 'y');
  w.Statistici.deschide({ app: 'ro' }); btnSt(w, 'Reia greșelile').click();
  assert.equal(w.document.querySelector('.st-var'), null); assert.equal(w.document.querySelectorAll('.st-card li').length, 2); assert.ok(btnSt(w, 'Arată răspunsul'));
});

test('răspunsul corect în exerciții e o reluare reușită, cel mult una pe zi', () => {
  curat();
  const da = z => S.log('ro', { s: 'A', ok: true, q: 'Q', c: 'x' }, ziua(z)), scad = z => S.rezumat('ro', ziua(z)).scadente.length;
  S.log('ro', { s: 'A', ok: false, q: 'Q', c: 'x' }, ziua(10));
  da(10); da(10); da(10);
  assert.equal(scad(10), 0); assert.equal(scad(11), 1); assert.equal(S.rezumat('ro', ziua(10)).stapanite, 0);
  da(11); assert.equal(scad(13), 0); assert.equal(scad(14), 1);
  da(14); assert.equal(S.rezumat('ro', ziua(14)).stapanite, 1); assert.equal(scad(30), 0);
  S.log('ro', { s: 'A', ok: false, q: 'Q', c: 'x' }, ziua(20)); assert.equal(scad(20), 1);
});
test('„De reluat” nu numără greșelile stăpânite', () => {
  const w = pagina();
  w.localStorage.setItem('stat:ro', JSON.stringify({ e: 'R', n: 2, ok: 0, s: {}, z: {}, g: [{ k: 'a', q: 'A', c: '1', s: 'S', n: 1, t: 1, m: true, r: true, d: 0 }, { k: 'b', q: 'B', c: '2', s: 'S', n: 1, t: 1, d: 0 }] }));
  w.Statistici.deschide({ app: 'ro' }); assert.ok(btnSt(w, 'De reluat (1)'));
});

test('seria pentru grafic: zile, săptămâni de luni și luni, cu cele goale la locul lor; și peste schimbarea orei', () => {
  const d = { z: { '2026-10-24': [4, 2], '2026-10-26': [10, 8], '2026-11-01': [2, 1], '2026-09-30': [5, 5] } }, now = new Date(2026, 10, 1, 12);
  const zile = S.serie(d, 'zile', now); assert.equal(zile.length, 14); assert.deepEqual([zile[13].n, zile[7].n, zile[5].n, zile[6].n], [2, 10, 4, 0]);
  const sapt = S.serie(d, 'sapt', now); assert.equal(sapt.length, 13); assert.ok(sapt.every(x => x.de.getDay() === 1)); assert.deepEqual([sapt[12].n, sapt[12].ok, sapt[11].n], [12, 9, 4]);
  const luni = S.serie(d, 'luni', now); assert.equal(luni.length, 12); assert.deepEqual(luni.slice(-3).map(x => x.n), [5, 14, 2]);
  assert.deepEqual(S.vederi(d, now), ['zile', 'sapt']); assert.deepEqual(S.vederi({ z: {} }, now), []);
  assert.deepEqual(S.vederi({ z: { '2026-01-01': [1, 1] } }, now), ['zile', 'sapt', 'luni']);
});

test('comparația cu săptămâna trecută apare doar cu destule răspunsuri', () => {
  const now = new Date(2026, 10, 14, 12);
  assert.deepEqual(S.comparatie({ z: { '2026-11-14': [10, 8], '2026-11-07': [20, 10] } }, now), { acum: 80, inainte: 50 });
  assert.equal(S.comparatie({ z: { '2026-11-14': [10, 8], '2026-11-07': [3, 0] } }, now), null);
});

test('săptămâna: ultimele 7 zile din toate aplicațiile, pe secțiuni, cu greșelile nereluate', () => {
  curat();
    const zi = n => new Date(2026, 11, 23 - n, 12), pune = (app, e, s, n, ok, ev = {}) => S.log(app, Object.assign({ e, s, ok }, ev), zi(n));
    for (let i = 0; i < 4; i++) pune('matematica', 'Matematică', 'Procente', 0, true, { q: 'p' + i, c: 'x' });
    pune('matematica', 'Matematică', 'Procente', 2, false, { q: 'Cât e 20% din 50?', c: '10', a: '20' });
    pune('matematica', 'Matematică', 'Rapoarte', 2, false, { q: 'r', c: '1', a: '2' }); pune('matematica', 'Matematică', 'Rapoarte', 0, true, { q: 'r', c: '1' }); // reluată cu bine
    pune('romana', 'Limba română', 'Verbul', 6, true, { q: 'v', c: 'da' });
    pune('romana', 'Limba română', 'Vechi', 7, false, { q: 'veche', c: 'da', a: 'nu' }); pune('ro', 'Verbul', 'X', 20, true, { q: 'y' });
    const s = S.saptamana(zi(0));
    assert.deepEqual([s.de, s.pana, s.zile, s.n, s.ok, s.inainte], ['2026-12-17', '2026-12-23', 3, 8, 6, 1]);
    assert.deepEqual(s.aplicatii.map(a => a.app), ['matematica', 'romana']);
    assert.deepEqual(s.aplicatii[0].sectiuni, [{ s: 'Procente', n: 5, ok: 4 }, { s: 'Rapoarte', n: 2, ok: 1 }]);
    assert.deepEqual(s.aplicatii[0].greu, [{ s: 'Procente', n: 1, ex: { q: 'Cât e 20% din 50?', c: '10', a: '20' } }]);
    const t = S.textSaptamana(zi(0), { elev: 'Ana', planuri: [{ app: 'matematica', t: '2026-12-25', n: 'fracții' }] });
    assert.match(t, /17 decembrie – 23 decembrie\nElev: Ana\nZile cu exerciții: 3 din 7. Răspunsuri: 8, din care corecte 75%/);
    assert.match(t, /Matematică: 7 răspunsuri, 71% corecte\n {2}S-a lucrat la: Procente \(4 din 5\); Rapoarte \(1 din 2\)\n {2}Mai greu: Procente \(1 greșeală\)\n {2}Exemplu: Cât e 20% din 50\?\n {4}Răspuns dat: 20. Corect: 10\./);
    assert.match(t, /Teste care urmează:\n {2}vineri, 25 decembrie: Matematică, fracții/); assert.match(t, /Cereți o explicație cu voce tare despre „Procente”/);
    assert.doesNotMatch(t, /Vechi|undefined|NaN|null/);
    assert.match(S.textSaptamana(new Date(2027, 5, 1)), /nu sunt răspunsuri/);
    assert.equal(Object.keys(JSON.parse(mem['stat:matematica']).w).length, 2);
});

test('planul pentru test se mută odată cu progresul', () => {
  curat(); mem['plan:matematica'] = '{"t":"2026-12-25"}'; mem.altceva = '1';
  const o = S.exportaProgres(); assert.deepEqual(Object.keys(o.chei), ['plan:matematica']); curat(); assert.equal(S.importaProgres(o).ok, true); assert.equal(mem['plan:matematica'], '{"t":"2026-12-25"}');
});

test('verificarea târzie: o greșeală stăpânită mai e întrebată o dată, după 21 de zile', () => {
  const ia = () => S.rezumat('ro', ziua(1)).deReluat[0].k, sc = d => S.rezumat('ro', d).scadente.length, luna = z => new Date(ziua(14).getFullYear(), ziua(14).getMonth(), z, 12);
  const pana = () => { curat(); S.log('ro', { e: 'R', s: 'A', ok: false, q: 'Q', c: 'x' }, ziua(10)); [10, 11, 14].forEach(z => S.reluare('ro', ia(), true, ziua(z))); };
  pana(); assert.equal(S.rezumat('ro', luna(20)).stapanite, 1); assert.equal(sc(luna(34)), 0); assert.equal(sc(luna(35)), 1);
  S.reluare('ro', ia(), true, luna(35)); assert.equal(sc(luna(200)), 0); assert.equal(S.rezumat('ro', luna(200)).stapanite, 1); // o știe: gata
  pana(); S.reluare('ro', ia(), false, luna(35)); assert.equal(S.rezumat('ro', luna(35)).stapanite, 0); assert.equal(sc(luna(36)), 1); // nu o mai știe: de la capăt
  pana(); S.log('ro', { s: 'A', ok: true, q: 'Q', c: 'x' }, luna(20)); assert.equal(sc(luna(35)), 1); // răspunsă corect mai devreme: verificarea rămâne
  S.log('ro', { s: 'A', ok: true, q: 'Q', c: 'x' }, luna(36)); assert.equal(sc(luna(200)), 0); // și răspunsul din exerciții ține loc de verificare
});
test('verificarea târzie: ecranul spune „O mai știi?”, iar rezultatele simulărilor intră în progresul salvat', () => {
  const w = pagina(), g = { k: 'a', q: 'A', c: '1', s: 'S', n: 1, t: 1, m: true, r: true, b: 3, d: 5 };
  w.localStorage.setItem('stat:ro', JSON.stringify({ e: 'R', n: 1, ok: 0, s: {}, z: {}, g: [g] })); w.localStorage.setItem('sim:ro', '{"l":[]}');
  w.Statistici.deschide({ app: 'ro', reia: true }); assert.match(w.document.querySelector('.st-corp').textContent, /O mai știi\? · 1 din 1/);
  assert.ok('sim:ro' in w.Statistici.exportaProgres().chei);
  w.localStorage.setItem('stat:ro', JSON.stringify({ e: 'R', n: 1, ok: 0, s: {}, z: {}, g: [Object.assign({}, g, { d: Date.now() + 5 * 864e5 })] }));
  w.Statistici.deschide({ app: 'ro' }); assert.match(w.document.querySelector('.st-corp').textContent, /Toate greșelile sunt stăpânite.*Verificăm dacă le mai știi/);
});
