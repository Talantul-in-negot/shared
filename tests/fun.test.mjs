// Decoruri, mascotă, confetti și meniul (fun.v1.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const COD = fs.readFileSync(path.resolve(import.meta.dirname, '../fun.v1.js'), 'utf8');

function porneste({ hash = '', salvat, linistitDeSistem = false, faraStocare = false, cfg = {} } = {}) {
  const dom = new JSDOM(`<!doctype html><header class="top"><nav>
      <a href="#/">Lecții</a><a href="#/topics">Teme</a><a href="#/glossary">Glosar</a><a href="#/practice">Antrenament</a>
    </nav><button id="theme"></button></header><main id="app"></main>`,
  { url: 'https://exemplu.test/' + hash, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: linistitDeSistem });
  w.HTMLElement.prototype.animate = () => ({});
  if (salvat !== undefined) w.localStorage.setItem('decor', salvat);
  if (faraStocare) Object.defineProperty(w, 'localStorage', { get() { throw new Error('blocat'); } });
  w.eval(COD);
  w.Fun.start({ cheie: 'decor', ...cfg });
  const d = w.document;
  return {
    w, d,
    mascota: () => d.querySelector('.mascot'),
    spune: () => d.querySelector('.bubble').textContent,
    confetti: () => d.querySelectorAll('.confetti').length,
    decor: () => d.documentElement.dataset.scene,
    marcat: () => [...d.querySelectorAll('.top nav a.on')].map(a => a.textContent),
    alege(v) { const s = d.getElementById('scene-pick'); s.value = v; s.onchange(); },
    mergi: h => new Promise(gata => { w.addEventListener('hashchange', () => gata(), { once: true }); w.location.hash = h; }),
  };
}

test('decorul: pădurea la început, cel salvat la revenire, iar o valoare stricată nu strică pagina', () => {
  assert.equal(porneste().decor(), 'padure');
  assert.equal(porneste({ salvat: 'ocean' }).decor(), 'ocean');
  assert.equal(porneste({ salvat: 'nu-exista' }).decor(), 'padure');
});

test('decorul ales se vede imediat și se ține minte', () => {
  const p = porneste();
  p.alege('ferma');
  assert.equal(p.decor(), 'ferma');
  assert.equal(p.mascota().textContent, '🐥');
  assert.equal(p.w.localStorage.getItem('decor'), 'ferma');
});

test('cu stocarea blocată aplicația pornește și decorul se poate schimba', () => {
  const p = porneste({ faraStocare: true });
  p.alege('savana');
  assert.equal(p.decor(), 'savana');
});

test('meniul: pagina curentă e marcată și anunțată cititorului de ecran', async () => {
  const p = porneste({ cfg: { sectiuni: ['practice'] } });
  assert.deepEqual(p.marcat(), ['Lecții']);
  for (const [adresa, nume] of [['#/glossary', 'Glosar'], ['#/topic/x', 'Teme'], ['#/practice', 'Antrenament'], ['#/l/u1-l1/theory', 'Lecții']]) {
    await p.mergi(adresa);
    assert.deepEqual(p.marcat(), [nume], adresa);
    assert.equal(p.d.querySelectorAll('[aria-current="page"]').length, 1, adresa);
  }
});

test('răspunsuri: la trei corecte la rând se anunță seria, o greșeală o rupe și nu aruncă confetti', () => {
  const p = porneste();
  p.w.FUN.answer(true); p.w.FUN.answer(true); p.w.FUN.answer(true);
  assert.equal(p.spune(), '3 la rând! 🔥');
  assert.equal(p.confetti(), 18 + 18 + 36);
  p.w.FUN.answer(false);
  assert.ok(p.mascota().classList.contains('shake'));
  assert.equal(p.confetti(), 72);
  p.w.FUN.answer(true);
  assert.doesNotMatch(p.spune(), /la rând/);
});

test('rezultatul testului: de la 70% în sus sărbătorește și anunță robotul, sub 70% nu', () => {
  const p = porneste();
  let bucurii = 0;
  p.d.addEventListener('robotel:bucurie', () => bucurii++);
  p.w.FUN.result(69);
  assert.deepEqual([p.confetti(), bucurii], [0, 0]);
  assert.match(p.spune(), /Mai repetă/);
  p.w.FUN.result(70);
  assert.deepEqual([p.confetti(), bucurii], [60, 1]);
  p.w.FUN.result(100);
  assert.deepEqual([p.confetti(), bucurii], [170, 2]);
});

test('fără confetti când sistemul cere mai puțină mișcare sau decorul e „Liniștit”', () => {
  for (const p of [porneste({ linistitDeSistem: true }), porneste({ salvat: 'linistit' })]) {
    p.w.FUN.result(100);
    assert.equal(p.confetti(), 0);
  }
});

test('mascota: dă un sfat, inclusiv de la materie, iar cu asistentul deschide fereastra lui', () => {
  const p = porneste({ cfg: { sfaturi: ['Sfatul materiei'] } });
  p.w.Math.random = () => 0.999;
  p.mascota().onclick();
  assert.equal(p.spune(), 'Sfatul materiei');

  let deschideri = 0;
  p.w.HELPER = { robot: '<svg></svg>', toggle: () => deschideri++, react() {} };
  p.w.FUN.bindHelper();
  p.mascota().onclick();
  assert.equal(deschideri, 1);
  assert.equal(p.mascota().getAttribute('aria-label'), 'Asistentul: pune o întrebare');
  p.w.FUN.helperSaid(false);
  assert.ok(p.mascota().classList.contains('worry'));
});
