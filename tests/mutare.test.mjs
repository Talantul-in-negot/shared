// Progresul mutat pe alt aparat printr-un link, punerea la loc și întrebările care nu se numără (statistici.v1.js)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const COD = ['statistici.v1.js', 'robotel.v2.js'].map(f => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8'));
const ferestre = []; after(() => ferestre.forEach(w => w.close()));
const stat = n => JSON.stringify({ v: 1, n, zile: {} });
function pagina({ stocare = {}, hash = '', da = true, vechi = false } = {}) {
  const w = new JSDOM('<!DOCTYPE html><html lang="ro"><body><main></main></body></html>', { runScripts: 'outside-only', url: 'https://exemplu.test/ro/?x=1' + hash, pretendToBeVisual: true }).window; ferestre.push(w);
  for (const k of ['TextEncoder', 'TextDecoder', 'Response', 'Blob', 'Uint8Array'].concat(vechi ? [] : ['CompressionStream', 'DecompressionStream'])) w[k] = globalThis[k];
  w.mesaje = []; w.alert = t => w.mesaje.push(t); w.confirm = t => { w.mesaje.push(t); return da; };
  Object.entries(stocare).forEach(([k, v]) => w.localStorage.setItem(k, v)); COD.forEach(c => w.eval(c)); return w;
}
const chei = w => Object.fromEntries(Object.keys(w.localStorage).filter(k => k !== 'talantul-inainte').map(k => [k, w.localStorage.getItem(k)]));
const gata = () => new Promise(r => setTimeout(r, 80));
const A = { 'stat:ro': stat(120), 'verbul-xp': '{"xp":640}', 'sb-token': 'secret' };

for (const vechi of [false, true]) test('linkul duce progresul întreg pe celălalt aparat, fără cheile străine' + (vechi ? ' (browser fără comprimare)' : ''), async () => {
  const a = pagina({ stocare: A, vechi }), cod = await a.Statistici.impacheteaza(JSON.stringify(a.Statistici.exportaProgres()));
  assert.match(cod, vechi ? /^j[\w-]+$/ : /^z[\w-]+$/);
  const b = pagina({ stocare: { 'stat:ro': stat(7), 'rom6-xp': '{"xp":3}' }, hash: '#progres=' + cod }); await gata();
  assert.equal(b.location.hash, ''); assert.equal(b.location.search, '?x=1'); assert.match(b.mesaje[0], /120 de răspunsuri.*Pe acest aparat ai 7 răspunsuri/s); assert.match(b.mesaje[1], /încărcat/);
  assert.equal(chei(b)['stat:ro'], stat(120)); assert.equal(chei(b)['verbul-xp'], '{"xp":640}'); assert.ok(!('sb-token' in chei(b)));
  assert.ok(b.Statistici.progresInainte()); assert.ok(!('talantul-inainte' in b.Statistici.exportaProgres().chei));
  assert.equal(b.Statistici.puneLaLoc(), true); assert.deepEqual(chei(b), { 'stat:ro': stat(7), 'rom6-xp': '{"xp":3}' }); assert.equal(b.Statistici.progresInainte(), null); assert.equal(b.Statistici.puneLaLoc(), false);
});
test('„Nu” la confirmare și linkurile stricate nu schimbă nimic', async () => {
  const a = pagina({ stocare: A }), cod = await a.Statistici.impacheteaza(JSON.stringify(a.Statistici.exportaProgres()));
  const nu = pagina({ stocare: { 'stat:ro': stat(7) }, hash: '#progres=' + cod, da: false }); await gata(); assert.deepEqual(chei(nu), { 'stat:ro': stat(7) }); assert.equal(nu.location.hash, '');
  const altul = await a.Statistici.impacheteaza('{"de":"altceva","chei":{}}');
  for (const h of [cod.slice(0, 40), 'zAAAA', 'jAAAA', altul]) { const w = pagina({ stocare: { 'stat:ro': stat(7) }, hash: '#progres=' + h }); await gata(); assert.equal(w.mesaje.length, 1, h); assert.match(w.mesaje[0], /nu e întreg|nu este un progres/); assert.deepEqual(chei(w), { 'stat:ro': stat(7) }); }
  const alta = pagina({ stocare: {}, hash: '#lectia-2' }); await gata(); assert.equal(alta.location.hash, '#lectia-2'); assert.equal(alta.mesaje.length, 0);
});
test('un text uriaș ascuns într-un link scurt este oprit', async () => {
  const a = pagina(), cod = await a.Statistici.impacheteaza('a'.repeat(3e7)); assert.ok(cod.length < 1e5); await assert.rejects(a.Statistici.despacheteaza(cod), /prea mare/);
});
test('butonul din statistici pregătește linkul; întrebările făcute pe loc nu se numără', async () => {
  const w = pagina({ stocare: A }); w.Statistici.start({ app: 'ro', nume: 'Română' });
  const q = { type: 'mcq', q: 'Pe loc?', options: ['a', 'b'], answer: 0 }, da = q => w.document.dispatchEvent(new w.CustomEvent('exercitii:raspuns', { detail: { q, ok: false, mod: 'exersare', sol: 'a', dat: 'b' } }));
  const inainte = w.localStorage.getItem('stat:ro'); da({ ...q, faraStat: true }); assert.equal(w.localStorage.getItem('stat:ro'), inainte); da(q); assert.notEqual(w.localStorage.getItem('stat:ro'), inainte);
  w.Statistici.deschide(); const b = t => [...w.document.querySelectorAll('.st-fond button')].find(x => x.textContent.includes(t)); assert.equal(b('Pune la loc'), undefined);
  b('Mută pe alt aparat').click(); assert.ok(b('Copiază linkul').disabled); await gata(); assert.ok(!b('Copiază linkul').disabled);
  const link = w.document.querySelector('.st-link').value; assert.match(link, /^https:\/\/exemplu\.test\/#progres=z[\w-]+$/);
  const o = JSON.parse(await w.Statistici.despacheteaza(link.split('=')[1])); assert.equal(o.de, 'talantul'); assert.ok(!('sb-token' in o.chei));
  b('Înapoi').click(); assert.ok(b('Mută pe alt aparat'));
});
