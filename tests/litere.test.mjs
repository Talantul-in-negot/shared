// Regula de sub răspunsul greșit și mărimea literelor (robotel.v2.js)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const COD = ['exercitii.v1.js', 'robotel.v2.js'].map(f => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8'));
const ferestre = []; after(() => ferestre.forEach(w => w.close()));
function pagina(cfg = {}, stocare = {}) {
  const w = new JSDOM('<!DOCTYPE html><html lang="ro"><body><main><div id="x"></div></main></body></html>', { runScripts: 'outside-only', url: 'https://exemplu.test/', pretendToBeVisual: true }).window; ferestre.push(w);
  w.Element.prototype.scrollIntoView = () => {}; w.matchMedia = () => ({ matches: false, addEventListener() {} }); for (const k in stocare) w.localStorage.setItem(k, stocare[k]);
  COD.forEach(c => w.eval(c)); w.Robotel.init({ treiD: false, glosar: [], ...cfg }); return w;
}
const Q = { type: 'mcq', q: 'Unu?', options: ['da', 'nu'], answer: 0, why: 'Pentru că da.' }, clipa = () => new Promise(r => setTimeout(r, 5));
async function raspunde(cfg, { q = Q, mod = 'exersare', v = 'nu' } = {}) {
  const w = pagina(cfg), d = w.document; w.Exercitii.ruleaza(d.getElementById('x'), [q, q], { mod });
  [...d.querySelectorAll('#x button')].find(b => b.textContent === v).click(); await clipa(); return d.querySelector('.rb-regula');
}
test('regula apare numai după un răspuns greșit, la exersare, și nu repetă explicația', async () => {
  const indiciu = () => ({ titlu: 'Regula lui da', text: 'Se spune da la început.' });
  const r = await raspunde({ indiciu }); assert.match(r.textContent, /📖 Regula: Regula lui da/); assert.ok(r.closest('.fb.bad'));
  assert.equal(await raspunde({ indiciu }, { v: 'da' }), null); assert.equal(await raspunde({ indiciu }, { mod: 'test' }), null); assert.equal(await raspunde({}), null);
  assert.equal(await raspunde({ indiciu: () => ({ text: 'pentru ca da' }) }), null); assert.equal(await raspunde({ indiciu, dupaGresit: false }), null); assert.equal(await raspunde({ indiciu, dupaGresit: () => null }), null);
  assert.equal(await raspunde({ indiciu: () => { throw new Error('x'); } }), null);
  const lung = await raspunde({ indiciu: () => ({ titlu: 'Lungă', text: 'Prima propoziție spune regula pe scurt. ' + 'Apoi vin multe amănunte despre ea. '.repeat(12) }) });
  assert.match(lung.querySelector('p').textContent, /^Prima propoziție spune regula pe scurt\.$/); assert.ok(lung.querySelector('details p').textContent.length > 300);
});
test('mărimea literelor: din butonul „Aa” sau din întrebare, ținută pentru toate aplicațiile', async () => {
  const w = pagina(), d = w.document, r = d.documentElement, b = t => [...d.querySelectorAll('.rb-litere button')].find(x => x.textContent.includes(t));
  assert.equal(r.dataset.litere, undefined); assert.equal(d.getElementById('rb-litere'), null);
  d.querySelector('[data-rb="litere"]').click(); b('Foarte mari').click(); assert.equal(r.dataset.litere, '2'); assert.equal(b('Foarte mari').getAttribute('aria-pressed'), 'true'); assert.ok(d.getElementById('rb-litere'));
  b('Mai aerisit').click(); assert.equal(r.dataset.spatiu, '1'); assert.equal(w.localStorage.getItem('talantul-litere'), '{"m":2,"s":1}');
  b('Normale').click(); b('Obișnuit').click(); assert.equal(r.dataset.litere, undefined); assert.equal(r.dataset.spatiu, undefined);
  w.Robotel.el.out.replaceChildren(); w.Robotel.ask('vreau litere mai mari'); assert.ok(b('Mari'));
  for (const q of ['mărește literele', 'nu văd bine', 'text mai mare']) assert.equal(w.Robotel.intentie(q), 'litere', q);
  for (const q of ['ce sunt literele mari', 'când scriem cu literă mare', 'textul liric']) assert.notEqual(w.Robotel.intentie(q), 'litere', q);
  assert.equal(pagina({}, { 'talantul-litere': '{"m":1}' }).document.documentElement.dataset.litere, '1'); assert.equal(pagina({}, { 'talantul-litere': '{rupt' }).document.documentElement.dataset.litere, undefined);
});
