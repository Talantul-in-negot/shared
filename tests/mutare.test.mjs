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
test('același link deschis de două ori nu pierde progresul adevărat; copiile se pun la loc pe rând', () => {
  const w = pagina({ stocare: { 'stat:ro': stat(500) } }), S = w.Statistici, l = n => ({ de: 'talantul', v: 1, chei: { 'stat:ro': stat(n) } }), acum = () => chei(w)['stat:ro'];
  assert.equal(S.importaProgres(l(20)).inapoi, true); const rez = S.importaProgres(l(20)); assert.equal(rez.ok, true); assert.equal(rez.inapoi, true);
  assert.equal(S.puneLaLoc(), true); assert.equal(acum(), stat(500));
  // între cele două deschideri elevul a mai lucrat: se poate ajunge tot la progresul adevărat
  S.importaProgres(l(20)); w.localStorage.setItem('stat:ro', stat(21)); S.importaProgres(l(20));
  assert.equal(S.puneLaLoc(), true); assert.equal(acum(), stat(21)); assert.equal(S.puneLaLoc(), true); assert.equal(acum(), stat(500)); assert.equal(S.puneLaLoc(), false);
  for (let n = 1; n < 6; n++) S.importaProgres(l(n)); let k = 0; while (S.puneLaLoc()) k++; assert.equal(k, 3); // nu se adună la nesfârșit
});
test('fără loc: încărcarea nereușită păstrează progresul și copia dinainte', () => {
  const w = pagina({ stocare: { 'stat:ro': stat(500) } }), S = w.Statistici; S.importaProgres({ de: 'talantul', v: 1, chei: { 'stat:ro': stat(20) } });
  const pune = w.Storage.prototype.setItem; w.Storage.prototype.setItem = function (k, v) { if (v.length > 5000) throw new Error('plin'); return pune.call(this, k, v); };
  assert.equal(S.importaProgres({ de: 'talantul', v: 1, chei: { 'stat:ro': JSON.stringify({ n: 1, x: 'x'.repeat(6000) }) } }).ok, false);
  assert.equal(chei(w)['stat:ro'], stat(20)); assert.equal(S.puneLaLoc(), true); assert.equal(chei(w)['stat:ro'], stat(500));
});
test('progresul altcuiva nu poate aduce HTML în pagină', () => {
  const rau = '<img src=x onerror=alert(1)>', g = { k: 'k', q: 'Cât face 1+1? ' + rau, c: '2' + rau, a: '3' + rau, s: 'S' + rau, v: { o: ['2' + rau, '3' + rau] }, d: 1, t: 1 };
  const w = pagina(); assert.equal(w.Statistici.importaProgres({ de: 'talantul', v: 1, chei: { 'stat:ro': JSON.stringify({ n: 1, ok: 0, g: [g, { ...g, k: 'm', q: 'a < b și 2<3' }] }) } }).ok, true);
  const r = w.Statistici.rezumat('ro'), text = JSON.stringify(r); assert.match(text, /< img src/); assert.doesNotMatch(text, /<[a-z\/!]/i); assert.match(text, /a < b și 2<3/);
});
test('amintirea salvării: de la 100 de răspunsuri, cel mult la 14 zile, nu după o copie nouă', () => {
  const w = pagina({ stocare: { 'stat:ro': stat(40) } }), S = w.Statistici, zi = n => new w.Date(2026, 0, 1 + n);
  assert.equal(S.amintireSalvare(zi(0)), null); w.localStorage.setItem('stat:ro', stat(140));
  assert.match(S.amintireSalvare(zi(0)).text, /140 de răspunsuri numai pe acest aparat/); assert.equal(S.amintireSalvare(zi(5)), null); assert.ok(S.amintireSalvare(zi(14)));
  w.localStorage.setItem('talantul-salvat', JSON.stringify({ z: '2026-01-20', n: 140, a: '2026-01-20' })); w.localStorage.setItem('stat:ro', stat(200)); assert.equal(S.amintireSalvare(zi(90)), null); // doar 60 noi
  w.localStorage.setItem('stat:ro', stat(300)); assert.equal(S.amintireSalvare(zi(30)), null); assert.match(S.amintireSalvare(zi(59)).text, /acum 40 de zile/); assert.ok(!('talantul-salvat' in S.exportaProgres().chei));
});
