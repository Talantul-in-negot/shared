// Antrenorul robotelului: unde e greșeala, „Întreabă-mă tu” și planul pentru test (antrenor.v1.js, cu robotel.v2.js,
// exercitii.v1.js și statistici.v1.js)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';

const A = createRequire(import.meta.url)('../antrenor.v1.js');
const cod = f => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8');
const MODULE = ['exercitii.v1.js', 'statistici.v1.js', 'antrenor.v1.js', 'robotel.v2.js'].map(cod);
const ferestre = [];
after(() => ferestre.forEach(w => w.close()));

const MI = new Date(2026, 11, 23, 15); // miercuri, 23 decembrie 2026
const zi = d => d && [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');

test('unde e greșeala: numere', () => {
  const D = A.diferenta;
  assert.match(D('5', '-5'), /semnul/);
  assert.match(D('2,5', '25'), /10 de ori mai mic|virgula/);
  assert.match(D('300', '3'), /100 de ori mai mare/);
  assert.match(D('3/4', '4/3'), /răsturnat/);
  assert.match(D('2/4', '1/2'), /simplifica/);
  assert.match(D('72 m/s', '72 km/h'), /unitatea de măsură e alta: „km\/h”/);
  assert.match(D('72', '72 km/h'), /lipsește „km\/h”/);
  assert.match(D('7', '12', 'Cât face 3 · 4?'), /ai făcut o adunare, iar aici trebuia o înmulțire/);
  assert.match(D('6', '8', 'Calculează 2³.'), /înmulțit baza cu exponentul. 2 la puterea 3 înseamnă 2 · 2 · 2/);
  assert.match(D('21', '12'), /ordine inversă/);
  assert.match(D('41', '42'), /o unitate distanță/);
  assert.match(D('10', '37'), /mai mic decât/);
  assert.equal(D('4', '4', '2 + 2')?.includes('operați'), false);
  assert.doesNotMatch(D('4', '9', 'Ana are 2 mere și 2 pere, iar Dan 5.'), /adunare|înmulțire/); // trei numere: nu ghicim operația
});

test('unde e greșeala: cuvinte', () => {
  const D = A.diferenta;
  assert.match(D('goed', 'went') ?? '', /^$/);
  assert.match(D('mergi', 'merge'), /ai pus „i”, trebuia „e”/);
  assert.match(D('copi', 'copii'), /Lipsește o literă: „i”/);
  assert.match(D('copiii', 'copii'), /literă în plus: „i”/);
  assert.match(D('intr-o', 'într-o'), /diacriticele/);
  assert.match(D('întro', 'într-o'), /cratimă: „într-o”/);
  assert.match(D('didnt', "didn't"), /apostroful/);
  assert.match(D('cântase', 'cântaseră'), /terminația e „-ră”|terminația/);
  assert.match(D('was she happy', 'she was happy'), /ordinea/);
  assert.match(D("They didn't went home.", "They didn't go home."), /„went” în loc de „go”/);
  assert.match(D('He go home', "He didn't go home"), /Lipsește: „didn't”/);
  assert.equal(D('antonime', 'sinonime') === null || /liter/.test(D('antonime', 'sinonime')), true);
  assert.equal(D('subiect', 'predicat'), null);
  assert.equal(D('la fel', 'La fel.'), null);
  assert.equal(D('A ∪ B = 3', 'A ∩ B = 3'), null);
  assert.equal(D('{1, 3, 5, 11}', '{1, 3, 5, 9}'), 'Lipsește 9. În plus: 11.');
  assert.equal(D('{3, 1}', '{1, 3}'), null); // aceeași mulțime, altă ordine
});

test('compara: fiecare tip de întrebare', () => {
  const text = r => r.map(l => l.map(x => x.d ?? x).join('')).join('\n');
  assert.equal(text(A.compara({ q: { type: 'mcq', q: 'x', options: ['a', 'b'], answer: 1 }, dat: 'a' })), 'Ai ales „a”. Răspunsul bun este „b”.');
  assert.match(text(A.compara({ q: { type: 'tf', q: 'x', answer: false }, dat: 'Adevărat', val: true })), /în propoziție e ceva greșit/);
  assert.match(text(A.compara({ q: { type: 'fill', q: 'x', answers: ['merge', 'mergea'] }, dat: 'mergeaa' })), /Corect: „mergea”[^]*literă în plus/);
  const m = text(A.compara({ q: { type: 'match', q: 'x', pairs: [['a', '1'], ['b', '2'], ['c', '3']] }, val: ['1', '3', '2'] }));
  assert.match(m, /Ai pus bine 1 din 3/); assert.match(m, /b → 2 \(ai pus: 3\)/); assert.doesNotMatch(m, /a → 1/);
  assert.match(text(A.compara({ q: { type: 'classify', q: 'x', categories: ['A', 'B'], items: [{ t: 'm', c: 0 }] }, val: ['1'] })), /m → A \(ai pus: B\)/);
});

test('ziua testului și materia lui', () => {
  for (const [q, z, ce] of [
    ['am test vineri la fracții', '2026-12-25', 'fracții'], ['Am test mâine din verb.', '2026-12-24', 'verb'], ['poimâine avem lucrare la Rapoarte și proporții', '2026-12-25', 'Rapoarte și proporții'],
    ['la fracții am test luni', '2026-12-28', 'fracții'], ['am test miercuri', '2026-12-30', ''], ['am test pe 15 ianuarie la unitatea 3', '2027-1-15', 'unitatea 3'],
    ['am test pe 15.01 la verb', '2027-1-15', 'verb'], ['am test vineri săptămâna viitoare la verb', '2027-1-1', 'verb'], ['am teză peste 5 zile la modul conjunctiv', '2026-12-28', 'modul conjunctiv'],
    ['am test peste o săptămână', '2026-12-30', ''], ['am un test', undefined, ''], ['am test la numere întregi', undefined, 'numere întregi'], ['am test joia la 3 4', '2026-12-24', '3 4'], ['fă-mi un plan pentru testul de vineri', '2026-12-25', ''],
    ['am test pe 26', '2026-12-26', ''], ['am test pe 5', '2027-1-5', ''],
  ]) { const r = A.citestePlan(q, MI); assert.equal(zi(r.zi) ?? undefined, z, q); assert.equal(r.ce, ce, q); }
});

test('împărțirea pe zile: lecții, apoi greșeli și test de probă, în ziua testului regulile', () => {
  const pe = (nr, zile) => A.imparte(nr, MI, new Date(2026, 11, 23 + zile)).map(x => x.z.slice(8) + x.f + x.s.join(''));
  assert.deepEqual(pe(1, 2), ['23invata0', '24proba0', '25recap0']); // exemplul arătat: miercuri, joi, vineri
  assert.deepEqual(pe(2, 1), ['23invata01', '24recap01']);
  assert.deepEqual(pe(1, 0), ['23recap0']);
  assert.deepEqual(pe(1, 3), ['23invata0', '24exerseaza0', '25proba0', '26recap0']);
  assert.deepEqual(pe(5, 3), ['23invata01', '24invata234', '25proba01234', '26recap01234']);
  for (let nr = 1; nr <= 12; nr++) for (let d = 1; d <= 30; d++) {
    const p = A.imparte(nr, MI, new Date(2026, 11, 23 + d)), inv = p.filter(x => x.f === 'invata').flatMap(x => x.s);
    assert.deepEqual(inv, Array.from({ length: nr }, (x, i) => i)); // fiecare lecție, o singură dată
    assert.equal(p.at(-1).f, 'recap'); assert.equal(new Set(p.map(x => x.z)).size, p.length); assert.ok(p.length <= 8);
  }
});

// ---------- în fereastra robotelului ----------
const SETURI = [
  { nume: 'Rapoarte', cap: 'Unitatea 2 · Rapoarte. Proporții', intrebari: Array.from({ length: 12 }, (x, i) => ({ type: 'mcq', q: 'Raport ' + i + '?', options: ['bun' + i, 'rău' + i], answer: 0, why: 'De aceea ' + i, sec: 'Rapoarte' })) },
  { nume: 'Procente', cap: 'Unitatea 2 · Rapoarte. Proporții', intrebari: Array.from({ length: 12 }, (x, i) => ({ type: 'fill', q: 'Procent ' + i + '?', answers: [String(100 + i)], sec: 'Procente' })) },
  { nume: 'Unghiuri', cap: 'Unitatea 5 · Geometrie', intrebari: [{ type: 'tf', q: 'Unghiul drept are 90 de grade.', answer: true, sec: 'Unghiuri' }] },
];
function porneste({ stocare = {}, cfg = {}, antrenor = true } = {}) {
  const w = new JSDOM('<!doctype html><body><main></main></body>', { url: 'https://exemplu.test/matematica/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  ferestre.push(w); w.HTMLElement.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  for (const k in stocare) w.localStorage.setItem(k, JSON.stringify(stocare[k]));
  MODULE.forEach((m, i) => { if (antrenor || i !== 2) w.eval(m); });
  w.Statistici.start({ app: 'matematica', eticheta: 'Matematică', sectiune: q => q.sec });
  w.deschis = [];
  w.Robotel.init(Object.assign({ treiD: false, glosar: [['raport', 'teorie', '', 'Raportul este câtul a două numere.']],
    seturi: () => SETURI.map(s => ({ nume: s.nume, cap: s.cap, intrebari: () => s.intrebari, lectie: () => w.deschis.push(s.nume) })) }, cfg));
  return w;
}
const out = w => w.document.querySelector('[data-rb="raspuns"]'), spune = (w, q) => { w.Robotel.open(); w.Robotel.ask(q); return out(w).textContent; };
const buton = (w, t, unde = out(w)) => [...unde.querySelectorAll('button')].find(b => !b.hidden && b.textContent.includes(t));
const raspunde = (w, bine) => {
  const inp = out(w).querySelector('input.txt');
  if (inp) { inp.value = bine ? String(100 + +/Procent (\d+)/.exec(out(w).textContent)[1]) : '7'; buton(w, 'Verifică').click(); return; }
  const o = [...out(w).querySelectorAll('.opt')]; (o.find(b => /^(bun|Adev)/.test(b.textContent) === bine) || o[0]).click();
};

test('intențiile noi se recunosc, iar întrebările despre lecție nu', () => {
  const { intentie } = porneste().Robotel;
  for (const [q, ce] of [['Întreabă-mă tu', 'intreaba'], ['testează-mă', 'intreaba'], ['ascultă-mă la verb', 'intreaba'], ['pune-mi 5 întrebări', 'intreaba'], ['Încă 5 întrebări', 'intreaba'], ['pune-mi întrebări despre procente', 'intreaba'],
    ['de ce e greșit?', 'greseala'], ['Unde am greșit?', 'greseala'], ['ce am greșit aici', 'greseala'], ['de ce nu e bine?', 'greseala'], ['de ce nu este corect răspunsul meu', 'greseala'], ['explică-mi greșeala', null], ['arată-mi unde am greșit', 'greseala'],
    ['am test vineri la fracții', 'plan'], ['Am un test', 'plan'], ['mâine dau test la verb', 'plan'], ['vineri avem lucrare din rapoarte', 'plan'], ['fă-mi un plan pentru test', 'plan'], ['Planul meu', 'plan'], ['Șterge planul', 'plan'], ['cum mă pregătesc pentru test?', 'plan'], ['când am test?', 'plan']]) if (ce) assert.equal(intentie(q), ce, q);
  for (const q of ['Cum fac testul?', 'ce este un test?', 'am luat nota 7 la test', 'vreau să dau un test', 'am terminat testul', 'unde e testul?', 'planul de idei', 'ce este planul?', 'plan înclinat', 'de ce verbul e la trecut?', 'ce este o întrebare?', 'propoziție interogativă', 'ce greșeli am făcut?', 'cate intrebari am raspuns'])
    assert.ok(!['plan', 'greseala', 'intreaba'].includes(intentie(q)), q);
});

test('„Unde am greșit?”: după un răspuns greșit arată locul, regula vine după', () => {
  const w = porneste();
  w.Exercitii.ruleaza(w.document.querySelector('main'), [{ type: 'fill', q: 'Cât face 3 · 4?', answers: ['12'], why: 'Trei câte patru.', sec: 'Rapoarte' }], {});
  assert.doesNotMatch(spune(w, 'Unde am greșit?'), /Ai scris/); // încă nu a răspuns
  const inp = w.document.querySelector('main input'); inp.value = '7'; w.document.querySelector('main .btn').click();
  const t = spune(w, 'de ce e greșit?');
  assert.match(t, /Ai scris „7”. Corect: „12”/); assert.match(t, /o adunare, iar aici trebuia o înmulțire/); assert.ok(t.indexOf('Ai scris') < t.indexOf('Trei câte patru'));
  w.Robotel.close(); w.Robotel.open(); assert.ok(buton(w, 'Unde am greșit?', w.document));
});

test('ce scrie elevul rămâne text, chiar dacă aplicația desenează HTML', () => {
  const rich = w => s => { const t = w.document.createElement('template'); t.innerHTML = s; return t.content; };
  const w = porneste(); const w2 = porneste({ cfg: { desen: s => rich(w2ref.w)(s) } }); var w2ref = { w: w2 };
  w2.Exercitii.ruleaza(w2.document.querySelector('main'), [{ type: 'fill', q: 'x?', answers: ['da'] }], {});
  w2.document.querySelector('main input').value = '<img src=x onerror=alert(1)>'; w2.document.querySelector('main .btn').click();
  assert.match(spune(w2, 'unde am greșit'), /<img src=x/); assert.equal(out(w2).querySelector('img'), null);
  assert.ok(w);
});

test('la test nu spune nimic, iar după el arată greșeala', () => {
  const w = porneste(), main = w.document.querySelector('main');
  w.Exercitii.ruleaza(main, SETURI[0].intrebari.slice(0, 2), { mod: 'test', shuffle: a => a });
  for (const q of ['unde am greșit?', 'întreabă-mă tu', 'am test vineri la rapoarte']) assert.match(spune(w, q), /test/i);
  assert.equal(w.localStorage.getItem('plan:matematica'), null);
  main.querySelectorAll('.opt')[1].click(); [...main.querySelectorAll('.btn')].pop().click(); main.querySelectorAll('.opt')[0].click(); [...main.querySelectorAll('.btn')].pop().click();
  assert.match(spune(w, 'unde am greșit?'), /Ai ales „rău0”. Răspunsul bun este „bun0”/);
});

test('fără nicio întrebare deschisă: ultima greșeală din statistici', () => {
  const w = porneste();
  w.Statistici.log('matematica', { s: 'Procente', ok: false, q: 'Cât e 10% din 50?', c: '5', a: '50' });
  const t = spune(w, 'de ce e greșit?'); assert.match(t, /Cât e 10% din 50/); assert.match(t, /10 de ori mai mare/);
});

test('„Întreabă-mă tu”: 5 întrebări în fereastră, întâi greșelile; rezultatele intră în statistici', () => {
  const w = porneste();
  w.Statistici.log('matematica', { s: 'Rapoarte', ok: false, q: 'Raport 3?', c: 'bun3', a: 'rău3', v: { o: ['bun3', 'rău3'] } });
  w.Statistici.log('matematica', { s: 'Rapoarte', ok: false, q: 'O întrebare care nu mai e în aplicație', c: 'da', a: 'nu', v: { o: ['da', 'nu'] } });
  spune(w, 'Întreabă-mă tu');
  let vechi = 0;
  for (let i = 0; i < 5; i++) {
    const t = out(w).textContent; assert.match(t, new RegExp('Întrebarea ' + (i + 1) + ' din 5'));
    if (/din greșelile tale/.test(t)) { vechi++; assert.ok(i < 2); }
    assert.equal(buton(w, i === 4 ? 'Vezi rezultatul' : 'Următoarea'), undefined); // abia după răspuns
    if (/nu mai e în aplicație/.test(t)) [...out(w).querySelectorAll('.opt')].find(b => b.textContent === 'da').click(); else raspunde(w, i !== 4);
    if (i === 4) assert.match(out(w).textContent, /Unde e greșeala/);
    buton(w, i === 4 ? 'Vezi rezultatul' : 'Următoarea').click();
  }
  assert.equal(vechi, 2); assert.match(out(w).textContent, /4 din 5 corecte/); assert.match(out(w).textContent, /De repetat/);
  const r = w.Statistici.rezumat('matematica'); assert.equal(r.n, 7); assert.equal(r.ok, 4);
  assert.equal(r.toateGresite, 3); assert.equal(r.scadente.length, 1); // cele două vechi, știute acum, revin mai târziu
  assert.ok(buton(w, 'Încă 5 întrebări'));
});

test('„Întreabă-mă despre procente” ia lecția cerută; o altă întrebare nu pierde șirul', () => {
  const w = porneste();
  assert.match(spune(w, 'pune-mi întrebări despre procente'), /Procente · Întrebarea 1 din 5[^]*Procent \d+\?/);
  buton(w, 'Indiciu').click(); assert.match(out(w).textContent, /răspunsul cu voce tare/); assert.match(out(w).textContent, /Întrebarea 1/);
  assert.match(spune(w, 'raport'), /câtul a două numere/); buton(w, 'Continuă întrebările').click();
  assert.match(out(w).textContent, /Întrebarea 1 din 5/);
  raspunde(w, true); spune(w, 'raport'); buton(w, 'Continuă întrebările').click(); assert.match(out(w).textContent, /Întrebarea 2 din 5/);
});

test('planul: se face din conversație, se bifează și apare la „Ce fac acum?”', () => {
  const w = porneste();
  assert.match(spune(w, 'Am un test'), /Când e testul/);
  assert.match(spune(w, 'poimâine'), /Din ce e testul/);
  const t = spune(w, 'procente'); assert.match(t, /Am făcut planul/); assert.match(t, /Poimâine ai test la „procente”/);
  const p = w.Antrenor.planul('matematica'); assert.deepEqual([...p.s], ['Procente']); assert.deepEqual([...p.p.map(x => x.f)], ['invata', 'proba', 'recap']);
  buton(w, '📖 Procente').click(); assert.deepEqual([...w.deschis], ['Procente']);
  assert.match(spune(w, 'Ce fac acum?'), /Urmează: „Procente”/);
  spune(w, 'Planul meu'); buton(w, 'Pune-mi 10 întrebări').click();
  for (let i = 0; i < 10; i++) { raspunde(w, true); buton(w, i === 9 ? 'Vezi rezultatul' : 'Următoarea').click(); }
  assert.match(out(w).textContent, /10 din 10/); assert.equal(w.Antrenor.planul('matematica').p[0].ok, 1);
  assert.match(spune(w, 'Planul meu'), /Pentru azi e gata. Mâine continuăm/); assert.doesNotMatch(spune(w, 'Ce fac acum?') , /Urmează/);
  assert.match(spune(w, 'Șterge planul'), /Am șters/); assert.equal(w.localStorage.getItem('plan:matematica'), null);
});

test('planul: capitol întreg, două lecții, materie necunoscută, altă aplicație', () => {
  const w = porneste(), s = () => [...w.Antrenor.planul('matematica').s];
  spune(w, 'am test mâine la unitatea 2'); assert.deepEqual(s(), ['Rapoarte', 'Procente']);
  assert.match(spune(w, 'am test mâine la unghiuri și procente'), /Am înlocuit planul vechi/); assert.deepEqual(s(), ['Unghiuri', 'Procente']);
  spune(w, 'am test mâine la capitolul 5'); assert.deepEqual(s(), ['Unghiuri']); spune(w, 'am test mâine la unghiul și procentul'); assert.deepEqual(s(), ['Unghiuri', 'Procente']);
  assert.match(spune(w, 'am test mâine la xyzw'), /Nu găsesc „xyzw” în lecții/); assert.deepEqual(s(), ['Unghiuri', 'Procente']);
  assert.match(spune(w, 'am test mâine la matematică'), /Din ce e testul/);
  assert.match(spune(w, 'am test mâine la engleză'), /Engleză/); assert.deepEqual(s(), ['Unghiuri', 'Procente']);
});

const PLAN = (t, p, extra) => Object.assign({ t, n: 'procente', s: ['Procente'], c: t, p }, extra);
const peste = n => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const asteapta = ms => new Promise(r => setTimeout(r, ms));

test('planul: amintirea la deschidere, o singură dată pe zi', async () => {
  const w = porneste({ stocare: { 'plan:matematica': PLAN(peste(1), [{ z: peste(0), f: 'proba', s: [0] }, { z: peste(1), f: 'recap', s: [0] }]) } });
  for (let i = 0; i < 4; i++) w.Statistici.log('matematica', { s: 'Procente', ok: false, q: 'g' + i, c: 'da', a: 'nu', v: { o: ['da', 'nu'] } });
  await asteapta(1700);
  const o = w.document.querySelector('.rb-oferta'); assert.match(o.textContent, /Mâine ai test la „procente”. Azi ai: 4 greșeli de repetat și un test de probă/);
  o.querySelector('.da').click(); assert.match(out(w).textContent, /Test de probă/);
  buton(w, '📝 Test de probă').click(); assert.match(out(w).textContent, /Întrebarea 1 din/);
  const w2 = porneste({ stocare: { 'plan:matematica': JSON.parse(w.localStorage.getItem('plan:matematica')) } });
  await asteapta(1700); assert.equal(w2.document.querySelector('.rb-oferta'), null);
});

test('testul de probă din plan: notă la final și ziua bifată', () => {
  const w = porneste({ stocare: { 'plan:matematica': PLAN(peste(1), [{ z: peste(0), f: 'proba', s: [0] }, { z: peste(1), f: 'recap', s: [0] }]) } });
  spune(w, 'planul meu'); buton(w, '📝 Test de probă').click();
  for (let i = 0; i < 11; i++) buton(w, 'Înainte').click();
  buton(w, 'Termină testul').click();
  assert.match(out(w).textContent, /nota 1\.00/); assert.equal(w.Antrenor.planul('matematica').p[0].ok, 1); assert.ok(buton(w, 'Planul meu'));
});

test('după test: întreabă cum a fost, apoi planul dispare; planul foarte vechi se șterge singur', async () => {
  const w = porneste({ stocare: { 'plan:matematica': PLAN(peste(-1), [{ z: peste(-1), f: 'recap', s: [0] }]) } });
  assert.match(spune(w, 'planul meu'), /Cum a fost/); buton(w, 'Bine').click(); assert.match(out(w).textContent, /Mă bucur/); assert.equal(w.localStorage.getItem('plan:matematica'), null);
  const v = porneste({ stocare: { 'plan:matematica': PLAN(peste(-30), [{ z: peste(-30), f: 'recap', s: [0] }]) } });
  await asteapta(1700); assert.equal(v.localStorage.getItem('plan:matematica'), null); assert.equal(v.document.querySelector('.rb-oferta'), null);
});

test('plan stricat în stocare: aplicația pornește la fel', async () => {
  for (const rau of ['x', { t: 'maine' }, { t: peste(1), n: 'a', s: ['b'], p: [{}] }, null]) { const w = porneste({ stocare: { 'plan:matematica': rau } }); assert.match(spune(w, 'Planul meu'), /Când e testul/); }
});

test('fără antrenor sau fără exerciții, robotelul merge ca înainte', () => {
  const w = porneste({ antrenor: false, cfg: { seturi: null } });
  assert.doesNotMatch(spune(w, 'am test vineri la rapoarte'), /Am făcut planul/); spune(w, 'întreabă-mă tu'); spune(w, 'unde am greșit');
  const f = porneste({ cfg: { seturi: null } }); assert.doesNotMatch(spune(f, 'am test vineri la rapoarte'), /Am făcut planul/);
  assert.equal(buton(f, 'Întreabă-mă tu', f.document), undefined);
});

test('∉ nu e „o diacritică lipsă”, iar punctul din răspuns nu se dublează', () => {
  assert.doesNotMatch(String(A.diferenta('12 ∉ A', '12 ∈ A')), /diacritic/);
  const t = A.compara({ q: { type: 'fill', q: 'x', answers: ['He went home.'] }, dat: 'He go home' }).map(r => [].concat(r).map(b => b.d || b).join('')).join(' ');
  assert.match(t, /Corect: „He went home\.”/); assert.doesNotMatch(t, /\.”\./);
});

test('câmpul de scris fără sfat nu afișează „undefined”', () => {
  const w = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' }).window;
  w.eval(fs.readFileSync(path.resolve(import.meta.dirname, '../exercitii.v1.js'), 'utf8'));
  for (const mod of ['exersare', 'test']) {
    const box = w.document.createElement('div'), q = { type: 'fill', q: 'go → ?', answers: ['went'] };
    if (mod === 'test') w.Exercitii.ruleaza(box, [q], { mod }); else box.append(...[].concat(w.Exercitii.intrebare(q, {}, () => {})));
    assert.ok(box.querySelector('input.txt')); assert.doesNotMatch(box.textContent, /undefined/);
  }
  w.close();
});

test('rezumatul: regulile lecției, apoi întrebări din ea; fără reguli, explicațiile din glosar', () => {
  const w = porneste({ cfg: { seturi: () => SETURI.map(s => ({ nume: s.nume, cap: s.cap, intrebari: () => s.intrebari, reguli: s.nume === 'Procente' ? () => [{ titlu: 'Procentul', text: 'p% = p/100' }] : undefined })) } });
  assert.match(spune(w, 'fă-mi un rezumat la procente'), /Pe scurt · Procente[^]*p% = p\/100/); assert.ok(buton(w, 'Pune-mi întrebări despre procente'));
  assert.match(spune(w, 'raport pe scurt'), /câtul a două numere/);
});

test('întrebări deschise (card): elevul vede răspunsul, spune dacă l-a știut, iar proba din plan nu dă notă', () => {
  const carduri = [{ nume: 'Java', intrebari: () => Array.from({ length: 3 }, (x, i) => ({ type: 'card', q: 'Ce este ' + i + '?', a: 'Răspunsul ' + i, sec: 'Java' })) }];
  const w = porneste({ cfg: { seturi: () => carduri, testul: 'interviu' } });
  spune(w, 'Întreabă-mă tu'); assert.doesNotMatch(out(w).textContent, /Răspunsul \d/);
  buton(w, 'Indiciu').click(); assert.match(out(w).textContent, /compară cu răspunsul/); assert.doesNotMatch(out(w).textContent, /Răspunsul \d/);
  buton(w, 'Arată răspunsul').click(); assert.match(out(w).textContent, /Răspunsul \d/); buton(w, 'Încă nu').click(); assert.match(out(w).textContent, /îl mai repetăm/);
  assert.equal(w.Statistici.rezumat('matematica').toateGresite, 1);
  const cand = spune(w, 'cum mă pregătesc pentru interviu?'); assert.match(cand, /Când e interviul\?/); assert.doesNotMatch(cand, /la cum/);
  assert.match(spune(w, 'am interviu mâine la Java'), /Mâine ai interviu la „Java”[^]*3 întrebări/); // setul are doar trei
});

test('greșeala păstrată cu textul tăiat își găsește întrebarea', () => {
  const lung = 'Explică pe larg '.repeat(20).trim(), w = porneste({ cfg: { seturi: () => [{ nume: 'Java', intrebari: () => [{ type: 'card', q: lung + '?', a: 'Un răspuns foarte lung '.repeat(20).trim(), sec: 'Java' }, { type: 'card', q: 'Alta?', a: 'x', sec: 'Java' }] }] } });
  spune(w, 'Întreabă-mă tu'); if (!out(w).textContent.includes('Explică')) { buton(w, 'Arată').click(); buton(w, 'L-am știut').click(); buton(w, 'Următoarea').click(); }
  buton(w, 'Arată').click(); buton(w, 'Încă nu').click(); w.Robotel.close();
  assert.match(spune(w, 'Întreabă-mă tu'), /Întrebarea 1 din 2 · din greșelile tale[^]*Explică pe larg/);
});

test('planul așteaptă materia: o întrebare nouă nu e luată drept materie', () => {
  const w = porneste(); spune(w, 'am test peste 3 zile'); assert.match(spune(w, 'ce este un raport'), /câtul a două numere/); assert.equal(w.localStorage.getItem('plan:matematica'), null);
  spune(w, 'am test peste 3 zile'); assert.match(spune(w, 'procente'), /Am făcut planul/);
});

// ---------- Evaluarea Națională ----------
const EV_AZI = new Date(2026, 11, 24, 12);
const cuEv = (zile, o = {}) => { const w = porneste(Object.assign({}, o, { cfg: Object.assign({ evaluare: 'matematica' }, o.cfg) })); w.Antrenor.EVALUARI.matematica.zi = peste(zile); return w; };

test('evaluarea: un pas pe săptămână, a patra simulare scurtă, la sfârșit simulări întregi, apoi proba', () => {
  const l = A.imparteEvaluarea(EV_AZI, new Date(2027, 4, 19), 60);
  assert.equal(l[0].z, '2026-12-24'); assert.equal(l.at(-1).z, '2027-05-19'); assert.equal(l.at(-1).f, 'recap');
  const sim = l.filter(x => x.f === 'sim'); assert.deepEqual(sim.slice(-3).map(x => x.m), [60, 60, 60]); assert.ok(sim.slice(0, -3).every(x => x.m === 20));
  assert.equal(l[3].f, 'sim'); assert.equal(l[0].f, 'sapt'); assert.equal(new Set(l.map(x => x.z)).size, l.length);
  assert.ok(l.slice(0, -1).every(x => x.z <= '2027-05-16')); // nimic greu în ultimele zile
  assert.deepEqual(A.imparteEvaluarea(EV_AZI, new Date(2026, 11, 25), 60).map(x => x.f), ['recap']); assert.deepEqual(A.imparteEvaluarea(EV_AZI, new Date(2026, 11, 20), 60), []);
});
test('evaluarea: săptămânile sărite nu se adună', () => {
  const p = { t: '2027-05-19', p: A.imparteEvaluarea(EV_AZI, new Date(2027, 4, 19), 60) }, la = (l, z) => A.pasulEvaluarii(p, new Date(2027, l, z, 9));
  assert.equal(la(1, 1).z, '2027-01-28'); p.p.find(x => x.z === '2027-01-28').ok = 1; assert.equal(la(1, 1), null); assert.equal(la(1, 5).z, '2027-02-04'); assert.equal(la(4, 20), null);
});
test('evaluarea: intenția', () => {
  const { intentie } = porneste().Robotel;
  for (const q of ['Evaluarea Națională', 'când e evaluarea națională?', 'fă-mi un plan pentru evaluarea națională', 'am evaluarea națională pe 19 mai', 'fă-mi o simulare', 'vreau să fac o simulare', 'simulare']) assert.equal(intentie(q), 'evaluare', q);
  for (const q of ['ce este o simulare?', 'simularea unui fenomen', 'am evaluare la fracții mâine']) assert.notEqual(intentie(q), 'evaluare', q);
});
test('evaluarea: data, planul, renunțarea; alături de planul obișnuit', () => {
  const w = cuEv(100);
  const t = spune(w, 'Evaluarea Națională'); assert.match(t, /Mai sunt 14 săptămâni/); assert.match(t, /60 de minute/); assert.match(t, /proiectul ministerului și se poate schimba/); assert.match(t, /nu subiecte oficiale/);
  assert.match(spune(w, 'Fă-mi un plan pentru Evaluarea Națională'), /Am făcut planul.*Săptămâna aceasta: greșelile și întrebări din ce ai lucrat/);
  assert.match(spune(w, 'Planul meu'), /Evaluarea Națională/);
  assert.match(spune(w, 'am test peste 3 zile la procente'), /Am făcut planul/); assert.match(spune(w, 'Planul meu'), /Procente/); assert.ok(buton(w, 'Evaluarea Națională'));
  assert.equal(w.Antrenor.planuri().length, 1); const doua = w.Antrenor.planuri(null, true); assert.equal(doua.length, 2); assert.deepEqual([doua[1].app, doua[1].n], ['matematica', 'Evaluarea Națională']);
  assert.match(spune(w, 'Șterge planul'), /Am șters planul/); assert.ok(w.localStorage.getItem('plan:matematica-ev'));
  spune(w, 'Șterge planul pentru Evaluarea Națională'); assert.equal(w.localStorage.getItem('plan:matematica-ev'), null);
});
test('evaluarea: data schimbată mută planul, data trecută îl închide', () => {
  const w = cuEv(100); spune(w, 'Fă-mi un plan pentru Evaluarea Națională');
  w.Antrenor.EVALUARI.matematica.zi = peste(60); spune(w, 'Evaluarea Națională'); assert.equal(JSON.parse(w.localStorage.getItem('plan:matematica-ev')).t, peste(60));
  w.Antrenor.EVALUARI.matematica.zi = peste(-1); assert.match(spune(w, 'Evaluarea Națională'), /Nu știu încă data următoare/); assert.equal(w.localStorage.getItem('plan:matematica-ev'), null);
});
test('evaluarea: fără cfg.evaluare, „simulare” rămâne a aplicației, iar evaluarea e un test obișnuit', () => {
  const w = porneste(); assert.doesNotMatch(spune(w, 'fă-mi o simulare'), /Simulare cu ceas/); const t = spune(w, 'evaluarea națională'); assert.match(t, /Când e testul/); assert.doesNotMatch(t, /la națională/); assert.match(spune(w, 'am evaluarea națională peste 3 zile'), /Din ce e testul/);
});
test('simularea: ceas, corectare, notă păstrată, lecțiile de repetat, pasul bifat', () => {
  const w = cuEv(10); spune(w, 'Fă-mi un plan pentru Evaluarea Națională'); assert.match(out(w).textContent, /simulare de 60 de minute/);
  buton(w, '20 de minute').click();
  const f = w.document.querySelector('.rb-sim'), b = t => [...f.querySelectorAll('button')].find(x => x.textContent.includes(t));
  assert.ok(f); assert.ok(w.document.querySelector('.helper-pop').hidden); assert.match(f.textContent, /Mai ai 20 min/); assert.match(f.textContent, /Întrebarea 1 din 10/);
  assert.match(spune(w, 'Dă-mi un indiciu'), /test/); w.Robotel.close();
  while (b('Înainte')) b('Înainte').click(); b('Termină').click();
  assert.match(f.textContent, /nota 1\.00/); assert.match(f.textContent, /De repetat întâi/);
  const s = JSON.parse(w.localStorage.getItem('sim:matematica')); assert.equal(s.l.length, 1); assert.deepEqual([s.l[0].m, s.l[0].n, s.l[0].z], [20, 10, peste(0)]);
  assert.ok(!JSON.parse(w.localStorage.getItem('plan:matematica-ev')).p[0].ok); // cea scurtă nu ține loc de cea întreagă
  b('Închide').click(); assert.equal(w.document.querySelector('.rb-sim'), null);
  assert.match(spune(w, 'Evaluarea Națională'), /Notele tale: 1,00/);
  buton(w, 'Simulare de 60').click(); const f2 = w.document.querySelector('.rb-sim'), b2 = t => [...f2.querySelectorAll('button')].find(x => x.textContent.includes(t));
  while (b2('Înainte')) b2('Înainte').click(); b2('Termină').click(); assert.match(f2.textContent, /La fel ca acum/); assert.equal(JSON.parse(w.localStorage.getItem('plan:matematica-ev')).p[0].ok, 1);
});
test('simularea: închisă la mijloc se continuă, iar după ce trece timpul se corectează cu ce s-a răspuns', () => {
  const w = cuEv(100); spune(w, 'Evaluarea Națională'); buton(w, '20 de minute').click();
  const o = w.document.querySelector('.rb-sim .opt'), i = w.document.querySelector('.rb-sim input.txt'); if (o) o.click(); else { i.value = '100'; i.dispatchEvent(new w.Event('input', { bubbles: true })); }
  w.document.querySelector('.rb-sim-cap button').click(); assert.equal(w.document.querySelector('.rb-sim'), null);
  assert.match(spune(w, 'Evaluarea Națională'), /Ai o simulare începută\./); buton(w, 'Continuă simularea').click(); assert.match(w.document.querySelector('.rb-sim').textContent, /Mai ai 20 min/);
  w.document.querySelector('.rb-sim-cap button').click();
  const x = JSON.parse(w.sessionStorage.getItem('sim-acum:matematica')); x.pana = Date.now() - 1000; w.sessionStorage.setItem('sim-acum:matematica', JSON.stringify(x));
  assert.match(spune(w, 'Evaluarea Națională'), /timpul ei s-a terminat/); buton(w, 'Vezi corectarea').click();
  assert.match(w.document.querySelector('.rb-sim').textContent, /Timpul s-a terminat/); assert.equal(w.sessionStorage.getItem('sim-acum:matematica'), null); assert.equal(JSON.parse(w.localStorage.getItem('sim:matematica')).l[0].m, 20);
});
