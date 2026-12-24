import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../calcul.v1.js');

// valoarea unei părți de egalitate: „−3 + 1/2 · 4”, „9²”, „2,5”
const SUS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const val = s => Function('return ' + s.replace(/ lei$/, '').replace(/−/g, '-').replace(/,/g, '.').replace(/·/g, '*').replace(/:/g, '/').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, x => '**' + [...x].map(c => SUS.indexOf(c)).join('')))();
const aproape = (a, b) => Math.abs(a - b) < 1e-9;

test('fiecare rezolvare are exact un pas greșit, cel anunțat, iar răspunsul corect e altul decât cel obținut', () => {
  assert.equal(C.greseli.length, 8);
  for (const g of C.greseli) for (let i = 0; i < 300; i++) {
    const x = g.fa(Math.random), unde = g.tema + ': ' + x.cerinta + ' ' + x.pasi.join(' ; ');
    assert.ok(x.pasi.length >= 3 && x.rau >= 0 && x.rau < x.pasi.length && x.deCe && x.raspuns.length, unde);
    if (/ecuați|proporți/.test(g.tema)) { // x din enunț verifică exact pașii buni de dinaintea greșelii și îl strică pe cel greșit
      const X = +x.raspuns[0], bun = p => { const [a, b] = p.split(' = '); return aproape(val(a.replace(/(\d)x/, '$1*' + X).replace('x', X)), val(b)); };
      x.pasi.forEach((p, k) => { if (k < x.rau) assert.ok(bun(p), unde); if (k === x.rau) assert.ok(!bun(p), unde); });
      continue;
    }
    x.pasi.forEach((p, k) => {
      const e = p.replace('Prețul nou: ', '').replace(/(\d+)% din (\d+)/, '$1 / 100 · $2').split(' = '); if (e.length < 2) return;
      if (/^Prețul nou.* \+ /.test(p)) return assert.equal(k, x.rau, unde); // socoteala e bună, dar la ieftinire se scade
      assert.equal(aproape(val(e[0]), val(e[1])), k !== x.rau, unde);
    });
    const ultim = x.pasi.at(-1).split(' = ').at(-1); assert.ok(!aproape(val(ultim), val(x.raspuns[0])), unde);
    const c = /^Calculează: (.+)$/.exec(x.cerinta); if (c) assert.ok(aproape(val(c[1]), val(x.raspuns[0])), unde);
    assert.doesNotMatch(unde + x.deCe + x.raspuns, /NaN|undefined|--|−−|-/, unde);
  }
});
