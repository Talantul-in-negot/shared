/* Numerele de versiune (?v=N) ale fișierelor comune, în toate aplicațiile de lângă shared.
 *
 *   node scripts/versiuni.mjs                  arată versiunile și ce diferă (cod de ieșire 1 dacă diferă ceva)
 *   node scripts/versiuni.mjs --modificate     crește versiunea fișierelor comune schimbate față de ce e publicat
 *   node scripts/versiuni.mjs robotel fun.css  crește versiunea fișierelor numite
 *
 * Versiunea nouă e cea mai mare găsită + 1 și se scrie peste tot, deci aliniază și aplicațiile rămase în urmă.
 * Scriptul doar modifică fișierele; nu face commit și nu publică. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// citim-impreuna își ține versiunile ei: fișierele sunt păstrate de service workerul ei, care se schimbă odată cu ele
const FARA = ['citim-impreuna'];
const REF = /(shared\/([\w.-]+\.(?:js|css))\?v=)(\d+)/g;

// paginile aplicațiilor și codul din shared care aduce singur alt fișier comun (nu și exemplele din comentarii)
export function surse(radacina) {
  const pagini = fs.readdirSync(radacina, { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== 'shared' && !FARA.includes(d.name))
    .map(d => path.join(radacina, d.name, 'index.html')).filter(f => fs.existsSync(f));
  const shared = path.join(radacina, 'shared');
  return pagini.concat(fs.readdirSync(shared).filter(f => f.endsWith('.js')).map(f => path.join(shared, f)));
}
const comentariu = linie => /^\s*(\*|\/\*|\/\/)/.test(linie);

// { 'robotel.v2.js': { 28: ['ro/index.html', …] } }
export function versiuni(radacina) {
  const tot = {};
  for (const f of surse(radacina)) for (const linie of fs.readFileSync(f, 'utf8').split('\n')) {
    if (comentariu(linie)) continue;
    for (const [, , nume, v] of linie.matchAll(REF)) ((tot[nume] ??= {})[v] ??= []).push(path.relative(radacina, f).replaceAll('\\', '/'));
  }
  return tot;
}

// crește fișierele cerute; dacă se schimbă astfel un fișier comun (lectii aduce exercitii), crește și el
export function creste(radacina, cerute) {
  const acum = versiuni(radacina), noi = {}, coada = [...cerute];
  while (coada.length) {
    const nume = coada.shift();
    if (nume in noi || !acum[nume]) continue;
    noi[nume] = Math.max(...Object.keys(acum[nume]).map(Number)) + 1;
    for (const f of Object.values(acum[nume]).flat()) if (f.startsWith('shared/')) coada.push(f.slice('shared/'.length));
  }
  for (const f of surse(radacina)) {
    const vechi = fs.readFileSync(f, 'utf8');
    const nou = vechi.split('\n').map(l => comentariu(l) ? l : l.replace(REF, (tot, inceput, nume) => nume in noi ? inceput + noi[nume] : tot)).join('\n');
    if (nou !== vechi) fs.writeFileSync(f, nou);
  }
  return noi;
}

// fișierele comune schimbate față de ramura publicată, plus cele noi necomise
function modificate(shared) {
  const git = (...a) => execFileSync('git', ['-C', shared, ...a], { encoding: 'utf8' }).split('\n').filter(Boolean);
  return [...new Set(git('diff', '--name-only', '@{u}').concat(git('ls-files', '--others', '--exclude-standard')))];
}

function principal(args) {
  const shared = path.resolve(import.meta.dirname, '..'), radacina = path.dirname(shared);
  if (args.length) {
    const tot = versiuni(radacina), numite = args.includes('--modificate') ? modificate(shared) : args.map(a => {
      const gasite = Object.keys(tot).filter(n => n === a || n.split('.')[0] === a);
      if (gasite.length !== 1) throw new Error(gasite.length ? `„${a}” poate fi: ${gasite.join(', ')}` : `„${a}” nu e folosit cu ?v= în nicio aplicație`);
      return gasite[0];
    });
    const noi = creste(radacina, numite);
    for (const [n, v] of Object.entries(noi)) console.log(`${n} -> v=${v}`);
    if (!Object.keys(noi).length) console.log('Nimic de crescut.');
    return 0;
  }
  let diferite = 0;
  for (const [nume, pe] of Object.entries(versiuni(radacina)).sort()) {
    const vs = Object.keys(pe);
    if (vs.length === 1) console.log(`${nume} v=${vs[0]} (${pe[vs[0]].length} locuri)`);
    else { diferite++; console.log(`${nume} DIFERĂ:`); for (const v of vs) console.log(`  v=${v}: ${pe[v].join(', ')}`); }
  }
  return diferite ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = principal(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 2; }
}
