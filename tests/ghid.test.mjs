// Robotul ca ghid: întrebările de fiecare zi, „Ce fac acum?”, indiciile, ajutorul după două greșeli, trimiterea la altă
// aplicație și lista întrebărilor fără răspuns (robotel.v2.js, împreună cu exercitii.v1.js și statistici.v1.js)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const cod = f => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8');
const [ROBOT, EXERCITII, STATISTICI] = ['robotel.v2.js', 'exercitii.v1.js', 'statistici.v1.js'].map(cod);
const ferestre = [];
after(() => ferestre.forEach(w => w.close()));
function porneste(cfg = {}, { statistici = true, url = 'https://exemplu.test/romana/' } = {}) {
  const w = new JSDOM('<!doctype html><body><main></main></body>', { url, runScripts: 'outside-only', pretendToBeVisual: true }).window;
  ferestre.push(w); w.HTMLElement.prototype.scrollIntoView = () => {};
  w.eval(ROBOT); w.eval(EXERCITII);
  if (statistici) { w.eval(STATISTICI); w.Statistici.start({ app: 'romana', eticheta: 'Română', sectiune: q => q.sec }); }
  w.Robotel.init(Object.assign({ treiD: false }, cfg));
  return w;
}
const spune = (w, q) => { w.Robotel.ask(q); return w.document.querySelector('[data-rb="raspuns"]').textContent; };
const buton = (w, t, unde = w.document) => [...unde.querySelectorAll('button')].find(b => b.textContent.includes(t));
const Q = [
  { type: 'mcq', q: 'Cum se numesc cuvintele cu sens opus?', options: ['antonime', 'sinonime', 'omonime'], answer: 0, why: 'Antonimele au sens opus.', sec: 'Sensuri' },
  { type: 'mcq', q: 'Alege perechea de sinonime.', options: ['vesel – trist', 'drum – cale', 'sare – sare'], answer: 1, why: 'Drum și cale au același sens.', sec: 'Sensuri' },
  { type: 'tf', q: 'Omonimele se scriu la fel.', answer: true, why: 'Au aceeași formă.', sec: 'Sensuri' },
];
const REGULA = { indiciu: () => ({ titlu: 'Antonimele', text: 'Cuvintele cu sens opus se numesc antonime. Exemplu: alb și negru.' }) };
const ruleaza = (w, mod, items = Q) => w.Exercitii.ruleaza(w.document.querySelector('main'), items, { mod, shuffle: a => a.slice() });
const alege = (w, i) => w.document.querySelectorAll('main .opt')[i].click();

test('întrebările de fiecare zi se recunosc, iar întrebările despre lecție nu', () => {
  const { intentie } = porneste().Robotel;
  for (const [q, ce] of [['Bună!', 'salut'], ['salut robotelule', 'salut'], ['Mulțumesc mult', 'multumesc'], ['cine ești?', 'cine'], ['ești om?', 'cine'], ['Ce poți să faci?', 'poti'], ['ce poți face?', 'poti'], ['ce știi să faci', 'poti'], ['cu ce mă poți ajuta', 'poti'],
    ['ajutor', 'ajutor'], ['Dă-mi un indiciu', 'indiciu'], ['Mai vreau un indiciu', 'indiciu'], ['care e răspunsul corect?', 'raspuns'], ['nu înțeleg', 'neinteles'], ['explică-mi mai simplu', 'neinteles'],
    ['Ce fac acum?', 'acum'], ['ce să învăț azi?', 'acum'], ['ce să fac', 'acum'], ['cum mut progresul pe alt telefon?', 'mut'], ['cum șterg progresul?', 'sterg'], ['Întrebări fără răspuns', 'fara'],
    ['sunt trist, am luat notă mică', 'trist'], ['mă simt foarte singură', 'trist'], ['am luat 4', 'trist'], ['vreau să mor', 'pericol'], ['mă bat colegii la școală', 'pericol']]) assert.equal(intentie(q), ce, q);
  for (const q of ['Ce este verbul?', 'O bună comunicare', 'indicii de timp', 'ce mod are verbul din sunt trist?', 'analizează „sunt trist”', 'ce fac verbele auxiliare?', 'ce poți face cu verbul?', 'ce învăț în lecția aceasta?', 'cum primesc puncte?',
    'ce este un robot?', 'vreau să mor de râs', 'nu înțeleg fracțiile', 'cum mulțumesc în germană', 'progresie', '', '???']) assert.equal(intentie(q), null, q);
});

test('mesajul trist primește un răspuns blând, cu un adult de încredere; nu ajunge la aplicație și nu se notează', () => {
  const spuse = [], w = porneste({ faq: [[/nota/, 'test', 'Fila Test']], laRaspuns: ok => spuse.push(ok) });
  const t = spune(w, 'sunt trist, am luat notă mică');
  assert.match(t, /părinte/); assert.doesNotMatch(t, /Fila Test/);
  assert.match(spune(w, 'mă bat colegii'), /adult în care ai încredere/);
  assert.deepEqual(spuse, []); assert.equal(w.Robotel.faraRaspuns().length, 0);
});

test('răspunsurile de bază merg înaintea căutării aplicației; cu aplicatiaIntai, întâi aplicația dacă știe', () => {
  const raspunde = q => ({ noduri: ['APLICAȚIA ' + q], gasit: q === 'bună ziua' });
  assert.doesNotMatch(spune(porneste({ raspunde }), 'bună ziua'), /APLICAȚIA/);
  const w = porneste({ raspunde, aplicatiaIntai: true });
  assert.match(spune(w, 'bună ziua'), /APLICAȚIA/); assert.match(spune(w, 'mulțumesc'), /Cu drag/);
});

test('„Ce fac acum?”: întâi testul neterminat, apoi greșelile de repetat, apoi secțiunea slabă', () => {
  let mers = '';
  const w = porneste({ exerseaza: s => s === 'Verbul' ? () => { mers = s; } : null, pasi: () => [{ rang: 4, text: 'Următoarea lecție', buton: 'Deschide', mergi() {} }] });
  assert.match(spune(w, 'Ce fac acum?'), /Următoarea lecție/);
  for (let i = 0; i < 6; i++) w.Statistici.log('romana', { s: 'Verbul', ok: i < 3, q: 'Întrebarea ' + i, c: 'x', a: 'y' });
  for (let i = 0; i < 5; i++) w.Statistici.log('romana', { s: 'Fără exerciții', ok: true, q: 'Alta ' + i, c: 'x' });
  assert.deepEqual(w.Robotel.pasii().map(p => p.rang).join(), '2,3,4');
  assert.match(spune(w, 'Ce fac acum?'), /3 greșeli de repetat.*Sau:.*„Verbul”: 50%/);
  buton(w, 'Exersează').click(); assert.equal(mers, 'Verbul');
  w.Robotel.ask('Ce fac acum?'); buton(w, 'Repetă greșelile').click();
  assert.match(w.document.querySelector('.st-corp').textContent, /Reluare · 1 din 3/);
});

test('indiciul: întâi regula, fără răspunsul din ea, apoi o variantă greșită; explicația numai după răspuns', () => {
  const w = porneste(REGULA);
  assert.match(spune(w, 'Dă-mi un indiciu'), /Nu văd nicio întrebare deschisă/);
  ruleaza(w, 'exersare');
  w.Robotel.open(); assert.ok(buton(w, 'Dă-mi un indiciu'));
  const unu = spune(w, 'Dă-mi un indiciu');
  assert.match(unu, /Cuvintele cu sens opus se numesc …/); assert.doesNotMatch(unu, /antonime/i); assert.doesNotMatch(unu, /Explicația/);
  const restul = [spune(w, 'Mai vreau un indiciu'), spune(w, 'Mai vreau un indiciu')].join(' ');
  assert.match(restul, /Sigur nu este: (sinonime|omonime)/); assert.doesNotMatch(restul, /antonime/i);
  assert.match(spune(w, 'care e răspunsul?'), /Răspunsul îl găsești tu/);
  alege(w, 1);
  assert.match(spune(w, 'nu înțeleg'), /Explicația.*Antonimele au sens opus/);
});

test('la testul cu notă nu se dau indicii; după corectare robotul e din nou liber', () => {
  const w = porneste(REGULA); w.confirm = () => true;
  ruleaza(w, 'test');
  w.Robotel.open(); assert.equal(buton(w, 'Dă-mi un indiciu'), undefined);
  for (const q of ['Dă-mi un indiciu', 'care e răspunsul?', 'nu înțeleg']) { const t = spune(w, q); assert.match(t, /Acum dai un test/, q); assert.doesNotMatch(t, /sens opus|Sigur nu este/, q); }
  assert.match(spune(w, 'Ce fac acum?'), /mijlocul unui test/);
  buton(w, 'Înainte')?.click(); buton(w, 'Înainte')?.click();
  [...w.document.querySelectorAll('main .btn')].pop().click();
  assert.match(w.document.querySelector('main').textContent, /Rezultat/);
  assert.doesNotMatch(spune(w, 'Dă-mi un indiciu'), /Acum dai un test/);
  assert.equal(w.document.querySelector('.rb-oferta'), null, 'corectarea testului nu declanșează oferta');
});

test('la completare, indiciul nu conține niciunul dintre răspunsurile acceptate', () => {
  const w = porneste({ indiciu: () => ({ text: 'Modul este gerunziu, numit și gerunziul; se termină în -ind.' }) });
  ruleaza(w, 'exersare', [{ type: 'fill', q: 'Ce mod este „mergând”?', answers: ['gerunziu', 'modul gerunziu'] }]);
  const t = spune(w, 'Dă-mi un indiciu'); assert.match(t, /numit și …/); assert.doesNotMatch(t, /gerunzi/i);
});

test('exercițiul dintr-o filă ascunsă nu e întrebarea curentă', () => {
  const w = porneste(REGULA); ruleaza(w, 'exersare');
  w.document.querySelector('main').style.display = 'none';
  assert.match(spune(w, 'Dă-mi un indiciu'), /Nu văd nicio întrebare deschisă/);
});

test('ascunde: acoperă răspunsul oriunde apare; dacă nu poate, nu arată regula', () => {
  const { ascunde } = porneste().Robotel;
  assert.equal(ascunde('Se numesc **termenii raportului**.', ['Termenii  raportului.']), 'Se numesc **…**.');
  assert.equal(ascunde('Subiectul și subiectivitatea', ['subiectul']), '… și subiectivitatea');
  assert.equal(ascunde('Antonimele, adică un antonim, au sens opus.', ['antonime']), '…, adică un …, au sens opus.');
  assert.equal(ascunde('Pe o rază mare', ['raza mare']), null); assert.equal(ascunde('formele [[scr{{ii}}]] și copiez', ['scrii']), null);
  assert.equal(ascunde('Raportul 7//11', ['7']), 'Raportul 7//11');
});

test('după două greșeli la rând robotul se oferă să ajute; „Nu acum” îl face să tacă; un răspuns bun ia numărătoarea de la capăt', () => {
  const w = porneste(REGULA), oferta = () => w.document.querySelector('.rb-oferta');
  const gresit = ok => w.document.dispatchEvent(new w.CustomEvent('exercitii:raspuns', { detail: { q: Q[0], ok: !!ok, mod: 'exersare' } }));
  gresit(); gresit(true); gresit(); assert.equal(oferta(), null);
  gresit(); assert.ok(oferta());
  buton(w, 'Da, arată-mi').click();
  assert.equal(oferta(), null); assert.equal(w.document.querySelector('.helper-pop').hidden, false);
  assert.match(w.document.querySelector('[data-rb="raspuns"]').textContent, /Antonimele au sens opus/);
  w.Robotel.close(); gresit(); gresit(); buton(w, 'Nu acum').click();
  for (let i = 0; i < 9; i++) gresit();
  assert.equal(oferta(), null); gresit(); assert.ok(oferta());
});

test('ce nu știe o aplicație, dar ține de alta, trimite acolo; propria materie, nu', () => {
  const w = porneste({ raspunde: () => ({ noduri: ['nimic'], gasit: false }) }), { altaMaterie } = w.Robotel;
  w.Robotel.ask('cum adun fracțiile?');
  const a = w.document.querySelector('[data-rb="raspuns"] a'); assert.equal(a.href, 'https://talantul-in-negot.github.io/matematica/'); assert.equal(a.rel, 'noopener');
  assert.equal(altaMaterie('ce e un substantiv', 'romana'), null); assert.equal(altaMaterie('ce e un substantiv', 'engleza').app, 'romana');
  assert.equal(altaMaterie('fracții și viteza', 'romana'), null, 'două materii la fel de probabile: nu ghicim');
  assert.match(spune(w, 'unde e aplicația de engleză?'), /„Engleză”/);
  assert.match(spune(porneste({ raspunde: () => ({ noduri: ['ȘTIU'], gasit: true }) }), 'procente'), /^procente?ȘTIU$/);
});

test('întrebările fără răspuns se țin doar aici: se numără, se arată, se șterg și nu intră în fișierul de progres', () => {
  const w = porneste({ raspunde: q => ({ noduri: ['x'], gasit: q === 'știu' }) });
  for (const q of ['ce e un blorg?', 'Ce e un blorg', 'știu', 'scrie-mi la ana@exemplu.ro', 'sună la 0722 123 456', 'bună']) w.Robotel.ask(q);
  assert.deepEqual(w.Robotel.faraRaspuns().map(x => [x.a, x.q, x.n]).join(), 'romana,ce e un blorg?,2');
  assert.match(spune(w, 'Întrebări fără răspuns'), /blorg.*de 2 ori/);
  assert.equal(JSON.stringify(w.Statistici.exportaProgres()).includes('blorg'), false);
  buton(w, 'Șterge lista').click(); assert.equal(w.Robotel.faraRaspuns().length, 0);
  w.localStorage.setItem('robotel:fara-raspuns', '{stricat'); assert.match(spune(w, 'Întrebări fără răspuns'), /nicio întrebare/);
});

test('fără statistici și fără exerciții, robotul merge și nu promite ce nu poate', () => {
  const w = porneste({ raspunde: () => ({ noduri: ['x'], gasit: false }) }, { statistici: false }); delete w.Exercitii;
  assert.doesNotMatch(spune(w, 'Ce poți să faci?'), /indiciu când|bine să repeți/); assert.match(spune(w, 'cine ești?'), /program, nu o persoană/);
  w.Robotel.open(); assert.equal(buton(w, 'Ce fac acum?'), undefined);
});

// ---------- continuarea discuției ----------
const SETURI = { deschis: [] };
const cuSeturi = {
  glosar: [['antonim', 'teorie', null, 'Cuvânt cu sens opus altui cuvânt. Se folosește ca să arăți un contrast puternic între două idei diferite.'], ['sinonim', 'teorie', null, 'Cuvânt cu același sens.'], ['rimă', 'teorie', null, 'Potrivirea sunetelor de la sfârșitul versurilor.']],
  deschide: () => {}, sugestii: ['Ce este un antonim?'],
  exersari: () => [
    { nume: 'Antonime', mergi: () => SETURI.deschis.push('antonime'), intrebari: () => [
      { type: 'mcq', q: 'Ce este „drum – cale”?', options: ['sinonime', 'antonime'], answer: 0, why: 'Au același sens.' },
      { type: 'mcq', q: 'Care este antonimul lui „alb”?', options: ['negru', 'gri'], answer: 0, why: 'Negru e opusul lui alb.' }] },
    { nume: 'Sensuri', mergi: () => SETURI.deschis.push('sensuri'), intrebari: () => [{ type: 'fill', q: 'Scrie un sinonim pentru „cale”.', answers: ['drum'], why: '' }] }],
};

test('continuarea discuției: exemplu, mai simplu și exercițiu despre ultima noțiune', () => {
  const w = porneste(cuSeturi); SETURI.deschis.length = 0;
  assert.match(spune(w, 'Dă-mi un exemplu'), /Despre ce\?/);
  assert.match(spune(w, 'Ce este un antonim?'), /sens opus.*Explică mai simplu.*Dă-mi un exemplu.*Dă-mi un exercițiu/);
  assert.match(spune(w, 'explică mai simplu'), /Pe scurt · AntonimCuvânt cu sens opus altui cuvânt\.(?!.*contrast)/);
  assert.match(spune(w, 'Ce este un antonim?'), /antonim/i);
  const t = spune(w, 'dă-mi un exemplu, te rog'); // despre noțiune, nu o întrebare în care ea e varianta greșită
  assert.match(t, /Exemplu rezolvat · Antonim.*„alb”.*Răspuns: negru/); assert.doesNotMatch(t, /drum/);
  assert.match(spune(w, 'încă un exemplu'), /Nu mai am alte exemple pentru „Antonim”/);
  spune(w, 'dă-mi un exercițiu'); buton(w, '✏️').click(); assert.equal(SETURI.deschis.join(), 'antonime');
  // cu noțiunea spusă în cerere
  spune(w, 'vreau un exercițiu despre sinonime'); buton(w, '✏️').click(); assert.equal(SETURI.deschis.join(), 'antonime,sensuri');
  // o noțiune fără exerciții: nu trimite la altceva și nu oferă ce nu are
  assert.doesNotMatch(spune(w, 'Ce este rima?'), /Dă-mi un/);
  assert.match(spune(w, 'dă-mi un exercițiu'), /Nu am exerciții chiar despre „Rimă”/);
  // o întrebare fără răspuns închide subiectul
  spune(w, 'blorg'); assert.match(spune(w, 'dă-mi un exemplu'), /Despre ce\?/);
});

test('continuarea discuției: „nu înțeleg” merge la ce a fost ultima dată; la test nu dă exemple rezolvate și nu te scoate din test', () => {
  const w = porneste(Object.assign({}, cuSeturi, REGULA));
  spune(w, 'Ce este un antonim?'); ruleaza(w, 'exersare');
  assert.match(spune(w, 'nu înțeleg'), /Regula/);            // întrebarea deschisă e mai nouă
  spune(w, 'Ce este un antonim?'); assert.match(spune(w, 'nu înțeleg'), /Pe scurt · Antonim/);
  const t = porneste(cuSeturi); ruleaza(t, 'test'); spune(t, 'Ce este un antonim?');
  assert.doesNotMatch(spune(t, 'dă-mi un exemplu'), /Răspuns:/);
  assert.match(spune(t, 'dă-mi un exercițiu'), /mijlocul unui test/);
});

test('fără exerciții și teme, cererile de exemple rămân ale aplicației', () => {
  const w = porneste({ raspunde: (q, R) => ({ noduri: [R.h('p', {}, 'aplicația: ' + q)], gasit: true }) });
  assert.match(spune(w, 'dă-mi un exemplu'), /aplicația: dă-mi un exemplu/);
});

test('peScurt nu taie la prescurtări și nu scurtează ce e deja scurt; alegeSet înțelege „c.m.m.d.c.” și „%”', () => {
  const { peScurt, alegeSet } = porneste().Robotel;
  assert.equal(peScurt('Verbul la pers. I arată cine vorbește. Celelalte persoane arată cu cine sau despre cine se vorbește.'), 'Verbul la pers. I arată cine vorbește.');
  assert.equal(peScurt('O singură propoziție, destul de lungă, dar una.'), null);
  const set = (nume, q) => ({ nume, intrebari: () => [{ type: 'fill', q, answers: ['1'] }] });
  const s = [set('Divizibilitate', 'Calculează c.m.m.d.c. al numerelor 4 și 6.'), set('Rapoarte', 'Cât este 20% din 50?')];
  assert.equal(alegeSet('C.m.m.d.c.', s).set.nume, 'Divizibilitate'); assert.equal(alegeSet('procente', s).set.nume, 'Rapoarte'); assert.equal(alegeSet('cerc', s), null);
});
