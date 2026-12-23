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
