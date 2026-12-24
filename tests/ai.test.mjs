// „Întreabă AI-ul”: când apare butonul în robot și ce face serverul (ai/worker.mjs)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import worker, { textul } from '../ai/worker.mjs';

const ORIGINE = 'https://talantul-in-negot.github.io';

const COD = fs.readFileSync(path.resolve(import.meta.dirname, '../robotel.v2.js'), 'utf8');
const ferestre = [];
after(() => ferestre.forEach(w => w.close()));
function porneste(cfg, fetch, cap = '') {
  const w = new JSDOM('<!doctype html>' + cap + '<body><main></main></body>', { url: 'https://exemplu.test/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  ferestre.push(w); w.fetch = fetch; w.AbortSignal.timeout ??= () => undefined; w.eval(COD);
  w.Robotel.init(Object.assign({ treiD: false }, cfg));
  return w;
}
const buton = (w, q) => { w.Robotel.ask(q); return w.document.querySelector('.helper-pop .rb-ai'); };
const asteapta = () => new Promise(r => setTimeout(r, 20));
const NECUNOSCUT = 'De ce zboară avioanele?';

test('butonul apare doar la întrebările fără răspuns, fără gramatică și fără date personale', () => {
  const w = porneste({ ai: 'https://ai.test/', glosar: [['fotosinteză', 'tab', null, 'DEF']] });
  assert.ok(buton(w, NECUNOSCUT));
  for (const q of ['Ce este fotosinteza?', 'Ce fel de verb este a fi?', 'Cum se scrie corect nu fii rău?', 'scrie-mi la ana@exemplu.ro te rog', 'sună-mă la 0712 345 678 acum', 'salut', 'sunt trist si mi-e frica', 'xyzq']) assert.equal(buton(w, q), null, q);
});

test('aplicația poate opri butonul la anumite întrebări (cfg.faraAI)', () => {
  const w = porneste({ ai: 'https://ai.test/', faraAI: q => /^Ioan/.test(q) });
  assert.equal(buton(w, 'Ioan 3 cu 16'), null); assert.ok(buton(w, NECUNOSCUT));
});

test('nota de jos și „Cine ești?” spun adevărul despre AI', () => {
  const text = cfg => { const w = porneste(cfg); w.Robotel.ask('Cine ești?'); return w.document.querySelector('.helper-pop').textContent; };
  const cu = text({ ai: 'https://ai.test/', nota: 'Nu e inteligență artificială.' }), fara = text({ ai: false, nota: 'Nu e inteligență artificială.' });
  assert.match(cu, /Doar cele de la „Întreabă AI-ul”/); assert.match(cu, /poate greși/); assert.doesNotMatch(cu, /Nu e inteligență/);
  assert.match(fara, /Nu e inteligență/); assert.doesNotMatch(fara, /Întreabă AI-ul/);
});

test('ferestrele proprii ale aplicațiilor nu mai spun „nu e inteligență artificială” cu AI-ul pornit', () => {
  for (const cls of ['helper-note', 'hnote', 'anote']) {
    const panou = `<div><div data-rb="raspuns"></div><p class="${cls}" title="Nu e AI">Nu e inteligență artificială.</p></div>`;
    const nota = cfg => porneste(Object.assign({ panou }, cfg)).document.querySelector('.' + cls);
    const n = nota({ ai: 'https://ai.test/' });
    assert.match(n.textContent, /Doar cele de la „Întreabă AI-ul”/); assert.equal(n.title, '');
    assert.equal(nota({ ai: false }).textContent, 'Nu e inteligență artificială.');
  }
});

test('„Pentru părinți”: din buton sau scris, numai când AI-ul e pornit', () => {
  const w = porneste({ ai: 'https://ai.test/' });
  buton(w, NECUNOSCUT);
  const det = w.document.querySelector('.helper-pop details.rb-parinti');
  assert.equal(det.open, false); det.querySelector('summary').click();
  assert.match(det.textContent, /nu salvăm întrebările/);
  assert.ok(w.document.querySelector('.helper-pop .rb-ai'), 'întrebarea și butonul rămân');
  w.Robotel.ask('Pentru părinți');
  assert.match(w.document.querySelector('.helper-pop').textContent, /nu salvăm întrebările/);
  const fara = porneste({ ai: false }); fara.Robotel.ask('Pentru părinți');
  assert.doesNotMatch(fara.document.querySelector('.helper-pop').textContent, /nu salvăm întrebările/);
});

test('fără voie de la pagină (CSP) sau cu ai:false nu există buton', () => {
  const csp = x => `<meta http-equiv="Content-Security-Policy" content="connect-src 'self' ${x}">`;
  assert.equal(buton(porneste({}, undefined, csp('')), NECUNOSCUT), null);
  assert.ok(buton(porneste({}), NECUNOSCUT));
  assert.ok(buton(porneste({ ai: 'https://ai.test/' }, undefined, csp('https://ai.test/')), NECUNOSCUT));
  assert.equal(buton(porneste({ ai: false }), NECUNOSCUT), null);
});

test('răspunsul AI-ului: doar la apăsare, ca text simplu, cu avertisment', async () => {
  const cereri = [];
  const w = porneste({ ai: 'https://ai.test/' }, async (url, o) => { cereri.push([url, JSON.parse(o.body)]); return { ok: true, json: async () => ({ text: '**Aripa** ridică şi susţine avionul: \\(\\frac{3}{4}\\) <img src=x onerror=alert(1)>' }) }; });
  const b = buton(w, NECUNOSCUT);
  assert.equal(cereri.length, 0);
  b.click(); await asteapta();
  assert.deepEqual(cereri, [['https://ai.test/', { q: NECUNOSCUT }]]);
  const out = w.document.querySelector('.helper-pop .rb-ai, .helper-pop').textContent;
  assert.match(out, /poate greși/);
  assert.match(out, /Aripa ridică și susține avionul: 3\/4 <img/);
  assert.equal(w.document.querySelector('.helper-pop img[onerror]'), null);
});

test('după 20 de întrebări pe zi nu mai pleacă nimic', async () => {
  let n = 0;
  const w = porneste({ ai: 'https://ai.test/' }, async () => { n++; return { ok: true, json: async () => ({ text: 'da' }) }; });
  w.localStorage.setItem('talantul-ai-azi', JSON.stringify({ zi: new w.Date().toDateString(), n: 20 }));
  buton(w, NECUNOSCUT).click(); await asteapta();
  assert.equal(n, 0);
  assert.match(w.document.querySelector('.helper-pop').textContent, /de 20 de ori azi/);
});

// ---------- serverul ----------
const cerere = (corp, antete = { Origin: ORIGINE }, method = 'POST') => new Request('https://ai.test/', { method, headers: antete, body: method === 'POST' ? JSON.stringify(corp) : undefined });
const mediu = (run, success = true) => ({ FRANA: { limit: async () => ({ success }) }, AI: { run } });
const chemat = async (c, env) => { const r = await worker.fetch(c, env); return [r.status, r.status === 204 ? null : await r.json()]; };

test('serverul: răspunde aplicațiilor și le spune altora nu', async () => {
  const env = mediu(async () => ({ output: [{ type: 'reasoning', content: [{ text: 'gândesc' }] }, { type: 'message', content: [{ type: 'output_text', text: ' Portanța. ' }] }] }));
  assert.deepEqual(await chemat(cerere({ q: 'De ce?' }), env), [200, { text: 'Portanța.' }]);
  assert.equal((await chemat(cerere({ q: 'De ce?' }, { Origin: 'https://altcineva.test' }), env))[0], 403);
  assert.equal((await chemat(cerere(null, { Origin: ORIGINE }, 'OPTIONS'), env))[0], 204);
  for (const corp of [{}, { q: '  ' }, { q: 'a'.repeat(301) }]) assert.equal((await chemat(cerere(corp), env))[0], 400);
});

test('serverul: limita pe minut, porția zilei și erorile', async () => {
  const ok = async () => ({ response: 'x' });
  assert.deepEqual(await chemat(cerere({ q: 'a?' }), mediu(ok, false)), [429, { eroare: 'des' }]);
  const cade = m => mediu(async () => { throw new Error(m); });
  assert.deepEqual(await chemat(cerere({ q: 'a?' }), cade('3036: you have used up your daily free allocation')), [429, { eroare: 'azi' }]);
  assert.deepEqual(await chemat(cerere({ q: 'a?' }), cade('altceva')), [502, { eroare: 'serviciu' }]);
  assert.equal(textul({ choices: [{ message: { content: 'da' } }] }), 'da');
});
