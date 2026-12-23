// Rulare: node --test tests/recompense.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const R = require('../recompense.v1.js');

const raspuns = (ok, mod = 'exersare') => ({ tip: 'raspuns', ok, mod });
const ZI = '2026-12-12';

test('XP: 10 pe răspuns corect, bonus pentru corecte la rând (cel mult +10), 15 la test', () => {
  const st = R.nou();
  const x = [true, true, true, true, true, true, true].map(ok => R.aplica(st, raspuns(ok), { azi: ZI }).xp);
  assert.deepStrictEqual(x, [10, 12, 14, 16, 18, 20, 20]);
  assert.equal(R.aplica(st, raspuns(false), { azi: ZI }).xp, 0);
  assert.equal(st.run, 0);
  assert.equal(R.aplica(st, raspuns(true, 'test'), { azi: ZI }).xp, 15);
  assert.equal(st.maxRun, 7);
});

test('bonus la final: set fără greșeală (+20) și nota 10 (+30)', () => {
  const st = R.nou();
  assert.equal(R.aplica(st, { tip: 'final', mod: 'exersare', pct: 100, total: 8 }, { azi: ZI }).xp, 20);
  assert.equal(R.aplica(st, { tip: 'final', mod: 'exersare', pct: 100, total: 3 }, { azi: ZI }).xp, 0, 'prea puține exerciții');
  assert.equal(R.aplica(st, { tip: 'final', mod: 'test', nota: 9.7, pct: 97, total: 20 }, { azi: ZI }).xp, 30);
  assert.equal(R.aplica(st, { tip: 'final', mod: 'test', nota: 8, pct: 78, total: 20 }, { azi: ZI }).xp, 0);
});

test('niveluri: praguri și procentul până la următorul', () => {
  assert.deepStrictEqual(R.nivel(0), { i: 0, nume: 'Începător', de: 0, pana: 100, pct: 0 });
  assert.equal(R.nivel(150).i, 1);
  assert.equal(R.nivel(150).pct, 25);
  const ultim = R.nivel(99999);
  assert.equal(ultim.nume, 'Legendă'); assert.equal(ultim.pana, null); assert.equal(ultim.pct, 100);
});

test('nivel nou anunțat o singură dată, când e depășit pragul', () => {
  const st = R.nou(); st.xp = 95;
  assert.equal(R.aplica(st, raspuns(true), { azi: ZI }).nivelNou, 1);
  assert.equal(R.aplica(st, raspuns(true), { azi: ZI }).nivelNou, null);
});

test('zile la rând: ieri continuă seria, o pauză o reia de la 1, aceeași zi nu o schimbă', () => {
  const st = R.nou();
  R.aplica(st, raspuns(true), { azi: '2026-12-30' });
  R.aplica(st, raspuns(true), { azi: '2026-12-30' });
  R.aplica(st, raspuns(true), { azi: '2026-12-31' });
  R.aplica(st, raspuns(true), { azi: '2027-01-01' }); // peste an nou
  assert.equal(st.zile.serie, 3);
  R.aplica(st, raspuns(false), { azi: '2027-01-05' });
  assert.equal(st.zile.serie, 1);
  assert.equal(st.zile.max, 3);
  assert.equal(R.ieri('2027-03-01'), '2027-02-28');
});

test('insigne comune: câștigate o singură dată', () => {
  const st = R.nou();
  assert.deepStrictEqual(R.aplica(st, raspuns(true), { azi: ZI }).insigne, ['primul']);
  for (let i = 0; i < 3; i++) R.aplica(st, raspuns(true), { azi: ZI });
  assert.deepStrictEqual(R.aplica(st, raspuns(true), { azi: ZI }).insigne, ['serie5']);
  assert.deepStrictEqual(R.aplica(st, raspuns(true), { azi: ZI }).insigne, []);
  assert.deepStrictEqual(R.aplica(st, { tip: 'final', mod: 'test', nota: 10, pct: 100, total: 20 }, { azi: ZI }).insigne, ['nota10']);
  assert.equal(st.insigne.primul, ZI);
});

test('insignele materiei: numărate până la prag', () => {
  const st = R.nou();
  const insigne = [{ id: 'antrenat', ic: '🧮', nume: 'Antrenat', desc: '3 exerciții generate corecte', numara: ev => ev.tip === 'raspuns' && ev.ok && ev.q && ev.q.gen, prag: 3 }];
  const gen = { tip: 'raspuns', ok: true, mod: 'exersare', q: { gen: true } };
  R.aplica(st, gen, { azi: ZI, insigne });
  R.aplica(st, raspuns(true), { azi: ZI, insigne });
  assert.equal(st.c.antrenat, 1);
  R.aplica(st, gen, { azi: ZI, insigne });
  assert.ok(R.aplica(st, gen, { azi: ZI, insigne }).insigne.includes('antrenat'));
});

test('aplicații cu jocuri proprii: XP direct, insigne acordate de aplicație, doar insignele lor', () => {
  const LV = [[0, 'Începător'], [100, 'Explorator'], [250, 'Detectiv de verbe']];
  const insigne = [{ id: 'first', nume: 'Primul pas', cand: st => st.ok >= 1 }, { id: 't10', nume: 'Fulger' }];
  const o = { niveluri: LV, insigne, comune: false, azi: ZI };
  const st = R.nou();
  assert.deepStrictEqual(R.aplica(st, { tip: 'xp', n: 120 }, o), { xp: 120, nivelNou: 1, insigne: [] });
  assert.deepStrictEqual(R.aplica(st, { tip: 'insigna', id: 't10' }, o).insigne, ['t10']);
  assert.deepStrictEqual(R.aplica(st, { tip: 'insigna', id: 't10' }, o).insigne, [], 'o singură dată');
  assert.deepStrictEqual(R.aplica(st, { tip: 'insigna', id: 'necunoscuta' }, o).insigne, []);
  const r = R.aplica(st, raspuns(true), o);
  assert.deepStrictEqual(r.insigne, ['first'], 'fără insignele comune (primul, serie5 …)');
  assert.equal(R.aplica(st, { tip: 'xp', n: -5 }, o).xp, 0);
});

test('{ tip: "zi" } ține doar socoteala zilelor', () => {
  const st = R.nou(); st.zile = { ultima: '2026-12-11', serie: 4, max: 4 };
  const r = R.aplica(st, { tip: 'zi' }, { azi: ZI });
  assert.equal(r.xp, 0); assert.equal(st.zile.serie, 5); assert.equal(st.xp, 0);
});

test('NIVELURI_APP: pragurile englezei sunt într-un singur loc, crescătoare și pornesc de la 0', () => {
  const lv = R.NIVELURI_APP.engleza;
  assert.equal(lv[0][0], 0);
  assert.ok(lv.length >= 5);
  for (let i = 1; i < lv.length; i++) assert.ok(lv[i][0] > lv[i - 1][0], 'praguri crescătoare');
  assert.equal(R.nivel(0, lv).i, 0);
  assert.equal(R.nivel(lv.at(-1)[0] + 1, lv).i, lv.length - 1);
});

test('„Fără greșeală”: 199 din 200 se rotunjește la 100%, dar nu e fără greșeală', () => {
  const final = right => ({ tip: 'final', mod: 'exersare', right, total: 200, pct: Math.round(100 * right / 200) });
  const st = R.nou();
  assert.deepStrictEqual(R.aplica(st, final(199), { azi: ZI }), { xp: 0, nivelNou: null, insigne: [] });
  const r = R.aplica(st, final(200), { azi: ZI });
  assert.equal(r.xp, 20); assert.deepStrictEqual(r.insigne, ['perfect']);
});

// ---------- în pagină ----------
function pagina(salvat) {
  const w = new JSDOM('<!doctype html><body></body>', { url: 'https://exemplu.test/', runScripts: 'outside-only' }).window;
  if (salvat) w.localStorage.setItem('xp', JSON.stringify(salvat));
  w.eval(fs.readFileSync(path.join(__dirname, '../recompense.v1.js'), 'utf8'));
  w.Recompense.start({ cheie: 'xp' });
  return w;
}
const corect = w => w.document.dispatchEvent(new w.CustomEvent('exercitii:raspuns', { detail: { ok: true, mod: 'exersare' } }));
const citeste = w => JSON.parse(w.localStorage.getItem('xp'));

test('două file: XP-ul câștigat în cealaltă filă nu se pierde', () => {
  const w = pagina();
  corect(w); assert.equal(citeste(w).xp, 10);
  w.localStorage.setItem('xp', JSON.stringify(Object.assign(citeste(w), { xp: 500, ok: 40, insigne: { primul: ZI, suta: ZI } }))); // cealaltă filă
  corect(w);
  assert.equal(citeste(w).xp, 512); // al doilea răspuns la rând în fila aceasta: 10 + 2
  assert.equal(citeste(w).ok, 41); assert.ok(citeste(w).insigne.suta);
  w.localStorage.removeItem('xp'); // „Resetează progresul” în cealaltă filă
  corect(w); assert.equal(citeste(w).ok, 1);
});

test('seria întreruptă nu se mai arată ca și cum ar continua', () => {
  const foc = zile => pagina({ xp: 50, zile }).document.querySelector('.rc-foc').textContent;
  const azi = R.ziua(new Date());
  assert.equal(foc({ ultima: '2026-01-05', serie: 7, max: 7 }), '');
  assert.equal(foc({ ultima: R.ieri(azi), serie: 7, max: 7 }), '🔥 7');
  assert.equal(foc({ ultima: azi, serie: 7, max: 7 }), '🔥 7');
});

test('un câmp stricat în datele salvate nu oprește aplicația și nu șterge restul', () => {
  for (const stricat of [{ insigne: null }, { c: 3 }, { zile: null }, { ok: 'x' }]) {
    const w = pagina(Object.assign({ xp: 70 }, stricat));
    corect(w); assert.equal(citeste(w).xp, 80, JSON.stringify(stricat));
  }
});
