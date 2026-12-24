// „Găsește greșeala” și fișa de tipărit (antrenor.v1.js cu robotel.v2.js, exercitii.v1.js, statistici.v1.js și calcul.v1.js)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const cod = f => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8');
const MODULE = ['exercitii.v1.js', 'statistici.v1.js', 'calcul.v1.js', 'antrenor.v1.js', 'robotel.v2.js'].map(cod);
const ferestre = []; after(() => ferestre.forEach(w => w.close()));
const PROCENTE = [
  { type: 'fill', q: 'Cât face 3 · 4?', answers: ['12'], why: 'Trei de patru.' }, { type: 'fill', q: 'Cât este 10% din 50 lei?', answers: ['5 lei', '5'], why: 'Un sfert <b>nu</b>.' },
  { type: 'mcq', q: 'Cât este 50% din 8?', options: ['4', '2', '16'], answer: 0, why: 'Jumătate.' }, { type: 'mcq', q: 'Cât este 25% din 8?', options: ['4', '2'], answer: 1 }, { type: 'tf', q: '100% din 3 este 3.', answer: true },
];
const FORME = [
  { type: 'classify', q: 'Încadrează.', categories: ['Par', 'Impar', 'Zero'], items: [{ t: 'doi', c: 0 }, { t: 'trei', c: 1 }, { t: 'patru', c: 0 }, { t: 'nimic', c: 2 }], why: 'Parele se împart la 2.' },
  { type: 'match', q: 'Potrivește.', pairs: [['a', 'A mare'], ['b', 'B mare'], ['c', 'C mare'], ['d', 'D mare']], why: 'Aceeași literă.' },
];
const CARD = [{ type: 'card', q: 'Povestește.', a: 'Oricum' }];
function porneste(cfg = {}, seturi = [['Procente', PROCENTE], ['Forme', FORME]], stocare = {}) {
  const w = new JSDOM('<!DOCTYPE html><html lang="ro"><body><main>pagina</main></body></html>', { runScripts: 'outside-only', url: 'https://exemplu.test/', pretendToBeVisual: true }).window; ferestre.push(w);
  w.matchMedia = () => ({ matches: true, addEventListener() {}, addListener() {} }); w.HTMLCanvasElement.prototype.getContext = () => null;
  Object.entries(stocare).forEach(([k, v]) => w.localStorage.setItem(k, v)); MODULE.forEach(c => w.eval(c)); w.Statistici.start({ app: 'proba', nume: 'Probă' });
  w.Robotel.init(Object.assign({ titlu: 'Probă', raspunde: () => [], seturi: () => seturi.map(([nume, q]) => ({ nume, intrebari: () => q, mergi() {} })) }, cfg)); return w;
}
const out = w => w.document.querySelector('[data-rb="raspuns"]'), spune = (w, q) => { w.Robotel.open(); w.Robotel.ask(q); return out(w).textContent; };
const buton = (w, t, unde = out(w)) => [...unde.querySelectorAll('button')].find(b => !b.hidden && b.textContent.includes(t));

test('se înțeleg cererile, iar cele vecine rămân ale lor', () => {
  const w = porneste();
  for (const q of ['Găsește greșeala', 'găsește greșeala', 'hai să căutăm greșeala', 'vreau să găsesc greșeala la procente']) assert.match(spune(w, q), /Găsește greșeala · 1 din/, q);
  for (const q of ['Fișă de tipărit', 'fă-mi o fișă', 'fă-mi o fișă de lucru la procente', 'vreau o fișă cu 10 întrebări', 'tipărește o fișă', 'fișă la forme']) assert.match(spune(w, q), /Fișă de tipărit · /, q);
  for (const q of ['caută greșelile mele', 'unde am greșit', 'fișă de lectură', 'greșelile mele']) assert.doesNotMatch(spune(w, q), /Găsește greșeala · 1|Fișă de tipărit · /, q);
});

test('fiecare rundă are un singur rând greșit, iar corectarea are răspunsul bun', () => {
  const BUN = { doi: 'Par', trei: 'Impar', patru: 'Par', nimic: 'Zero', a: 'A mare', b: 'B mare', c: 'C mare', d: 'D mare', 'Cât face 3 · 4?': '12', 'Cât este 10% din 50 lei?': '5 lei', 'Cât este 50% din 8?': '4', 'Cât este 25% din 8?': '2', '100% din 3 este 3.': 'Adevărat' };
  let runde = 0;
  for (let i = 0; i < 25; i++) {
    const w = porneste(); spune(w, 'Găsește greșeala');
    for (let k = 0; k < 3; k++) {
      const card = out(w).querySelector('.rb-joc'); if (!card || !/din/.test(card.textContent)) break; runde++;
      const rd = [...card.querySelectorAll('.opt')], ce = rd.map(b => { const t = b.textContent, j = t.lastIndexOf('→'); return [t.slice(0, j).trim(), t.slice(j + 1).trim()]; });
      ce.forEach(([s]) => assert.ok(s in BUN, s)); const gr = ce.map(([s, d], n) => d === BUN[s] ? -1 : n).filter(n => n >= 0); assert.equal(gr.length, 1, JSON.stringify(ce));
      assert.equal(new Set(ce.map(x => x[0])).size, ce.length);
      const bun = gr[0] ? 0 : 1; rd[bun].click(); assert.match(card.textContent, /Rândul acesta e corect\. Mai caută/); assert.ok(rd[bun].disabled); assert.equal(rd[gr[0]].disabled, false);
      rd[gr[0]].click(); assert.match(card.textContent, /Aici era greșeala/);
      const sub = card.nextElementSibling, camp = sub.querySelector('input');
      if (camp) { camp.value = BUN[ce[gr[0]][0]]; camp.dispatchEvent(new w.Event('input', { bubbles: true })); (buton(w, 'Verifică', sub)).click(); assert.match(sub.textContent, /Corect|Bravo|✓/); }
      else { const o = [...sub.querySelectorAll('.opt')]; if (o.length) { assert.ok(!o.some(x => x.textContent.trim() === ce[gr[0]][1]), 'varianta greșită nu se mai dă'); o.find(x => x.textContent.trim() === BUN[ce[gr[0]][0]]).click(); } else assert.match(sub.textContent, /Corect: /); }
      const mai = buton(w, 'Următoarea', sub) || buton(w, 'Vezi rezultatul', sub); assert.ok(mai, sub.textContent); mai.click();
    }
    assert.match(out(w).textContent, /Ai găsit 0 din \d din prima/);
    const j = JSON.parse(w.localStorage.getItem('stat:proba') || '{}'); JSON.stringify(j).includes('Unde se potrivește') && assert.fail('întrebările făcute pe loc nu intră în statistici');
  }
  assert.ok(runde >= 40, String(runde));
});

test('răspunsul greșit arătat e cel dat de elev, dacă există', () => {
  const q = { type: 'mcq', q: 'Cât este 50% din 8?', options: ['4', '2', '16', '6', '7', '9'], answer: 0 }; let vazut = 0;
  for (let i = 0; i < 12; i++) {
    const w = porneste({}, [['Procente', [q, PROCENTE[4], PROCENTE[0]].map(x => x.type === 'fill' ? Object.assign({}, x, { q: 'Scrie numărul doisprezece.' }) : x)]]);
    w.document.dispatchEvent(new w.CustomEvent('exercitii:raspuns', { detail: { q, ok: false, mod: 'exersare', sol: '4', dat: '9' } }));
    const t = spune(w, 'Găsește greșeala'); if (/50% din 8\?→ (?!4)/.test(t)) { vazut++; assert.match(t, /50% din 8\?→ 9/); }
  }
  assert.ok(vazut > 0);
});

test('calcule cu un pas greșit doar unde aplicația le cere; exercițiul propriu; aplicația doar cu întrebări deschise', () => {
  const w = porneste({ greseliCalcul: true }); let calc = 0, fara = 0;
  for (let i = 0; i < 10; i++) { const t = spune(w, 'Găsește greșeala la procente'); if (/costă|Calculează|Rezolvă/.test(t)) calc++; } assert.ok(calc > 0);
  const w2 = porneste(); for (let i = 0; i < 10; i++) if (/costă|Rezolvă/.test(spune(w2, 'Găsește greșeala la procente'))) fara++; assert.equal(fara, 0);
  let mers = 0; const e = porneste({ gaseste: { text: 'Aici ai un exercițiu.', buton: 'Mergi', mergi: () => { mers++; } } }); assert.match(spune(e, 'Găsește greșeala'), /Aici ai un exercițiu/); buton(e, 'Mergi').click(); assert.equal(mers, 1);
  const c = porneste({}, [['Interviu', CARD]]); assert.doesNotMatch(spune(c, 'Găsește greșeala'), /1 din/); assert.ok(!c.Antrenor || !JSON.stringify([...out(c).querySelectorAll('button')].map(b => b.textContent)).includes('Găsește greșeala'));
  assert.match(spune(c, 'Fișă de tipărit'), /1 întrebare/);
});

test('fișa: întrebările pe o foaie, răspunsurile pe alta, cu literele potrivite; se închide curat', () => {
  const w = porneste({}, [['Procente', PROCENTE], ['Forme', FORME], ['Deschise', CARD]]); let tiparit = 0; w.print = () => { tiparit++; };
  assert.match(spune(w, 'Fișă de tipărit'), /din toată aplicația/); buton(w, '8 întrebări').click();
  const f = w.document.querySelector('.rb-fisa'); assert.ok(f); assert.ok(w.document.documentElement.classList.contains('rb-tipar'));
  for (let i = 0; i < 10; i++) {
    const [a, b] = f.querySelectorAll('.rb-foaie'), li = x => [...x.querySelector(':scope > ol').children]; assert.equal(li(a).length, 8); assert.equal(li(b).length, 8);
    assert.match(a.textContent, /Nume: .*Data: /); assert.doesNotMatch(a.textContent, /Jumătate|Trei de patru|Oricum/);
    li(a).forEach((x, n) => {
      const r = li(b)[n].textContent, v = [...x.querySelectorAll('ol li')].map(y => y.textContent);
      if (/50% din 8/.test(x.textContent)) { assert.equal(v['abc'.indexOf(r[0])], '4'); assert.match(r, /^[abc]\) 4Jumătate\./); }
      if (/Potrivește/.test(x.textContent)) { const m = /([abcd])\) B mare/.exec(x.textContent)[1]; assert.ok(r.includes(m + ') b → B mare'), r); }
      if (/Încadrează/.test(x.textContent)) assert.match(r, /Par: doi, patruImpar: treiZero: nimic/);
      if (/100%/.test(x.textContent)) { assert.match(x.textContent, /☐ Adevărat/); assert.match(r, /^Adevărat/); }
      if (/10% din 50/.test(x.textContent)) assert.match(r, /5 lei/);
      if (/Povestește/.test(x.textContent)) assert.match(r, /Oricum/);
    });
    buton(w, 'Altele', f).click();
  }
  buton(w, 'Tipărește', f).click(); assert.equal(tiparit, 1);
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); assert.equal(w.document.querySelector('.rb-fisa'), null); assert.ok(!w.document.documentElement.classList.contains('rb-tipar'));
  assert.match(spune(w, 'fă-mi o fișă la procente'), /Fișă de tipărit · Procente/); buton(w, '5 întrebări').click(); assert.match(w.document.querySelector('.rb-foaie h3').textContent, /Fișă de lucru · Procente/);
});
