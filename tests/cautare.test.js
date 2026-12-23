// Căutarea comună (Robotel.cauta): cazurile din testele vechi ale interviu + corectarea greșelilor și sinonimele.
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../robotel.v2.js');

const item = (id, text, body, tags = '') => ({ id, term: R.norm(text), lt: R.norm(tags), text: R.norm(body) });
const POOL = [
  item('dp-1', 'Ce este un design pattern Singleton?', 'Singleton garantează o singură instanță a unei clase.', 'design patterns singleton creational'),
  item('sql-1', 'Ce este o cheie primară?', 'O cheie primară identifică unic un rând într-un tabel.', 'sql chei'),
];
const ids = q => R.cauta(POOL, q).hits.map(h => h.id);

test('găsește întrebarea al cărei text conține cuvintele', () => {
  assert.equal(ids('Ce este Singleton?')[0], 'dp-1');
});
test('o potrivire în titlu valorează mai mult decât una doar în text', () => {
  assert.equal(ids('cheie primara')[0], 'sql-1');
});
test('întrebare goală sau doar cuvinte de umplutură: niciun rezultat', () => {
  assert.deepEqual(ids('   '), []);
  assert.deepEqual(ids('ce este'), []);
});
test('niciun rezultat când nu se potrivește nimic', () => {
  assert.deepEqual(ids('kubernetes helm chart'), []);
});
test('diacriticele nu contează', () => {
  assert.equal(ids('cheie primară')[0], 'sql-1');
});
test('corectează un cuvânt scris greșit', () => {
  assert.equal(ids('singelton')[0], 'dp-1');
  assert.equal(ids('cehie primara')[0], 'sql-1');
});
test('sinonimele găsesc aceeași noțiune', () => {
  const r = R.cauta(POOL, 'cheie unica', { sinonime: [['cheie primara', 'cheie unica']] });
  assert.equal(r.hits[0].id, 'sql-1');
});
test('câmpurile pot avea alte nume', () => {
  const alt = [{ id: 'x', titlu: R.norm('Pagina de start'), etichete: '', corp: R.norm('prima pagină') }];
  const r = R.cauta(alt, 'start', { campuri: { t: 'titlu', l: 'etichete', x: 'corp' } });
  assert.equal(r.hits[0].id, 'x');
});

test('cuvintele corecte care lipsesc din conținut nu devin alte cuvinte', () => {
  const kb = [item('p', 'Planta', 'Rădăcina unei plante.'), item('f', 'Faptul', 'Un fapt unic.'), item('s', 'Substantivul', 'Partea de vorbire.')];
  for (const q of ['planeta', 'lapte', 'bunica']) assert.deepEqual(R.cauta(kb, q).hits, [], q);
  for (const q of ['substntivul', 'substantvul', 'palnta']) assert.equal(R.cauta(kb, q).hits.length, 1, q); // greșelile sigure se corectează în continuare
});
