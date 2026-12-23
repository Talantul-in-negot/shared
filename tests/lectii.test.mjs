// Titlul ferestrei și focusul la schimbarea paginii (lectii.v1.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const COD = fs.readFileSync(path.resolve(import.meta.dirname, '../lectii.v1.js'), 'utf8');
const APP = 'Materia mea';
const lectie = (id, number, title) => ({ id, number, title, theory: [{ kind: 'definition', term: 'Verb', text: 'Arată o acțiune.' }], quiz: [] });

function porneste(hash = '') {
  const dom = new JSDOM(`<!doctype html><title>${APP}</title><header class="top"><nav><a href="#/">Lecții</a></nav><button id="theme"></button></header><main id="app"></main>
    <div id="fereastra"><button id="du">Du-mă la răspuns</button><input id="scris"></div>`,
  { url: 'https://exemplu.test/' + hash, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.scrollTo = () => {};
  w.DATA = { units: [{ unit: { id: 'u1', number: 1, title: 'Unitatea întâi' }, lessons: [lectie('a', 1, 'Verbul'), lectie('b', 2, 'Modul')] }] };
  w.eval(COD);
  w.Lectii.start({ cheie: 'test', titlu: APP });
  const mergi = h => new Promise(gata => { w.addEventListener('hashchange', () => gata(), { once: true }); w.location.hash = h; });
  return { w, d: w.document, mergi };
}

test('titlul: lecția deschisă direct (reîncărcare, link salvat) apare din prima în titlul ferestrei', () => {
  assert.equal(porneste('#/l/a/theory').d.title, 'Lecția 1. Verbul · ' + APP);
  assert.equal(porneste().d.title, APP);
});

test('titlul: la o adresă greșită se vede pagina de start, cu titlul aplicației o singură dată', async () => {
  const p = porneste();
  await p.mergi('#/zzz');
  assert.equal(p.d.title, APP);
});

test('focusul: trece pe titlul paginii când butonul apăsat s-a ascuns, dar rămâne unde scrie elevul', async () => {
  const p = porneste(), h1 = () => p.d.querySelector('#app h1');
  assert.equal(p.d.activeElement, p.d.body, 'la pornire focusul nu se mută');
  p.d.getElementById('scris').focus();
  await p.mergi('#/l/a/theory');
  assert.equal(p.d.activeElement.id, 'scris');
  p.d.getElementById('du').focus();
  p.d.getElementById('fereastra').hidden = true;
  await p.mergi('#/l/b/theory');
  assert.equal(p.d.activeElement, h1());
  assert.match(h1().textContent, /Modul/);
});
