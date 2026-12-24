/* Antrenor v1 — ce face robotelul pe lângă răspunsuri, în aplicațiile cu lecții și exerciții:
 *   „Unde am greșit?”     compară răspunsul dat cu cel corect și arată locul greșelii (semn, virgulă, literă, cuvânt …)
 *   „Întreabă-mă tu”      pune 5 întrebări chiar în fereastra lui, întâi din greșelile vechi
 *   „Fă-mi un rezumat la fracții”  regulile lecției pe scurt, apoi întrebări din ea
 *   „Am test vineri la fracții”   împarte învățatul pe zile și amintește planul la deschiderea aplicației
 *   „Evaluarea Națională”  data probei, un plan pe săptămâni până atunci și simulări cu ceas din lecțiile lucrate
 *   „Găsește greșeala”     arată o rezolvare cu un singur rând greșit; elevul îl găsește, apoi îl corectează
 *   „Fă-mi o fișă la fracții”  întrebări de tipărit, cu răspunsurile pe altă pagină
 *
 * În aplicație, înaintea robotelului (are nevoie și de shared/exercitii.v1.js și shared/statistici.v1.js):
 *   <script src="https://talantul-in-negot.github.io/shared/antrenor.v1.js?v=3"></script>
 *   Robotel.init({ …,
 *     seturi: () => [{ nume, cap, intrebari: () => […], lectie: () => …, reguli: () => [{ titlu, text }], vazut }],
 *        nume = lecția sau setul; opțional: cap = capitolul („Unitatea 3 · Verbul”), lectie = deschide teoria,
 *        reguli = ce se recapitulează înainte de test, vazut = elevul a lucrat deja la el; fără „seturi” se folosește „exersari”
 *     planLectie: 'citește'   ce face elevul cu o lecție înaintea întrebărilor („învață cuvintele”, „exersează”)
 *     evaluare: 'romana'      la ce probă a Evaluării Naționale ține aplicația (EVALUARI, mai jos); fără ea, nimic despre evaluare
 *     greseliCalcul: true     „Găsește greșeala” are și calcule cu un pas greșit (cere shared/calcul.v1.js)
 *     gaseste: { text, buton, mergi }   aplicația are exercițiul ei „Găsește greșeala”: robotelul trimite acolo
 *     testul: 'test'          cum se numește proba în aplicație („interviu”)
 *     exercitii: { rich, plain, acelasiRaspuns, figura, laRaspuns, … } })   opțiunile playerului, ca în aplicație
 *
 * Planul stă doar în browser (localStorage, cheia `plan:<aplicație>`); intră în fișierul „Salvează progresul”. Nu trimite notificări.
 * Planul pentru evaluare: `plan:<aplicație>-ev`; rezultatele simulărilor: `sim:<aplicație>`; simularea neterminată stă în filă (sessionStorage). */
(function (root) {
  'use strict';

  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const amesteca = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const plural = (n, sg, pl) => n === 1 ? '1 ' + sg : n === 0 || (n % 100 > 0 && n % 100 < 20) ? n + ' ' + pl : n + ' de ' + pl;

  // ==================== 1. unde e greșeala (logică pură) ====================
  const SUS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const simplu = s => String(s == null ? '' : s).replace(/<[^>]+>/g, '').replace(/\*\*|\^\^|\[\[|\]\]|\{\{|\}\}/g, '').replace(/[’‘`´]/g, "'").replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
  // „−3,5”, „3/4”, „72 km/h” → { v, sus, jos, u }; altfel null
  function numar(s) {
    const m = /^([+-]?\d+(?:[.,]\d+)?)(?:\/(\d+(?:[.,]\d+)?))?([a-z°%²³/]*)$/i.exec(simplu(s).replace(/\s+/g, '').replace(/\.$/, ''));
    if (!m) return null;
    const f = x => parseFloat(x.replace(',', '.')), sus = f(m[1]), jos = m[2] ? f(m[2]) : 1;
    return jos ? { v: sus / jos, sus, jos, fr: !!m[2], u: m[3] } : null;
  }
  const egale = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  const cmmdc = (a, b) => b ? cmmdc(b, a % b) : Math.abs(a);

  // enunțul are exact două numere: se vede dacă elevul a făcut altă operație decât cea cerută
  function operatia(enunt, a, b) {
    const t = simplu(enunt).replace(new RegExp('[' + SUS + ']+', 'g'), x => '^' + [...x].map(c => SUS.indexOf(c)).join(''));
    if (/\(\s*-|=.*=/.test(t)) return null;
    const n = (t.match(/\d+(?:[.,]\d+)?/g) || []).map(x => parseFloat(x.replace(',', '.')));
    if (n.length !== 2) return null;
    const [x, y] = n;
    if (/\d\s*\^\s*\d/.test(t)) return egale(a, x * y) && egale(b, x ** y) && y >= 2 && y <= 6
      ? 'Ai înmulțit baza cu exponentul. ' + x + ' la puterea ' + y + ' înseamnă ' + Array(y).fill(x).join(' · ') + '.' : null;
    if (/%|procent/.test(t)) return null;
    const op = [['o adunare', x + y], ['o scădere', x - y], ['o scădere', y - x], ['o înmulțire', x * y], ['o împărțire', x / y], ['o împărțire', y / x]];
    const care = v => { const g = [...new Set(op.filter(o => egale(o[1], v)).map(o => o[0]))]; return g.length === 1 ? g[0] : null; };
    const fa = care(a), fb = care(b);
    return fa && fb && fa !== fb ? 'Pare că ai făcut ' + fa + ', iar aici trebuia ' + fb + '.' : null;
  }
  function diferentaNumere(x, y, enunt) {
    if (egale(x.v, y.v)) {
      if (x.u !== y.u) return y.u ? (x.u ? 'Numărul e bun, dar unitatea de măsură e alta: „' + y.u + '”.' : 'Numărul e bun, dar lipsește „' + y.u + '”.') : 'Numărul e bun, dar „' + x.u + '” e în plus.';
      return x.fr && cmmdc(x.sus, x.jos) > 1 ? 'Valoarea e bună, dar fracția se mai putea simplifica.' : 'Valoarea e aceeași, dar se cerea scrisă altfel.';
    }
    if (egale(x.v, -y.v)) return 'Numărul e bun, dar semnul e greșit.';
    if (x.fr && y.fr && egale(x.sus, y.jos) && egale(x.jos, y.sus)) return 'Ai răsturnat fracția: numărătorul și numitorul și-au schimbat locurile.';
    const o = enunt ? operatia(enunt, x.v, y.v) : null; if (o) return o;
    if (x.v && y.v && x.v / y.v > 0) {
      const p = Math.log10(x.v / y.v), k = Math.round(p);
      if (k && Math.abs(p - k) < 1e-9 && Math.abs(k) <= 4) return 'Cifrele sunt bune, dar răspunsul tău e de ' + 10 ** Math.abs(k) + ' de ori mai ' + (k > 0 ? 'mare' : 'mic') + ': verifică virgula sau zerourile.';
      if (egale(x.v * y.v, 1)) return 'Ai făcut împărțirea invers.';
    }
    const cifre = n => String(Math.abs(n.v)).replace(/\D/g, '');
    if (!x.fr && !y.fr && cifre(x).length === 2 && cifre(x) === [...cifre(y)].reverse().join('')) return 'Ai scris cifrele în ordine inversă.';
    if (Number.isInteger(x.v) && Number.isInteger(y.v) && Math.abs(x.v - y.v) === 1 && Math.abs(y.v) > 3) return 'Ești foarte aproape, la o unitate distanță. Refă ultimul pas al calculului.';
    return 'Răspunsul tău e mai ' + (x.v > y.v ? 'mare' : 'mic') + ' decât cel corect. Refă calculul, pas cu pas.';
  }

  const faraSemne = s => s.normalize('NFD').replace(/[\u0300-\u0337\u0339-\u036f]/g, ''); // 0338 e bara din ∉ și ≠, nu un semn de literă
  function diferentaCuvant(a, b) {
    const x = a.toLowerCase(), y = b.toLowerCase();
    let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++;
    let j = 0; while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++;
    const ma = x.slice(i, x.length - j), mb = y.slice(i, y.length - j), litere = Math.min(x.length, y.length);
    if (litere < 3) return null;
    if (!ma && mb.length === 1) return 'Lipsește o literă: „' + mb + '”.';
    if (!mb && ma.length === 1) return 'Ai o literă în plus: „' + ma + '”.';
    if (ma.length === 1 && mb.length === 1 && litere > 3) return 'Diferă o singură literă: ai pus „' + ma + '”, trebuia „' + mb + '”.';
    if (i >= 3 && i * 2 >= litere && x.length - i <= 5 && y.length - i <= 5) {
      const ta = x.slice(i), tb = y.slice(i);
      return 'Începutul e bun („' + x.slice(0, i) + '-”), dar ' + (tb ? 'terminația e „-' + tb + '”' + (ta ? ', nu „-' + ta + '”.' : '.') : 'cuvântul se oprește acolo, fără „-' + ta + '”.');
    }
    return null;
  }
  /* Ce deosebește răspunsul dat de cel corect, într-o propoziție; null dacă nu e nimic de spus cu siguranță. */
  function diferenta(dat, bun, enunt) {
    const a = simplu(dat).replace(/[.!?]+$/, ''), b = simplu(bun).replace(/[.!?]+$/, '');
    if (!a || !b) return null;
    const x = numar(a), y = numar(b);
    if (x && y) return diferentaNumere(x, y, enunt);
    if (/^\{.*\}$/.test(a) && /^\{.*\}$/.test(b)) { // mulțimi: ce element lipsește sau e în plus
      const el = s => s.slice(1, -1).split(/[,;] ?/).map(t => t.trim()).filter(Boolean), ea = el(a), eb = el(b), plus = ea.filter(t => !eb.includes(t)), lipsa = eb.filter(t => !ea.includes(t));
      return plus.length + lipsa.length && plus.length + lipsa.length <= 4 ? [lipsa.length ? 'Lipsește ' + lipsa.join(', ') + '.' : '', plus.length ? 'În plus: ' + plus.join(', ') + '.' : ''].filter(Boolean).join(' ') : null;
    }
    if (/\d/.test(b) && /[=+*:·<>∪∩{}]/.test(b)) return null; // expresii: diferența de litere nu spune nimic
    const la = a.toLowerCase(), lb = b.toLowerCase();
    if (la === lb) return null;
    if (faraSemne(la) === faraSemne(lb)) return 'Literele sunt bune, dar diacriticele nu: „' + b + '”.';
    const lipit = s => faraSemne(s).replace(/[-' ]/g, '');
    if (lipit(la) === lipit(lb)) {
      const are = (s, c) => s.split(c).length - 1;
      return 'Literele sunt bune, dar ' + (are(lb, '-') > are(la, '-') ? 'se scrie cu cratimă' : are(lb, "'") > are(la, "'") ? 'lipsește apostroful' : are(la, '-') > are(lb, '-') ? 'se scrie fără cratimă' : are(lb, ' ') > are(la, ' ') ? 'se scrie în cuvinte separate' : 'se scrie într-un singur cuvânt') + ': „' + b + '”.';
    }
    const ca = la.replace(/[.,;:!?„”"()]/g, '').split(' ').filter(Boolean), cb = lb.replace(/[.,;:!?„”"()]/g, '').split(' ').filter(Boolean);
    if (ca.length === 1 && cb.length === 1) return diferentaCuvant(ca[0], cb[0]);
    if (ca.slice().sort().join(' ') === cb.slice().sort().join(' ')) return 'Cuvintele sunt bune, dar ordinea lor e alta.';
    // partea comună de la început și de la sfârșit; ce rămâne la mijloc e greșeala
    let i = 0; while (i < ca.length && i < cb.length && ca[i] === cb[i]) i++;
    let j = 0; while (j < ca.length - i && j < cb.length - i && ca[ca.length - 1 - j] === cb[cb.length - 1 - j]) j++;
    const ma = ca.slice(i, ca.length - j), mb = cb.slice(i, cb.length - j);
    if ((i + j) * 2 < Math.min(ca.length, cb.length) || ma.length > 3 || mb.length > 3) return null;
    if (!ma.length) return 'Lipsește: „' + mb.join(' ') + '”.';
    if (!mb.length) return 'Ai ceva în plus: „' + ma.join(' ') + '”.';
    return 'Ai pus „' + ma.join(' ') + '” în loc de „' + mb.join(' ') + '”.';
  }
  const asemanare = (a, b) => { const x = faraSemne(simplu(a).toLowerCase()), y = faraSemne(simplu(b).toLowerCase()); let k = 0; while (k < x.length && x[k] === y[k]) k++; let j = 0; while (j < x.length - k && j < y.length - k && x[x.length - 1 - j] === y[y.length - 1 - j]) j++; return (k + j) / Math.max(x.length, y.length, 1); };

  /* Rândurile explicației. Un rând = listă de bucăți: text simplu sau { d: text cu marcajele aplicației }.
     Ce a scris elevul rămâne text simplu. x = { q, dat (text), val (valoarea din player) } */
  function compara(x, plain) {
    const q = x.q || {}, tip = q.type || (q.options ? 'mcq' : 'fill'), p = s => { try { return plain ? plain(s) : s; } catch (e) { return s; } };
    if (tip === 'card') return null; // răspuns apreciat de elev: nu e nimic de comparat
    if (tip === 'match' || tip === 'classify') {
      if (!Array.isArray(x.val)) return null;
      const l = tip === 'match' ? q.pairs.map((e, k) => ({ ce: e[0], bun: e[1], dat: x.val[k] })) : q.items.map((e, k) => ({ ce: e.t, bun: q.categories[e.c], dat: q.categories[+x.val[k]] }));
      const g = l.filter(e => e.dat !== e.bun); if (!g.length) return null;
      return [[g.length === l.length ? 'Niciuna nu e încă la locul ei:' : 'Ai pus bine ' + (l.length - g.length) + ' din ' + l.length + '. Restul:']]
        .concat(g.slice(0, 5).map(e => [{ d: e.ce }, ' → ', { d: e.bun }, ...(e.dat ? [' (ai pus: ', { d: e.dat }, ')'] : [])]));
    }
    if (tip === 'tf') return [[q.answer ? 'Ai răspuns „Fals”, dar propoziția e adevărată așa cum e scrisă.' : 'Ai răspuns „Adevărat”, dar în propoziție e ceva greșit.']];
    if (x.dat == null || x.dat === '') return null;
    if (tip === 'mcq') {
      const bun = q.options[q.answer], scurt = [x.dat, bun].some(s => { const n = simplu(p(s)).split(' ').length; return n > 1 && n < 5; });
      // două denumiri de câteva cuvinte se văd deja una lângă alta; diferența ajută la numere, la un singur cuvânt și la propoziții
      const d = scurt && !/\d/.test(p(bun)) ? null : diferenta(p(x.dat), p(bun), p(q.q));
      return [['Ai ales „', { d: x.dat }, '”. Răspunsul bun este „', { d: bun }, '”.']].concat(d ? [[d]] : []);
    }
    const bune = [].concat(q.answers || q.answer || []); if (!bune.length) return null;
    const aproape = bune.slice().sort((a, b) => asemanare(x.dat, b) - asemanare(x.dat, a))[0], d = diferenta(x.dat, p(aproape), p(q.q));
    const bun = q.show && (!d || bune.length === 1) ? q.show : aproape;
    return [['Ai scris „' + x.dat + '”. Corect: „', { d: bun }, /[.!?]$/.test(p(bun)) ? '”' : '”.']].concat(d ? [[d]] : []);
  }

  // ==================== 2. ziua testului și împărțirea pe zile (logică pură) ====================
  const ZILE = ['duminica', 'luni', 'marti', 'miercuri', 'joi', 'vineri', 'sambata'], ZIUA = /^(duminica|lunea?|luni|martea|marti|miercurea|miercuri|joia|joi|vinerea|vineri|sambata)$/;
  const LUNI = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
  const NR = { o: 1, un: 1, doua: 2, trei: 3, patru: 4, cinci: 5, sase: 6, sapte: 7, opt: 8, noua: 9, zece: 10 };
  const miez = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const adauga = (d, n) => { const x = miez(d); x.setDate(x.getDate() + n); return x; };
  const cheia = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const dinCheie = k => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const zilePana = (a, b) => Math.round((miez(b) - miez(a)) / 864e5); // rotunjit: la schimbarea orei, ziua are 23 sau 25 de ore

  /* Cuvintele întrebării, fiecare cu forma lui simplă; cele care spun CÂND e testul se marchează (nu țin de „din ce”). */
  function citesteZi(text, acum) {
    const c = String(text).trim().split(/[\s,]+/).filter(Boolean).map(r => ({ r, n: norm(r) })), azi = miez(acum || new Date());
    let zi = null; const pune = (d, ...i) => { if (!zi) zi = d; i.forEach(k => { if (c[k]) c[k].zi = true; }); };
    const data = (z, l, i) => { // z.l fără an: prima dată de acum înainte
      if (z < 1 || z > 31 || l < 0 || l > 11) return false;
      let d = new Date(azi.getFullYear(), l, z); if (d < azi) d = new Date(azi.getFullYear() + 1, l, z);
      if (d.getMonth() !== l) return false;
      pune(d, ...i); return true;
    };
    const saptViitoare = /\b(saptamana|sapt) (viitoare|cealalta)\b|\bviitoare\b/.test(norm(text));
    c.forEach((w, i) => {
      const prep = i && /^(pe|in|de|din)$/.test(c[i - 1].n) ? [i - 1] : [], d = k => (c[i + k] || {}).n || '';
      if (w.zi) return;
      if (/^(azi|astazi)$/.test(w.n)) pune(azi, i, ...prep);
      else if (w.n === 'maine') pune(adauga(azi, 1), i, ...prep);
      else if (w.n === 'poimaine') pune(adauga(azi, 2), i, ...prep);
      else if (w.n === 'peste' && (NR[d(1)] || +d(1)) && /^(zi|zile|saptaman\w*)$/.test(d(2))) pune(adauga(azi, (NR[d(1)] || +d(1)) * (/^sapt/.test(d(2)) ? 7 : 1)), i, i + 1, i + 2);
      else if (ZIUA.test(w.n) && !(w.n === 'luni' && /^(doua|trei|cateva)$/.test((c[i - 1] || {}).n))) {
        const z = ZILE.findIndex(x => x.slice(0, 3) === w.n.slice(0, 3)); let k = (z - azi.getDay() + 7) % 7 || 7;
        if (saptViitoare && k <= (7 - azi.getDay()) % 7) k += 7; // „vineri, săptămâna viitoare” spus miercuri
        pune(adauga(azi, k), i, ...prep);
      } else if (/^\d{1,2}$/.test(w.n) && LUNI.some(l => d(1).length > 2 && l.startsWith(d(1)))) data(+w.n, LUNI.findIndex(l => l.startsWith(d(1))), [i, i + 1, ...prep]);
      else if (/^\d{1,2}[./]\d{1,2}([./]\d{2,4})?$/.test(w.r) && prep.length && c[i - 1].n !== 'din') { const [z, l] = w.r.split(/[./]/).map(Number); data(z, l - 1, [i, ...prep]); }
      else if (/^\d{1,2}$/.test(w.n) && i && c[i - 1].n === 'pe') { // „pe 15”: luna aceasta sau următoarea
        const l = azi.getMonth() + (+w.n < azi.getDate() ? 1 : 0); data(+w.n, l % 12, [i, i - 1]);
      }
      if (/^(saptamana|viitoare|cealalta|aceasta|asta|weekend)$/.test(w.n)) w.zi = true;
    });
    return { zi, c };
  }
  const PROBA = /^(test|testul|teste|lucrare|lucrarea|evaluare|evaluarea|teza|extemporal|extemporalul|examen|examenul|verificare|verificarea|interviu|interviul)$/;
  const LEG = /^(cum|la|din|despre|cu|pe|de|dintre|si|un|o|unu|dau|dam|da|am|avem|e|este|ora|scris|scrisa|mare|mic|mica|important|importanta|greu|te|rog|robotel\w*|aia|ala|asta|vreau|sa|ma|invat|pregatesc|ajuta|fa|mi|fa mi|plan|planul|pentru|un|noi|eu|voi|vom|avea|urmeaza|vine|ca|deci|salut|buna|materie|materia|toata|tot|nationala)$/;
  // „am test vineri la fracții” → { zi: Date|null, ce: 'fracții' }
  function citestePlan(text, acum) {
    const { zi, c } = citesteZi(text, acum), t = c.findIndex(w => PROBA.test(w.n));
    const taie = l => { l = l.filter(w => !w.zi && w.n); while (l.length && LEG.test(l[0].n)) l.shift(); while (l.length && LEG.test(l[l.length - 1].n)) l.pop(); return l.map(w => w.r).join(' ').replace(/^[„"'(]+|[”"'.?!)]+$/g, ''); };
    return { zi, ce: taie(t < 0 ? c : c.slice(t + 1)) || (t > 0 ? taie(c.slice(0, t)) : '') };
  }
  /* Zilele planului: întâi lecțiile cu exerciții, în ajun greșelile și un test de probă, în ziua testului regulile pe scurt.
     nr = câte lecții sunt; întoarce [{ z: 'AAAA-LL-ZZ', f: 'invata'|'exerseaza'|'proba'|'recap', s: [indicii lecțiilor] }] */
  function imparte(nr, azi, test) {
    const D = zilePana(azi, test), toate = Array.from({ length: nr }, (x, i) => i), recap = { z: cheia(miez(test)), f: 'recap', s: toate };
    if (D <= 0) return [recap];
    if (D === 1) return [{ z: cheia(miez(azi)), f: 'invata', s: toate }, recap];
    const lucru = Math.min(D, Math.max(3, Math.ceil(nr / 2) + 1), 7), prima = D - lucru, inv = lucru - 1, cate = Math.min(inv, nr), out = [];
    for (let i = 0; i < inv; i++) out.push(i < cate ? { z: cheia(adauga(azi, prima + i)), f: 'invata', s: toate.slice(Math.floor(i * nr / cate), Math.floor((i + 1) * nr / cate)) } : { z: cheia(adauga(azi, prima + i)), f: 'exerseaza', s: toate });
    return out.concat({ z: cheia(adauga(azi, D - 1)), f: 'proba', s: toate }, recap);
  }
  const deFacut = (p, azi) => { const k = cheia(miez(azi || new Date())); return k === p.t ? p.p.find(x => x.f === 'recap' && !x.ok) || null : k > p.t ? null : p.p.find(x => !x.ok && x.z <= k) || null; };

  // ---------- planul salvat ----------
  const PREFIX = 'plan:';
  const depozit = () => { try { return root.localStorage || null; } catch (e) { return null; } };
  function planul(app) {
    try {
      const p = JSON.parse(depozit().getItem(PREFIX + app)), text = v => typeof v === 'string';
      return p && dinCheie(p.t) && text(p.n) && Array.isArray(p.s) && p.s.every(text) && Array.isArray(p.p) && p.p.length && p.p.every(x => x && dinCheie(x.z) && text(x.f) && Array.isArray(x.s)) ? p : null;
    } catch (e) { return null; }
  }
  function salveaza(app, p) { try { p ? depozit().setItem(PREFIX + app, JSON.stringify(p)) : depozit().removeItem(PREFIX + app); } catch (e) { /* fără stocare: planul ține cât fila */ } }
  // planurile din toate aplicațiile, cele care urmează (pagina de start și rezumatul pentru părinți); siEvaluarea = și planul lung, pentru Evaluarea Națională
  function planuri(acum, siEvaluarea) {
    const ls = depozit(), out = [], azi = cheia(miez(acum || new Date())), ev = /-ev$/;
    if (ls) for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(PREFIX)) { const p = planul(k.slice(PREFIX.length)); if (p && p.t >= azi && (siEvaluarea || !ev.test(k))) out.push(Object.assign({ app: k.slice(PREFIX.length).replace(ev, '') }, p)); } }
    return out.sort((a, b) => a.t < b.t ? -1 : 1);
  }
  const mare = s => s.charAt(0).toUpperCase() + s.slice(1);
  function candE(cheie, acum) {
    const d = dinCheie(cheie), n = zilePana(acum || new Date(), d);
    return n === 0 ? 'azi' : n === 1 ? 'mâine' : n === 2 ? 'poimâine' : n > 0 && n < 7 ? d.toLocaleDateString('ro-RO', { weekday: 'long' }) : d.toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  const anunt = (p, acum, ce) => mare(candE(p.t, acum)) + ' ai ' + (ce || 'test') + (p.n ? ' la „' + p.n + '”' : '') + '.';

  // ---------- Evaluarea Națională de clasa a VI-a ----------
  /* Datele pentru 2027 sunt din proiectul de ordin pus în consultare pe 17 decembrie 2026 (proiect: true). Când apare ordinul în Monitorul Oficial,
     se verifică zi și minute și se scoate „proiect”; planurile deja făcute se mută singure pe data nouă. După probă, fără dată nouă, rămân doar simulările. */
  const EVALUARI = {
    romana: { proba: 'Limba română', zi: '2027-05-18', minute: 60, proiect: true },
    matematica: { proba: 'Matematică și științe ale naturii', zi: '2027-05-19', minute: 60, proiect: true },
  };
  const NUME_EV = 'Evaluarea Națională', SCURTA = 20, MIN_INTREBARE = 2;
  /* Un pas pe săptămână: întrebări din ce s-a lucrat, la a patra o simulare scurtă, în ultimele trei săptămâni câte una întreagă; în ziua probei, recapitularea.
     Fără pași cu mai puțin de 3 zile înainte. Întoarce [{ z, f: 'sapt'|'sim'|'recap', m?: minute, s: [] }] */
  function imparteEvaluarea(azi, test, minute) {
    const D = zilePana(azi, test), out = [];
    for (let i = 0; D - 7 * i >= 3; i++) {
      const z = cheia(adauga(azi, 7 * i));
      out.push(D - 7 * i < 21 ? { z, f: 'sim', m: minute, s: [] } : i % 4 === 3 ? { z, f: 'sim', m: SCURTA, s: [] } : { z, f: 'sapt', s: [] });
    }
    return D < 0 ? [] : out.concat({ z: cheia(miez(test)), f: 'recap', s: [] });
  }
  // pasul săptămânii: ultimul ajuns la rând; săptămânile sărite nu se adună
  const pasulEvaluarii = (p, azi) => { const k = cheia(miez(azi || new Date())), l = p.p.filter(x => x.z <= k), x = l[l.length - 1]; return k <= p.t && x && !x.ok ? x : null; };
  // simulările făcute: [{ z, m, ok, n, nota }], cele mai noi la urmă
  const PREFIX_SIM = 'sim:', MAX_SIM = 12;
  function simulari(app) {
    try { const o = JSON.parse(depozit().getItem(PREFIX_SIM + app)), nr = v => typeof v === 'number' && isFinite(v); return (Array.isArray(o.l) ? o.l : []).filter(x => x && dinCheie(x.z) && nr(x.m) && nr(x.ok) && nr(x.n) && nr(x.nota)).slice(-MAX_SIM); } catch (e) { return []; }
  }
  function noteazaSimularea(app, x) { try { depozit().setItem(PREFIX_SIM + app, JSON.stringify({ l: simulari(app).concat(x).slice(-MAX_SIM) })); } catch (e) { /* fără stocare */ } }

  // ==================== 3. legătura cu robotelul ====================
  const CSS = `
  .rb-joc{font-size:.95rem}
  :where(.rb-joc) :where(.q){font-size:1.02rem;margin:4px 0 8px;line-height:1.4}
  :where(.rb-joc) :where(.opt){display:block;width:100%;box-sizing:border-box;text-align:left;font:inherit;margin:0 0 6px;padding:9px 12px;border-radius:10px;border:1.5px solid color-mix(in srgb,currentColor 30%,transparent);background:transparent;color:inherit;cursor:pointer}
  :where(.rb-joc) :where(.opt.ok){border-color:#2e9e5b;background:rgba(46,158,91,.18)}
  :where(.rb-joc) :where(.opt.bad){border-color:#d9534f;background:rgba(217,83,79,.16)}
  :where(.rb-joc) :where(.opt.sel){border-color:#2f6fd6;background:rgba(47,111,214,.16)}
  :where(.rb-joc) :where(.fb){margin:8px 0;padding:8px 10px;border-radius:10px}
  :where(.rb-joc) :where(.fb.ok){background:rgba(46,158,91,.18)}
  :where(.rb-joc) :where(.fb.bad){background:rgba(217,83,79,.14)}
  :where(.rb-joc) :where(.fb small,.muted){display:block;font-size:.85rem;opacity:.85}
  :where(.rb-joc) :where(input.txt,select){font:inherit;padding:8px 10px;border-radius:10px;border:1.5px solid color-mix(in srgb,currentColor 35%,transparent);background:transparent;color:inherit;max-width:100%;box-sizing:border-box}
  :where(.rb-joc) :where(.pairrow){display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:center;margin:0 0 6px}
  .rb-joc .row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}
  .rb-joc .fb:empty,.rb-joc [hidden]{display:none!important}
  .rb-joc svg,.rb-joc img{max-width:100%;height:auto}
  .rb-zile{margin:.2em 0 .5em;padding:0;list-style:none;font-size:.9rem}
  .rb-zile li{padding:5px 0 5px 22px;position:relative}
  .rb-zile li::before{content:"○";position:absolute;left:2px}
  .rb-zile li.ok::before{content:"✓";font-weight:700}
  .rb-zile li.azi{font-weight:700}
  .rb-sim{position:fixed;inset:0;z-index:60;overflow:auto;overscroll-behavior:contain;background:var(--card,#fff);color:var(--ink,#1f2a5a);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  .rb-sim-cap{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;padding:10px 16px;background:var(--accent,var(--pri,#2f6fd6));color:#fff}
  .rb-sim-cap h2{flex:1;margin:0;font-size:1.05rem;color:inherit}
  .rb-sim-cap button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:99px;width:36px;height:36px;font-size:1.1rem;cursor:pointer}
  .rb-sim-corp{max-width:640px;margin:0 auto;padding:14px 16px 40px;box-sizing:border-box}
  :where(.rb-sim) :where(.btn){font:inherit;font-weight:700;padding:9px 14px;border:0;border-radius:10px;background:var(--accent,var(--pri,#2f6fd6));color:#fff;cursor:pointer}
  :where(.rb-sim) :where(.big){font-size:1.6rem;font-weight:800}
  .rb-rand{display:block}
  .rb-sim-cap button.rb-lat{width:auto;padding:0 14px;font:inherit;font-weight:700;white-space:nowrap}
  .rb-foaie{color-scheme:light;--ink:#111;--text:#111;--muted:#444;--card:#fff;--bg:#fff;--line:#999;background:#fff;color:#111;max-width:760px;margin:16px auto;padding:22px 26px;box-sizing:border-box;border:1px solid #ccc;border-radius:8px;font-size:1rem;line-height:1.5}
  .rb-foaie h3{margin:0 0 6px;font-size:1.2rem;font-weight:700;color:#111}
  .rb-foaie>ol{list-style:decimal;margin:12px 0 0;padding-left:1.8em}
  .rb-foaie>ol>li{margin:0 0 14px;break-inside:avoid}
  .rb-foaie ol ol{list-style:lower-alpha;margin:4px 0 0;padding-left:1.8em}
  .rb-foaie small{display:block;color:#444}
  .rb-foaie svg,.rb-foaie img{max-width:100%;height:auto;max-height:240px}
  .rb-linie{display:block;border-bottom:1px solid #777;height:1.9em}
  .rb-scurt{display:inline-block;min-width:9em;border-bottom:1px solid #777}
  .rb-doua{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin-top:4px}
  .rb-nume{display:flex;flex-wrap:wrap;gap:6px 24px;margin:0}
  @media print{
    html.rb-tipar,html.rb-tipar body{background:#fff!important;height:auto!important;overflow:visible!important;margin:0!important;padding:0!important}
    html.rb-tipar body>*:not(.rb-fisa){display:none!important}
    html.rb-tipar .rb-fisa{position:static!important;overflow:visible!important;background:#fff!important}
    html.rb-tipar .rb-sim-cap{display:none!important}
    html.rb-tipar .rb-foaie{border:0;margin:0;padding:0;max-width:none}
    html.rb-tipar .rb-foaie+.rb-foaie{break-before:page}
  }`;

  /* U = uneltele robotelului (vezi robotel.v2.js, „antrenorul”). Întoarce ce cheamă robotelul la întrebări, la deschidere și la „Ce fac acum?”. */
  function leaga(R, U) {
    const { h, cfg, cardul, actiune, intreaba, deseneaza, curenta } = U;
    if (root.document && !root.document.getElementById('rb-antrenor-css')) root.document.head.prepend(h('style', { id: 'rb-antrenor-css' }, CSS));
    const TEST = cfg.testul || 'test', TESTUL = TEST + (/u$/.test(TEST) ? 'l' : 'ul'); // cum îi zice aplicația: „test”, „interviu”; TESTUL = articulat
    const da = (...n) => ({ noduri: n.filter(Boolean), gasit: true });
    const fel = t => h('p', { class: 'helper-kind' }, t), rand = b => h('p', {}, ...b.map(x => x && x.d != null ? deseneaza(x.d) : x));
    const faAici = (t, f) => h('button', { type: 'button', class: 'btn sec rb-act', onclick: f }, t); // spre deosebire de „actiune”, fereastra rămâne deschisă
    const optiuni = () => (typeof cfg.exercitii === 'function' ? cfg.exercitii() : cfg.exercitii) || {};
    const seturile = () => { try { return ((cfg.seturi || cfg.exersari || (() => []))() || []).filter(Boolean); } catch (e) { return []; } };
    const merge = () => !!root.Exercitii && !!root.Exercitii.intrebare && !!(cfg.seturi || cfg.exersari);
    const app = () => U.appStat() || U.locul(), rezumat = () => { const s = U.stat(), a = U.appStat(); return a && s.rezumat ? s.rezumat(a) : null; };
    const EV = Object.prototype.hasOwnProperty.call(EVALUARI, cfg.evaluare) ? EVALUARI[cfg.evaluare] : null;
    const laTest = () => (curenta() || {}).test ? { noduri: [cardul(h('p', {}, 'Ești în mijlocul unui test. Termină-l întâi, apoi lucrăm împreună.'))], gasit: null } : null;

    // ---------- unde am greșit ----------
    // la grilă, elevul a ales o noțiune în locul alteia: le punem una lângă alta
    function vecine(x) {
      const q = x.q; if ((q.type && q.type !== 'mcq') || !q.options || !U.definitie) return [];
      const a = simplu(x.dat), b = simplu(q.options[q.answer]);
      if ([a, b].some(t => /\d/.test(t) || t.split(' ').length > 4)) return [];
      const d = [a, b].map(U.definitie); if (!d[0] || !d[1] || norm(d[0].nume) === norm(d[1].nume)) return [];
      return [cardul(fel('Care e diferența'), ...d.map(t => h('p', {}, h('b', {}, t.nume + ': '), deseneaza(t.text))))];
    }
    function greseala(x) { // cardurile pentru o întrebare greșită; [] = nimic de spus
      if (!x || x.ok !== false) return [];
      let r = null; try { r = compara(x, optiuni().plain); } catch (e) { /* întrebare cu alt format */ }
      return r ? [cardul(fel('Unde e greșeala'), ...r.map(rand)), ...vecine(x)] : [];
    }
    // nicio întrebare deschisă: ultima greșeală din statistici (de ex. după un test)
    function ultimaGreseala() {
      const r = rezumat(); if (!r) return null;
      const g = r.deReluat.slice().sort((a, b) => (b.t || 0) - (a.t || 0))[0]; if (!g || !g.c || !g.a) return null;
      const f = s => s.replace(/\*\*/g, ''), o = g.v && g.v.o, q = o && o.includes(g.c) ? { type: 'mcq', q: f(g.q), options: o.map(f), answer: o.indexOf(g.c) } : { type: 'fill', q: f(g.q), answers: [f(g.c)] };
      let l = null; try { l = compara({ q, dat: f(g.a) }); } catch (e) { /* nimic */ }
      return l && da(cardul(fel('Ultima ta greșeală'), h('p', {}, h('b', {}, f(g.q))), ...l.map(b => h('p', {}, ...b.map(z => z && z.d != null ? z.d : z)))), cardul(h('p', {}, 'O repetăm împreună?'), intreaba('Întreabă-mă tu')));
    }

    // ---------- „Întreabă-mă tu” ----------
    let JOC = null; // { l: [{ q, veche }], i, bune, gresite, gata (răspuns dat la i), titlu, laFinal }
    const textul = s => norm(simplu(optiuni().plain ? optiuni().plain(s) : s));
    // greșelile de repetat azi, ca întrebări la care se poate răspunde aici
    function vechi(max, toate) {
      const r = rezumat(); if (!r || !max) return [];
      const dupa = new Map(toate.map(q => [textul(q.q) + '|' + textul(root.Exercitii.solutie(q)), q])), out = [];
      // textele lungi se păstrează tăiate, cu „…” la capăt: ajunge ca întrebarea și răspunsul să înceapă la fel
      const taiat = s => /…$/.test(s), laFel = (tot, s) => taiat(s) ? tot.startsWith(norm(s)) : tot === norm(s);
      const lunga = g => (taiat(g.q) || taiat(g.c || '')) ? toate.find(q => laFel(textul(q.q), g.q) && laFel(textul(root.Exercitii.solutie(q)), g.c || '')) : null;
      for (const g of r.scadente) {
        if (out.length >= max) break;
        const f = s => String(s).replace(/\*\*/g, ''), original = dupa.get(norm(f(g.q)) + '|' + norm(f(g.c))) || lunga(g), o = g.v && g.v.o;
        if (original) out.push({ q: Object.assign({}, original, { cheieStat: g.k }), veche: true });
        else if (o && !g.v.f && new Set(o).size === o.length && o.includes(g.c)) out.push({ q: { type: 'mcq', q: f(g.q), options: o.map(f), answer: o.indexOf(g.c), sec: g.s, cheieStat: g.k, simplu: true }, veche: true });
      }
      return out;
    }
    const cuSet = l => l.map(s => ({ s, i: s.intrebari() || [] })).filter(x => x.i.length);
    // întrebări noi: din ce a lucrat deja elevul, întâi din secțiunea cea mai slabă
    function noi(max, seturi, fara) {
      const r = rezumat(), sec = new Map((r ? r.sectiuni : []).map(x => [x.s, x]));
      const stare = x => sec.get(R.cut ? (root.Statistici ? root.Statistici.taie(x.i[0].sec || x.s.nume, 60) : x.s.nume) : x.s.nume) || sec.get(x.s.nume);
      let l = cuSet(seturi); const vazute = l.filter(x => x.s.vazut != null ? x.s.vazut : !!stare(x));
      if (vazute.length) l = vazute; else if (l.some(x => x.s.vazut === false)) l = l.slice(0, 2); // la început: primele lecții, nu toată materia
      const slab = l.filter(x => { const s = stare(x); return s && s.n >= 5 && s.pct < 80; }).sort((a, b) => stare(a).pct - stare(b).pct)[0];
      const luate = new Set(fara), out = [], ia = q => { const k = textul(q.q) + '|' + textul(root.Exercitii.solutie(q)); if (out.length < max && !luate.has(k)) { luate.add(k); out.push({ q }); } };
      if (slab) amesteca(slab.i).slice(0, Math.ceil(max / 2)).forEach(ia);
      const rest = l.map(x => amesteca(x.i));
      while (out.length < max && rest.some(x => x.length)) amesteca(rest).forEach(x => { if (x.length) ia(x.pop()); });
      return out;
    }
    const cheieQ = x => textul(x.q.q) + '|' + textul(root.Exercitii.solutie(x.q));
    function incepe(o) { JOC = Object.assign({ i: 0, bune: 0, gresite: [], gata: false }, o); return da(...jocul()); }
    const inJoc = () => !!JOC && JOC.i < JOC.l.length;
    function jocul() {
      if (JOC.gata) { JOC.i++; JOC.gata = false; }
      if (JOC.i >= JOC.l.length) return finalul();
      const x = JOC.l[JOC.i], j = JOC, sub = h('div'), indicii = { q: x.q, nivel: 0, gata: false };
      const ultima = j.i === j.l.length - 1;
      const mai = h('button', { type: 'button', class: 'btn rb-act', onclick: () => { if (JOC === j) U.say(null, jocul()); } }, ultima ? 'Vezi rezultatul' : 'Următoarea →');
      const ajutor = h('button', { type: 'button', class: 'btn sec rb-act', onclick: () => { sub.replaceChildren(U.indiciu(indicii).noduri[0]); if (indicii.nivel > 2) ajutor.hidden = true; } }, '💡 Indiciu');
      mai.hidden = true;
      const opt = x.q.simplu ? {} : Object.assign({}, optiuni());
      const noduri = root.Exercitii.intrebare(x.q, Object.assign(opt, { dupaFb: ok => { mai.hidden = false; ajutor.hidden = true; U.react(ok ? 'happy' : 'ok'); } }), (ok, v) => {
        if (JOC !== j) return;
        j.gata = true; if (ok) j.bune++; else j.gresite.push(x.q);
        const g = ok ? [] : greseala({ q: x.q, ok, val: v, dat: root.Exercitii.textRaspuns(x.q, v) });
        sub.replaceChildren(...g);
        setTimeout(() => { // pe telefon răspunsul cade sub marginea ferestrei: se văd și corectarea, și explicația, cu corectarea întâi
          const fb = sub.parentElement && sub.parentElement.querySelector('.rb-joc .fb'); if (!fb || !fb.scrollIntoView) return;
          [sub.lastElementChild || mai, fb].forEach(n => n.scrollIntoView({ block: 'nearest' }));
        }, 0);
      });
      return [h('div', { class: 'helper-card rb-joc' }, fel((j.titlu ? j.titlu + ' · ' : '') + 'Întrebarea ' + (j.i + 1) + ' din ' + j.l.length + (x.veche ? ' · din greșelile tale' : '')), ...noduri, h('div', { class: 'row' }, ajutor, mai)), sub];
    }
    function finalul() {
      const j = JOC, n = j.l.length; JOC = null;
      if (j.laFinal) j.laFinal();
      U.react(j.bune / n >= .8 ? 'happy' : 'ok');
      const T = root.Exercitii;
      return [cardul(h('b', {}, j.bune + ' din ' + n + ' corecte.'), h('p', {}, j.bune === n ? 'Bravo, le știi pe toate!' : j.bune / n >= .6 ? 'Bine! Mai ai puțin de repetat.' : 'E bine că le-ai încercat. Uită-te la răspunsuri, apoi le mai repetăm.')),
        j.gresite.length ? cardul(fel('De repetat'), h('ul', { class: 'st-lista', style: 'margin:.2em 0 .4em 1.1em;padding:0;font-size:.9rem' }, j.gresite.map(q => h('li', {}, q.simplu ? q.q : deseneaza(q.qM || q.q), q.type === 'card' ? null : ' → ', q.type === 'card' ? null : q.simplu ? T.solutie(q) : deseneaza(T.solutie(q)))))) : null,
        j.plan ? cardul(h('p', {}, 'Gata cu partea aceasta din plan.'), intreaba(j.plan === true ? 'Planul meu' : j.plan)) : cardul(j.despre ? null : intreaba('Încă 5 întrebări'), poateGresi() && j.gresite.length < n ? intreaba(GASESTE) : null, intreaba('Ce fac acum?'))].filter(Boolean);
    }
    function intreabaMa(despre) {
      const t = laTest(); if (t) return t;
      const seturi = seturile();
      if (despre) {
        const s = potrivite(despre, seturi); if (!s.length) return null;
        const i = amesteca(s.flatMap(x => x.potrivite || x.set.intrebari())).slice(0, 5);
        return i.length ? incepe({ l: i.map(q => ({ q })), titlu: s.length === 1 ? s[0].set.nume : despre, despre }) : null;
      }
      const toate = seturi.flatMap(s => s.intrebari() || []), v = vechi(3, toate), l = v.concat(noi(5 - v.length, seturi, v.map(cheieQ)));
      return l.length ? incepe({ l }) : da(cardul(h('p', {}, 'Încă nu am întrebări pregătite aici.')));
    }

    // ---------- lecțiile care țin de ce a cerut elevul ----------
    const MAX_LECTII = 20, FORME = /^(|l|lui|ul|ului|uri|urile|urilor|ele|elor|le|lor|a|e|i|ii|ei|ea|ie|ia|iei|ile|ilor|iile|iilor|t|te|ta|ti|tii|tie|tia|tiei|tiile|tiilor|re|rea|rii|ri|rile|rilor)$/;
    function potrivite(ce, seturi) {
      const chei = s => norm(String(s).replace(/(?:\p{L}\.){3,}/gu, x => ' ' + x.replace(/\./g, '') + ' ')).split(' ').filter(w => w && (w.length > 2 || /^\d+$/.test(w)) && !R.stop.has(w)).map(w => R.stem(w));
      const una = t => {
        const cap = /^(?:unitatea|unitate|capitolul|capitol|cap|u) (\d+)$/.exec(norm(t)); // elevul poate spune „unitatea” și unde aplicația scrie „Capitolul”
        if (cap) return seturi.filter(s => new RegExp('^[a-z]+ ' + cap[1] + '( |$)').test(norm(s.cap))).slice(0, MAX_LECTII).map(set => ({ set }));
        // cuvânt cu cuvânt, la orice formă: „verb” e în „verbului”, dar nu în „verbale”; „cazuri” e în „cazul”
        const nume = R.variante(t).map(chei).filter(k => k.length), cuv = s => norm(s).split(' ');
        const la = (w, x) => { if (/^\d+$/.test(x)) return w === x; const r = [x, x.replace(/ur$/, '')].find(y => y.length > 2 && w.startsWith(y)); return r != null && FORME.test(w.slice(r.length)); };
        const are = s => nume.length ? nume.some(k => k.every(x => cuv(s).some(w => la(w, x)))) : (' ' + norm(s) + ' ').includes(' ' + norm(t) + ' ');
        let l = seturi.filter(s => are(s.nume)); if (!l.length) l = seturi.filter(s => s.cap && are(s.cap));
        if (l.length) return l.slice(0, MAX_LECTII).map(set => ({ set }));
        const b = R.alegeSet(t, seturi); return b && b.intrebari.length ? [{ set: b.set, potrivite: b.intrebari }] : [];
      };
      const tot = una(ce); if (tot.length || !/ și | si |,|;/.test(ce)) return tot;
      const out = []; ce.split(/ și | si |,|;/).map(x => x.trim()).filter(Boolean).forEach(p => una(p).forEach(x => { if (!out.some(y => y.set === x.set)) out.push(x); }));
      return out;
    }

    // ---------- planul pentru test ----------
    let ASTEPT = null; // ce mai lipsește: { zi } (se așteaptă din ce) sau { ce } (se așteaptă când)
    const NUMAR_LECTIE = 10;
    const aleSale = (p, pas) => { const s = seturile(); return (pas ? pas.s.map(i => p.s[i]) : p.s).map(n => s.find(x => x.nume === n)).filter(Boolean); };
    // câte întrebări se pot pune la pasul acesta: un set mic (o piesă, o categorie) are mai puține de 10
    const cateIntrebari = (p, pas) => Math.min(NUMAR_LECTIE, aleSale(p, pas).reduce((n, s) => n + (s.intrebari() || []).length, 0)) || NUMAR_LECTIE;
    const deIntrebari = n => plural(n, 'întrebare', 'întrebări');
    function descrie(p, pas) {
      const s = aleSale(p, pas).map(x => '„' + x.nume + '”'), nume = s.length > 2 ? s.slice(0, 2).join(', ') + ' și încă ' + (s.length - 2) : s.join(' și ');
      return pas.f === 'invata' ? (nume ? nume + ': ' + (cfg.planLectie || 'citește') + ', apoi ' : '') + deIntrebari(cateIntrebari(p, pas)) : pas.f === 'exerseaza' ? 'greșelile și încă ' + deIntrebari(cateIntrebari(p, pas)) : pas.f === 'proba' ? 'greșelile și un test de probă' : 'regulile pe scurt și 5 întrebări';
    }
    const gata = (p, pas, id = app()) => { const x = planul(id) || p, y = x.p.find(z => z.z === pas.z && z.f === pas.f); if (y) { y.ok = 1; salveaza(id, x); } };
    function intrebariPlan(p, pas, n) {
      const s = aleSale(p, pas), v = pas.f === 'invata' ? [] : vechi(3, s.flatMap(x => x.intrebari() || [])), luate = new Set(v.map(cheieQ)), rest = s.map(x => amesteca(x.intrebari() || [])), l = v.slice();
      while (l.length < n && rest.some(x => x.length)) for (const x of rest) if (x.length && l.length < n) { const q = { q: x.pop() }, k = cheieQ(q); if (!luate.has(k)) { luate.add(k); l.push(q); } }
      return l;
    }
    function testDeProba(p, pas) {
      const l = intrebariPlan(p, pas, 12).map(x => x.q).filter(q => !q.simplu); if (!l.length) return da(cardul(h('p', {}, 'Nu am destule întrebări pentru un test de probă.')));
      if (l.every(q => q.type === 'card')) return incepe({ l: l.map(q => ({ q })), titlu: 'Probă', plan: true, laFinal: () => gata(p, pas) }); // fără notă: elevul se apreciază singur
      const loc = h('div', { class: 'helper-card rb-joc' }); JOC = null;
      root.Exercitii.ruleaza(loc, amesteca(l), Object.assign({}, optiuni(), { mod: 'test', laFinal: () => { gata(p, pas); loc.after(cardul(h('p', {}, 'Întreabă-mă „Unde am greșit?” și ne uităm la ultima greșeală.'), intreaba('Planul meu'))); } }));
      return da(cardul(fel('Test de probă'), h('p', {}, 'Răspunzi la toate, apoi primești nota și corectarea. Fără indicii, ca la școală.')), loc);
    }
    function regulile(p) {
      const l = aleSale(p).flatMap(s => s.reguli ? s.reguli().slice(0, 3) : [U.definitie && U.definitie(s.nume)].filter(Boolean).map(d => ({ titlu: d.nume, text: d.text }))).slice(0, 12);
      return l.length ? l.map(r => cardul(h('b', {}, deseneaza(r.titlu)), h('p', {}, deseneaza(r.text)))) : null;
    }
    // „fă-mi un rezumat la fracții”: regulile lecțiilor potrivite sau, fără ele, explicațiile din glosar care conțin noțiunea
    const MAX_REGULI = 5;
    function rezumatul(ce) {
      if (!ce) return null;
      const s = potrivite(ce, seturile()).map(x => x.set).slice(0, 4), rad = norm(ce).split(' ').filter(w => w.length > 2 && !R.stop.has(w)).map(w => R.stem(w)), are = t => rad.length > 0 && rad.every(x => (' ' + norm(t)).includes(' ' + x));
      let l = s.flatMap(x => { const r = x.reguli ? x.reguli() : [], ale = r.filter(y => are(y.titlu)); return (ale.length ? ale.concat(r.filter(y => !ale.includes(y))) : r).slice(0, s.length > 1 ? 2 : 4); });
      if (!l.length) {
        const d = U.definitie && U.definitie(ce), g = (cfg.glosar || []).filter(x => are(x[0]) && !(d && norm(x[0]) === norm(d.nume))).sort((a, b) => a[0].length - b[0].length);
        l = (d ? [{ titlu: d.nume, text: d.text }] : []).concat(g.map(x => ({ titlu: mare(x[0]), text: x[3] })));
      }
      const vazute = new Set(); l = l.filter(x => { const k = norm(x.text); if (!k || vazute.has(k)) return false; vazute.add(k); return true; }).slice(0, MAX_REGULI);
      if (!l.length) return null;
      return da(fel('Pe scurt · ' + (s.length === 1 && s[0].reguli ? s[0].nume : mare(ce))), ...l.map(r => cardul(h('b', {}, deseneaza(r.titlu)), h('p', {}, deseneaza(r.text)))),
        merge() && s.length && !(curenta() || {}).test ? cardul(h('p', {}, 'Verificăm dacă ai reținut?'), intreaba('Pune-mi întrebări despre ' + ce)) : null);
    }
    function butoanePas(p, pas) {
      const s = aleSale(p, pas), arata = f => () => { const r = f(); if (r) U.say(null, r.noduri); }, out = [];
      // lecția din aplicație; dacă setul nu are una, explicația găsită de robotel
      if (pas.f === 'invata') s.slice(0, 6).forEach(x => { if (x.lectie) out.push(actiune('📖 ' + x.nume, x.lectie)); else if (U.stie && U.stie(x.nume)) out.push(faAici('📖 ' + x.nume, () => U.ask(x.nume))); });
      if (pas.f === 'recap' && regulile(p)) out.push(faAici('📋 Regulile pe scurt', arata(() => da(...regulile(p), cardul(h('p', {}, 'Acum câteva întrebări?'), intreaba('Planul meu'))))));
      if (pas.f === 'proba') { const r = rezumat(); if (r && r.scadente.length) out.push(actiune('🔁 Repetă ' + plural(r.scadente.length, 'greșeală', 'greșeli'), () => root.Statistici.deschide({ app: app(), reia: true }))); }
      const n = pas.f === 'recap' ? 5 : cateIntrebari(p, pas);
      if (merge()) out.push(pas.f === 'proba' ? faAici('📝 Test de probă', arata(() => testDeProba(p, pas)))
        : faAici('✏️ Pune-mi ' + deIntrebari(n), arata(() => { const l = intrebariPlan(p, pas, n); return l.length ? incepe({ l, titlu: 'Plan', plan: true, laFinal: () => gata(p, pas) }) : null; })));
      out.push(faAici('✓ Am făcut deja', () => { gata(p, pas); U.say(null, arataPlan().noduri); }));
      return out;
    }
    function arataPlan(cap) {
      const p = planul(app()); if (!p) return null;
      const azi = cheia(miez(new Date())), pas = deFacut(p); if (p.t < azi) return dupaTest(p);
      const urmator = p.p.find(x => !x.ok && x.z > azi);
      return da(cap || null, cardul(h('b', {}, anunt(p, null, TEST)), h('ul', { class: 'rb-zile' }, p.p.map(x => h('li', { class: (x.ok ? 'ok ' : '') + (x === pas ? 'azi' : '') }, mare(candE(x.z)) + ': ' + descrie(p, x))))),
        pas ? cardul(fel(pas.z < azi ? 'Rămas de ' + (zilePana(dinCheie(pas.z), new Date()) === 1 ? 'ieri' : 'zilele trecute') : 'Acum'), ...butoanePas(p, pas))
          : cardul(h('p', {}, urmator ? 'Pentru azi e gata. ' + mare(candE(urmator.z)) + ' continuăm.' : 'Ai făcut tot planul. Succes la ' + TEST + '!')),
        h('div', {}, intreaba('Șterge planul'), planulEv() ? intreaba(NUME_EV) : null));
    }
    function dupaTest(p) {
      const pa = p.n ? ' la „' + p.n + '”' : '', inchide = noduri => () => { salveaza(app(), null); U.say(null, noduri().filter(Boolean)); }, r = rezumat();
      return da(cardul(h('p', {}, 'Ai avut ' + TEST + pa + '. Cum a fost?'),
        faAici('🙂 Bine', inchide(() => [cardul(h('p', {}, 'Mă bucur! Munca ta pe bucăți a contat.'))])),
        faAici('😕 Greu', inchide(() => [cardul(h('p', {}, 'Se întâmplă, iar acum știi ce mai ai de lucrat.'), r && r.scadente.length ? intreaba('Întreabă-mă tu') : null, intreaba('Ce fac acum?'))]))));
    }
    const siblings = { ro: 'romana', mate: 'matematica' };
    function plan(q) {
      const n = norm(q);
      if (!merge()) return null;
      const t = laTest(); if (t) return t;
      const exista = planul(app());
      if (/\b(sterge|renunt\w*|anuleaza|opreste)\b|^nu mai am (test|lucrare|teza)/.test(n)) { salveaza(app(), null); ASTEPT = null; return da(cardul(h('p', {}, exista ? 'Am șters planul.' : 'Nu ai niciun plan.'))); }
      const asteptat = ASTEPT; ASTEPT = null;
      if (/^(arata |vezi |care e |care este )?(mi )?planul( meu| de invatare| pentru test)?$|^cand (am|e|este|dau) test/.test(n)) return exista ? arataPlan() : planulEv() ? evaluarea('') : cereZiua('');
      let { zi, ce } = citestePlan(q, new Date());
      if (asteptat && !/\b(am|avem) (un |o )?(test|lucrare|teza)/.test(n)) { if (!zi && asteptat.zi) zi = asteptat.zi; if (asteptat.ce && zi) ce = asteptat.ce; }
      if (/^(tot|toate|toata materia|tot ce am invatat|din tot)$/.test(norm(ce))) ce = '*';
      const m = (R.materii || []).find(x => new RegExp('^(?:' + x.zis + ')$').test(norm(ce))), eu = siblings[U.locul()] || U.locul();
      if (m && m.app !== eu) return { noduri: [cardul(h('p', {}, 'Planul se face în aplicația la care ai test.')), U.cardMaterie(m)], gasit: true };
      if (m) ce = '';
      if (!zi) return cereZiua(ce);
      const D = zilePana(new Date(), zi); if (D < 0 || D > 120) return cereZiua(ce, 'Ziua aceasta nu e bună. ');
      const seturi = seturile();
      if (!ce) return cereMateria(zi, seturi);
      let ales = ce === '*' ? lucrate(seturi).map(set => ({ set })) : potrivite(ce, seturi);
      if (!ales.length) { const alta = R.altaMaterie(ce, eu); return alta ? { noduri: [cardul(h('p', {}, 'Planul se face în aplicația la care ai test.')), U.cardMaterie(alta)], gasit: true } : cereMateria(zi, seturi, 'Nu găsesc „' + ce + '” în lecții. '); }
      ales = ales.map(x => x.set).slice(0, MAX_LECTII);
      const p = { t: cheia(zi), n: ce === '*' ? '' : ce, s: ales.map(s => s.nume), c: cheia(new Date()), a: cheia(new Date()), p: imparte(ales.length, new Date(), zi) };
      salveaza(app(), p);
      if (!planul(app())) return da(cardul(h('p', {}, 'Browserul nu mă lasă să păstrez planul. Deschide aplicația într-o fereastră obișnuită, nu privată.')));
      const prima = p.p[0].z > p.c;
      return arataPlan(cardul(h('p', {}, (exista ? 'Am înlocuit planul vechi. ' : 'Am făcut planul. ') + (prima ? 'Începem ' + candE(p.p[0].z) + '. ' : '') + 'Îți amintesc de el când deschizi aplicația.')));
    }
    // ce a lucrat deja elevul: de acolo e testul „din tot”
    function lucrate(seturi, max = MAX_LECTII) {
      const r = rezumat(), nume = new Set((r ? r.sectiuni : []).map(x => x.s));
      const v = seturi.filter(s => s.vazut != null ? s.vazut : nume.has(s.nume) || nume.has((((s.intrebari() || [])[0]) || {}).sec));
      return v.slice(-max);
    }
    function cereZiua(ce, cap) {
      ASTEPT = { ce };
      const azi = new Date(), zile = [1, 2, 3, 4, 5, 6, 7].map(k => adauga(azi, k)).filter(d => d.getDay() % 6).map(d => { const k = zilePana(azi, d); return k === 1 ? 'mâine' : k === 7 ? null : d.toLocaleDateString('ro-RO', { weekday: 'long' }); }).filter(Boolean);
      return da(cardul(h('p', {}, (cap || '') + 'Când e ' + TESTUL + '? Alege sau scrie, de exemplu „pe 15 martie”.'), ...zile.map(z => intreaba('Am ' + TEST + ' ' + z + (ce ? ce === '*' ? ' din tot' : ' la ' + ce : '')))));
    }
    function cereMateria(zi, seturi, cap) {
      ASTEPT = { zi };
      const k = zilePana(new Date(), zi), cand = k === 0 ? 'azi' : k === 1 ? 'mâine' : 'pe ' + zi.getDate() + ' ' + LUNI[zi.getMonth()], l = lucrate(seturi), caps = [...new Set(l.map(s => s.cap).filter(Boolean))].slice(-3);
      const din = caps.map(c => c.replace(/ · .*$/, '')).concat((l.length ? l.slice(-5) : seturi.slice(0, 5)).map(s => s.nume));
      return da(cardul(h('p', {}, (cap || '') + 'Din ce e ' + TESTUL + '? Scrie lecția sau capitolul ori alege:'), ...din.map(d => intreaba('Am ' + TEST + ' ' + cand + ' la ' + d)), l.length > 1 ? intreaba('Am ' + TEST + ' ' + cand + ' din tot') : null));
    }

    // ---------- Evaluarea Națională: planul pe săptămâni și simulările ----------
    const idEv = () => app() + '-ev', cheieSim = () => 'sim-acum:' + app(), saptamani = n => plural(n, 'săptămână', 'săptămâni');
    const planNou = t => ({ t, n: NUME_EV, s: [], c: cheia(new Date()), a: cheia(new Date()), p: imparteEvaluarea(new Date(), dinCheie(t), EV.minute) });
    const ziEv = () => EV && EV.zi >= cheia(miez(new Date())) ? EV.zi : null; // null = proba a trecut și nu știm data următoare
    function planulEv() {
      if (!EV) return null;
      const p = planul(idEv()); if (!p) return null;
      if (!ziEv()) { salveaza(idEv(), null); return null; }
      if (p.t === EV.zi) return p;
      const nou = planNou(EV.zi); salveaza(idEv(), nou); return nou; // data s-a schimbat
    }
    const descrieEv = x => x.f === 'sim' ? 'simulare de ' + plural(x.m, 'minut', 'minute') : x.f === 'recap' ? 'câteva întrebări ușoare, apoi proba' : 'greșelile și întrebări din ce ai lucrat';
    // lecțiile din simulare: cele lucrate; dacă sunt prea puține, toate
    function lectiiSim(n) {
      const toate = seturile().filter(s => (s.intrebari() || []).length), v = lucrate(toate, Infinity);
      return v.length >= 3 && v.reduce((t, s) => t + s.intrebari().length, 0) >= n ? { l: v, lucrate: true } : { l: toate, lucrate: false };
    }
    function intrebariSim(n) {
      return amestecDin(lectiiSim(n).l, n);
    }
    // n întrebări, pe rând din fiecare lecție, fără dubluri; cuCarduri = și întrebările deschise
    function amestecDin(l, n, cuCarduri) {
      const rest = amesteca(l).map(s => amesteca(s.intrebari().filter(q => cuCarduri || q.type !== 'card')).map(q => Object.assign({}, q, { lectia: s.nume }))), luate = new Set(), out = [];
      while (out.length < n && rest.some(x => x.length)) for (const x of rest) if (x.length && out.length < n) { const q = x.pop(), k = cheieQ({ q }); if (!luate.has(k)) { luate.add(k); out.push(q); } }
      return amesteca(out);
    }
    const nota = x => x.toFixed(2).replace('.', ',');
    // o fereastră peste toată pagina (simularea, fișa): Tab rămâne în ea, Escape o închide; o = { cap: butoane, clasa, iesi: () => rămâne? }
    let FEREASTRA = null;
    function fereastra(eticheta, titlu, corp, o = {}) {
      if (R.close) R.close();
      if (FEREASTRA) FEREASTRA();
      const inainte = root.document.activeElement;
      const inchide = () => { FEREASTRA = null; root.document.removeEventListener('keydown', tasta, true); fond.remove(); if (o.laInchidere) o.laInchidere(); if (inainte && inainte.isConnected && inainte.focus) inainte.focus({ preventScroll: true }); };
      const iesi = () => { if (!o.iesi || o.iesi()) inchide(); };
      const tasta = e => { if (e.key === 'Escape') { e.preventDefault(); iesi(); return; }
        if (e.key !== 'Tab') return;
        const b = [...fond.querySelectorAll('button,input,select')].filter(x => !x.disabled), prim = b[0], ultim = b[b.length - 1], a = root.document.activeElement;
        if (e.shiftKey ? a === prim || !fond.contains(a) : a === ultim || !fond.contains(a)) { e.preventDefault(); (e.shiftKey ? ultim : prim).focus(); } };
      const x = h('button', { type: 'button', 'aria-label': 'Închide', onclick: iesi }, '✕');
      const fond = h('div', { class: 'rb-sim' + (o.clasa ? ' ' + o.clasa : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': eticheta }, h('div', { class: 'rb-sim-cap' }, h('h2', {}, titlu), ...(o.cap || []), x), corp);
      root.document.addEventListener('keydown', tasta, true);
      root.document.body.append(fond); FEREASTRA = inchide;
      return { inchide, x };
    }
    function simulare(minute, continua) {
      const items = continua ? continua.items : intrebariSim(Math.round(minute / MIN_INTREBARE)); if (!items.length) return;
      const corp = h('div', { class: 'rb-sim-corp rb-joc' });
      let terminat = false;
      const { inchide, x } = fereastra('Simulare', '📝 Simulare · ' + EV.proba, corp, { iesi: () => terminat || root.confirm('Ieși din simulare? Răspunsurile rămân, dar timpul merge mai departe. O continui de la robotel: „' + NUME_EV + '”.') });
      root.Exercitii.ruleaza(corp, items, Object.assign({}, optiuni(), { mod: 'test', pastreaza: cheieSim(), minute, continua, dinNou: null, laFinal: r => {
        terminat = true;
        const inaintea = simulari(app()).pop(); noteazaSimularea(app(), { z: cheia(new Date()), m: minute, ok: r.right, n: r.total, nota: r.nota });
        const p = planulEv(), pas = p && pasulEvaluarii(p); if (pas && pas.f === 'sim' && minute >= pas.m) gata(p, pas, idEv());
        corp.append(...dupaSimulare(r, inaintea, inchide));
      } }));
      x.focus();
    }
    // sub corectare: față de data trecută și lecțiile de repetat, cele cu mai multe greșeli întâi
    function dupaSimulare(r, inaintea, inchide) {
      const pe = new Map(); r.missed.forEach(q => { if (q.lectia) pe.set(q.lectia, (pe.get(q.lectia) || 0) + 1); });
      const greu = [...pe].sort((a, b) => b[1] - a[1]).slice(0, 4), seturi = seturile();
      const dif = inaintea ? r.nota - inaintea.nota : 0;
      return [
        inaintea ? h('p', {}, 'Data trecută, ' + candE(inaintea.z).replace(/^\S+, /, '') + ', ai luat ' + nota(inaintea.nota) + (Math.abs(dif) < .005 ? '. La fel ca acum.' : dif > 0 ? '. Acum ai cu ' + nota(dif) + ' mai mult.' : '. Întrebările sunt altele de fiecare dată, așa că nota mai și scade.')) : null,
        greu.length ? h('div', {}, h('h3', {}, 'De repetat întâi'), ...greu.map(([nume, k]) => {
          const s = seturi.find(y => y.nume === nume), mergi = s && (s.lectie || s.mergi);
          return h('p', {}, nume + ': ' + plural(k, 'greșeală', 'greșeli') + ' ', mergi ? h('button', { type: 'button', class: 'btn sec', onclick: () => { inchide(); mergi(); } }, '📖 Deschide') : null);
        }), h('p', {}, 'Întrebările greșite revin singure la „Întreabă-mă tu”.')) : null,
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: inchide }, 'Închide')),
      ].filter(Boolean);
    }
    function evaluarea(q) {
      const n = norm(q), altfel = /evaluar/.test(n) ? () => plan(q) : () => null;
      if (!EV || !merge() || !root.Exercitii.ruleaza) return altfel();
      const t = laTest(); if (t) return t;
      const zi = ziEv(), out = [];
      let p = planulEv();
      if (/\b(sterge|renunt\w*|anuleaza|opreste|nu mai vreau)\b/.test(n)) { salveaza(idEv(), null); return da(cardul(h('p', {}, p ? 'Am șters planul pentru ' + NUME_EV + '.' : 'Nu ai un plan pentru ' + NUME_EV + '.'))); }
      if (!p && zi && /\bplan/.test(n)) {
        p = planNou(zi); salveaza(idEv(), p);
        if (!planul(idEv())) return da(cardul(h('p', {}, 'Browserul nu mă lasă să păstrez planul. Deschide aplicația într-o fereastră obișnuită, nu privată.')));
        out.push(cardul(h('p', {}, 'Am făcut planul. E puțin pe săptămână, iar eu îți amintesc.')));
      }
      if (zi) {
        const D = zilePana(new Date(), dinCheie(zi)), s = Math.floor(D / 7);
        out.push(cardul(h('b', {}, NUME_EV + ' · ' + EV.proba), h('p', {}, mare(dinCheie(zi).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + (D === 0 ? ', azi. Succes!' : D < 14 ? '. Mai ' + (D === 1 ? 'e 1 zi.' : 'sunt ' + plural(D, 'zi', 'zile') + '.') : '. Mai sunt ' + saptamani(s) + '.') + ' Proba ține ' + EV.minute + ' de minute.'),
          EV.proiect ? h('p', { class: 'helper-kind' }, 'Data e din proiectul ministerului și se poate schimba. Întreabă și la școală.') : null));
      } else out.push(cardul(h('b', {}, NUME_EV + ' · ' + EV.proba), h('p', {}, 'Nu știu încă data următoare. Simulările merg oricând.')));
      const acum = root.Exercitii.inceput(cheieSim());
      if (acum) out.push(cardul(h('p', {}, acum.pana > Date.now() ? 'Ai o simulare începută.' : 'Ai o simulare începută, iar timpul ei s-a terminat.'), faAici(acum.pana > Date.now() ? '▶ Continuă simularea' : '✓ Vezi corectarea', () => simulare(acum.items.length * MIN_INTREBARE, acum))));
      if (p) {
        const azi = cheia(miez(new Date())), pas = pasulEvaluarii(p), urm = p.p.filter(x => x.z > azi), facute = p.p.filter(x => x.ok).length;
        const arata = (pas ? [pas] : []).concat(urm), ascunse = arata.length - 4;
        out.push(cardul(fel('Planul tău' + (facute ? ' · ' + facute + (facute === 1 ? ' pas făcut' : ' pași făcuți') : '')), h('ul', { class: 'rb-zile' }, arata.slice(0, 4).map(x => h('li', { class: x === pas ? 'azi' : '' }, (x === pas && x.f !== 'recap' ? 'Săptămâna aceasta' : mare(candE(x.z))) + ': ' + descrieEv(x)))),
          ascunse > 0 ? h('p', { class: 'helper-kind' }, 'și încă ' + plural(ascunse, 'pas', 'pași') + ' până la probă') : null,
          pas ? (pas.f === 'sim' ? faAici('📝 Simulare de ' + plural(pas.m, 'minut', 'minute'), () => simulare(pas.m)) : faAici('✏️ Pune-mi întrebări', () => { const r = saptamana(p, pas); if (r) U.say(null, r.noduri); })) : h('p', {}, 'Pentru săptămâna aceasta e gata.'),
          pas ? faAici('✓ Am făcut deja', () => { gata(p, pas, idEv()); U.say(null, evaluarea('').noduri); }) : null));
      }
      const intregi = Math.round(EV.minute / MIN_INTREBARE), L = lectiiSim(intregi), f = simulari(app());
      out.push(cardul(fel('Simulare cu ceas'), h('p', {}, (L.lucrate ? 'Întrebări amestecate din ' + plural(L.l.length, 'lecția lucrată', 'lecții lucrate') : 'Întrebări amestecate din toată aplicația') + ', fără indicii. ' + (L.lucrate ? '' : 'Unele pot fi din lecții pe care nu le-ai făcut încă. ') + 'Sunt din aplicație, nu subiecte oficiale.'),
        f.length ? h('p', {}, 'Notele tale: ' + f.slice(-4).map(x => nota(x.nota) + ' (' + dinCheie(x.z).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' }).replace('.', '') + ')').join(', ') + '.') : null,
        ...(acum ? [] : [SCURTA, EV.minute].map(m => faAici('⏱ ' + m + ' de minute', () => simulare(m)))),
        faAici('🖨️ Pe hârtie', () => deschideFisa(L.l, intregi, NUME_EV + ' · ' + EV.proba))));
      out.push(h('div', {}, !p && zi ? intreaba('Fă-mi un plan pentru ' + NUME_EV) : null, p ? intreaba('Șterge planul pentru ' + NUME_EV) : null));
      return da(...out);
    }
    function saptamana(p, pas) {
      const seturi = seturile(), toate = seturi.flatMap(s => s.intrebari() || []), max = pas.f === 'recap' ? 5 : NUMAR_LECTIE, v = pas.f === 'recap' ? [] : vechi(4, toate), l = v.concat(noi(max - v.length, seturi, v.map(cheieQ)));
      return l.length ? incepe({ l, titlu: 'Plan', plan: NUME_EV, laFinal: () => gata(p, pas, idEv()) }) : null;
    }

    // ---------- „Găsește greșeala” ----------
    /* Trei runde. Runda = câteva rânduri rezolvate, dintre care unul greșit: elevul îl găsește, apoi răspunde el corect.
       Rândurile vin din întrebările aplicației (o clasificare, o potrivire sau trei întrebări din aceeași lecție) și, la matematică, din Calcul.greseli.
       Răspunsul greșit e unul posibil: întâi cel pe care elevul l-a dat chiar el, altfel o altă variantă sau un număr apropiat. */
    const GASESTE = 'Găsește greșeala', RUNDE = 3;
    const T = () => root.Exercitii, textCurat = s => simplu(optiuni().plain ? optiuni().plain(s) : s);
    let POATE = null; // aplicația are întrebări din care se poate face jocul (interviul are doar întrebări deschise)
    const poateGresi = () => !!cfg.gaseste || (POATE != null ? POATE : (POATE = merge() && seturile().some(s => (s.intrebari() || []).some(q => q.type !== 'card' && (q.type !== 'fill' || altNumar(q))))));
    // „15 cm” → „12 cm”: rezultatul altei operații cu numerele din enunț, semnul schimbat sau un număr vecin
    function altNumar(q) {
      const s = textCurat(q.show || (q.answers || [])[0]), n = numar(s); if (!n || n.fr) return null;
      const e = (textCurat(q.q).match(/\d+(?:[.,]\d+)?/g) || []).map(x => parseFloat(x.replace(',', '.'))), [x, y] = e, v = n.v;
      const alte = (v < 0 ? [-v] : []).concat(e.length === 2 ? amesteca([x + y, Math.abs(x - y), x * y, x / y]) : [], Number.isInteger(v) ? amesteca(Math.abs(v) > 9 ? [v + 10, v - 1, v + 1] : [v + 1, v + 2]) : [v * 10]);
      for (const a of alte) {
        if (!isFinite(a) || a === 0 || egale(a, v) || Math.abs(a * 100 - Math.round(a * 100)) > 1e-9) continue;
        const t = s.replace(/[+-]?\d+(?:[.,]\d+)?/, String(+a.toFixed(2)).replace('.', ',')).replace(/-/g, /−/.test(q.show || q.answers[0]) ? '−' : '-');
        if (!T().corect(q, t, optiuni().acelasiRaspuns)) return t;
      }
      return null;
    }
    // { rand: cum se arată răspunsul greșit, i: indicele variantei } sau null
    function gresitul(q, ale) {
      const al = ale.get(textul(q.q) + '|' + textul(T().solutie(q)));
      if (q.type === 'fill') { const t = al && al !== '—' && !T().corect(q, al, optiuni().acelasiRaspuns) ? al : altNumar(q); return t ? { rand: t } : null; }
      if (q.type && q.type !== 'mcq') return null;
      const o = q.options.map((x, i) => i).filter(i => i !== q.answer && textul(q.options[i]) !== textul(q.options[q.answer])); if (!o.length) return null;
      const i = al ? o.find(k => textul(q.options[k]) === textul(al)) : null, k = i != null ? i : amesteca(o)[0];
      return { rand: { d: (q.optionsM || q.options)[k] }, i: k };
    }
    const alegeDin = (q, titlu, optiuni, bun) => ({ type: 'mcq', q: titlu, options: optiuni, answer: optiuni.indexOf(bun), why: q.why, whyM: q.whyM, faraStat: true });
    function rundaDin(set, luate, ale) {
      const figura = q => { try { const f = optiuni().figura; return !!(f && f(q)); } catch (e) { return true; } };
      const l = amesteca(set.intrebari() || []).slice(0, 60).filter(q => q.type !== 'card' && !luate.has(textul(q.q) + T().solutie(q)) && textCurat(q.qM || q.q).length <= 180 && !figura(q)), forme = [];
      const cl = l.find(q => q.type === 'classify' && q.items.length > 2 && q.categories.length > 1), po = l.find(q => q.type === 'match' && new Set(q.pairs.map(p => p[1])).size === q.pairs.length && q.pairs.length > 3);
      if (cl) forme.push(() => {
        const r = amesteca(cl.items.map((x, k) => k)).slice(0, 4), rau = Math.random() * r.length | 0, x = cl.items[r[rau]], alt = amesteca(cl.categories.filter((c, k) => k !== x.c))[0];
        return { q: cl, cap: { d: cl.qM || cl.q }, rau, randuri: r.map((k, i) => [{ d: (cl.itemsM || [])[k] || cl.items[k].t }, ' → ', { d: i === rau ? alt : cl.categories[cl.items[k].c] }]),
          corect: [{ d: (cl.itemsM || [])[r[rau]] || x.t }, ' → ', { d: cl.categories[x.c] }], refa: cl.categories.length > 2 ? alegeDin(cl, cl.q + ' Unde se potrivește „' + x.t + '”?', cl.categories.filter(c => c !== alt), cl.categories[x.c]) : null };
      });
      if (po) forme.push(() => { // perechea greșită ia explicația uneia care nu se vede, ca să nu apară de două ori
        const r = amesteca(po.pairs.map((x, k) => k)), v = r.slice(0, 3), alt = po.pairs[r[3]][1], rau = Math.random() * 3 | 0, p = po.pairs[v[rau]], st = k => (po.leftM || [])[k] || po.pairs[k][0];
        return { q: po, cap: { d: po.qM || po.q }, rau, randuri: v.map((k, i) => [{ d: st(k) }, ' → ', { d: i === rau ? alt : po.pairs[k][1] }]), corect: [{ d: st(v[rau]) }, ' → ', { d: p[1] }],
          refa: alegeDin(po, po.q + ' Ce se potrivește cu „' + p[0] + '”?', v.filter(k => k !== v[rau]).map(k => po.pairs[k][1]).concat(p[1]), p[1]) };
      });
      let g = null; const q = l.find(y => (g = gresitul(y, ale)));
      const vazute = new Set(q ? [textul(q.q)] : []), bune = q ? l.filter(y => { const k = textul(y.q); if (y === q || !/^(mcq|fill|tf)$/.test(y.type || 'mcq') || textCurat(T().solutie(y)).length > 90 || vazute.has(k)) return false; vazute.add(k); return true; }).slice(0, 2) : [];
      if (bune.length === 2) forme.push(() => {
        const rau = Math.random() * 3 | 0, r = bune.slice(); r.splice(rau, 0, q);
        const raspuns = y => (y.type || 'mcq') === 'mcq' ? { d: (y.optionsM || y.options)[y.answer] } : { d: T().solutie(y) };
        const fara = x => x.filter((o, k) => k !== g.i);
        return { q, cap: 'Un elev a răspuns la trei întrebări. La una a greșit.', rau, randuri: r.map((y, i) => [h('span', { class: 'rb-rand' }, deseneaza(y.qM || y.q)), h('b', {}, '→ ', ...bucati([i === rau ? g.rand : raspuns(y)]))]), corect: [raspuns(q)],
          refa: q.type === 'fill' ? q : q.options.length > 2 ? Object.assign({}, q, { options: fara(q.options), answer: q.answer - (g.i < q.answer ? 1 : 0) }, q.optionsM ? { optionsM: fara(q.optionsM) } : {}) : null };
      });
      if (!forme.length) return null;
      const f = amesteca(forme)[0](); luate.add(textul(f.q.q) + T().solutie(f.q)); return f;
    }
    const bucati = l => l.map(x => x && x.d != null ? deseneaza(x.d) : x);
    function rundeDe(seturi, ce) {
      const r = rezumat(), f = s => String(s || '').replace(/\*\*/g, ''), ale = new Map((r ? r.deReluat : []).filter(g => g.a).map(g => [norm(f(g.q)) + '|' + norm(f(g.c)), f(g.a)]));
      const luate = new Set(), out = [], rad = ce ? norm(ce).split(' ').filter(w => w.length > 2 && !R.stop.has(w)).map(w => R.stem(w)) : null;
      const calc = cfg.greseliCalcul && root.Calcul ? amesteca((root.Calcul.greseli || []).filter(x => !rad || (rad.length && rad.every(w => (' ' + norm(x.tema)).includes(' ' + w))))) : [];
      if (calc.length) { const c = calc[0].fa(Math.random); out.push({ cap: c.cerinta, rau: c.rau, randuri: c.pasi.map(p => [p]), refa: { type: 'fill', q: c.cerinta + (/[.?]$/.test(c.cerinta) ? '' : '.') + ' Scrie rezultatul corect.', answers: c.raspuns, why: c.deCe, faraStat: true, simplu: true } }); }
      const l = amesteca(seturi); for (let i = 0; i < 12 && l.length && out.length < RUNDE; i++) { const x = rundaDin(l[i % l.length], luate, ale); if (x) out.push(x); }
      return amesteca(out);
    }
    function gaseste(ce) {
      if (cfg.gaseste) return da(cardul(h('p', {}, cfg.gaseste.text), actiune(cfg.gaseste.buton, cfg.gaseste.mergi)));
      if (!merge() || !poateGresi()) return null;
      const t = laTest(); if (t) return t;
      const toate = seturile().filter(s => (s.intrebari() || []).length); let l;
      if (ce) { l = potrivite(ce, toate).map(x => x.set); if (!l.length) return null; } else { l = lucrate(toate, Infinity); if (!l.length) l = toate.slice(0, 5); }
      const r = rundeDe(l, ce); if (!r.length) return da(cardul(h('p', {}, 'Nu am destule întrebări pentru jocul acesta aici.'), intreaba('Întreabă-mă tu')));
      JOC = null; return da(...runda({ l: r, i: 0, prima: 0, ce }));
    }
    function runda(j) {
      if (j.i >= j.l.length) {
        const n = j.l.length; U.react(j.prima === n ? 'happy' : 'ok');
        return [cardul(h('b', {}, j.prima === n ? 'Le-ai găsit pe toate din prima!' : 'Ai găsit ' + j.prima + ' din ' + n + ' din prima.'), h('p', {}, 'Când îți verifici tema, caută la fel: rând cu rând, ca și cum ar fi a altcuiva.'),
          intreaba(j.ce ? GASESTE + ' la ' + j.ce : GASESTE), intreaba('Întreabă-mă tu'))];
      }
      const x = j.l[j.i], sub = h('div', { class: 'rb-joc' }), stare = h('p', { role: 'status', class: 'helper-kind' }, 'Apasă rândul greșit.');
      const mai = h('button', { type: 'button', class: 'btn rb-act', onclick: () => { j.i++; U.say(null, runda(j)); } }, j.i === j.l.length - 1 ? 'Vezi rezultatul' : 'Următoarea →');
      const arata = n => setTimeout(() => { if (n.isConnected && n.scrollIntoView) n.scrollIntoView({ block: 'nearest' }); }, 0);
      let gresite = 0;
      const b = x.randuri.map((r, i) => h('button', { type: 'button', class: 'opt', onclick: () => {
        if (i !== x.rau) { gresite++; b[i].disabled = true; b[i].classList.add('ok'); stare.textContent = 'Rândul acesta e corect. Mai caută.'; return; }
        b.forEach(y => { y.disabled = true; }); b[i].classList.add('bad'); if (!gresite) j.prima++;
        stare.textContent = gresite ? 'Aici era greșeala.' : '✓ Da, aici e greșeala!'; U.react('happy');
        if (!x.refa) { sub.append(cardul(h('p', {}, h('b', {}, 'Corect: '), ...bucati(x.corect)), x.q.why ? h('p', {}, deseneaza(x.q.whyM || x.q.why)) : null, mai)); arata(sub); return; }
        mai.hidden = true;
        const o = x.refa.simplu ? {} : x.refa.faraStat ? { rich: optiuni().rich, plain: optiuni().plain } : optiuni();
        Object.keys(o).forEach(k => o[k] === undefined && delete o[k]);
        sub.append(h('div', { class: 'helper-card' }, fel('Acum corectează-l'), ...T().intrebare(x.refa, Object.assign({}, o, { dupaFb: () => { mai.hidden = false; arata(mai); } })), h('div', { class: 'row' }, mai))); arata(sub);
      } }, ...bucati(r)));
      return [h('div', { class: 'helper-card rb-joc' }, fel(GASESTE + ' · ' + (j.i + 1) + ' din ' + j.l.length), h('p', {}, h('b', {}, ...bucati([x.cap]))), ...b, stare), sub];
    }

    // ---------- fișa de tipărit ----------
    const LITERE = 'abcdefghijklmnopqrstuvwxyz';
    function fisa(ce) {
      if (!merge()) return null;
      const toate = seturile().filter(s => (s.intrebari() || []).length); let l, din;
      if (ce) { l = potrivite(ce, toate).map(x => x.set); if (!l.length) return null; din = l.length === 1 ? l[0].nume : mare(ce); }
      else { const v = lucrate(toate, Infinity); l = v.length ? v : toate; din = v.length ? 'din ce ai lucrat' : 'din toată aplicația'; }
      if (!l.length) return null;
      const n = l.reduce((k, s) => k + s.intrebari().length, 0), cate = [10, 20].filter(k => k <= n);
      return da(cardul(fel('Fișă de tipărit · ' + din), h('p', {}, 'Întrebările pe o foaie, răspunsurile pe alta.' + (ce ? '' : ' Vrei o anumită lecție? Scrie „fișă la” și numele ei.')),
        ...(cate.length ? cate : [n]).map(k => faAici('🖨️ ' + deIntrebari(k), () => deschideFisa(l, k, ce ? din : '')))));
    }
    function deschideFisa(l, n, titlu) {
      const corp = h('div', { class: 'rb-foi' }), html = root.document.documentElement;
      const umple = () => corp.replaceChildren(...foile(amestecDin(l, n, true), titlu));
      const lat = (t, f) => h('button', { type: 'button', class: 'rb-lat', onclick: f }, t);
      umple(); html.classList.add('rb-tipar');
      const f = fereastra('Fișă de tipărit', 'Fișă', corp, { clasa: 'rb-fisa', cap: [lat('↻ Altele', umple), lat('🖨️ Tipărește', () => { try { root.print(); } catch (e) { /* fără tipărire */ } })], laInchidere: () => html.classList.remove('rb-tipar') });
      f.x.focus();
    }
    function foile(items, titlu) {
      const o = optiuni(), rich = s => o.rich ? o.rich(s) : root.document.createTextNode(String(s)), linii = k => Array.from({ length: k }, () => h('span', { class: 'rb-linie' })), scurt = () => h('span', { class: 'rb-scurt' });
      const r = items.map(q => { // [ce se vede sub întrebare, răspunsul]
        const tip = q.type || (q.options ? 'mcq' : 'fill');
        if (tip === 'mcq') { const v = amesteca(q.options.map((x, k) => k)), m = q.optionsM || q.options; return [h('ol', {}, ...v.map(k => h('li', {}, rich(m[k])))), [LITERE[v.indexOf(q.answer)] + ') ', rich(m[q.answer])]]; }
        if (tip === 'tf') return [h('div', {}, '☐ Adevărat\u00a0\u00a0\u00a0 ☐ Fals'), [q.answer ? 'Adevărat' : 'Fals']];
        if (tip === 'match') {
          const v = amesteca(q.pairs.map((x, k) => k));
          return [h('div', { class: 'rb-doua' }, h('div', {}, ...q.pairs.map((p, k) => h('div', {}, '____ ', rich(q.leftM ? q.leftM[k] : p[0])))), h('div', {}, ...v.map((k, i) => h('div', {}, LITERE[i] + ') ', rich(q.pairs[k][1]))))),
            q.pairs.map((p, k) => h('div', {}, LITERE[v.indexOf(k)] + ') ', rich(p[0]), ' → ', rich(p[1])))];
        }
        if (tip === 'classify') return [h('div', {}, h('small', {}, 'Grupe: ', ...q.categories.flatMap((c, k) => [k ? ' · ' : '', rich(c)])), ...q.items.map((x, k) => h('div', {}, rich(q.itemsM ? q.itemsM[k] : x.t), ' ', scurt()))),
          q.categories.map((c, k) => { const e = q.items.map((x, i) => x.c === k ? i : -1).filter(i => i >= 0); return e.length ? h('div', {}, h('b', {}, rich(c)), ': ', ...e.flatMap((i, z) => [z ? ', ' : '', rich(q.itemsM ? q.itemsM[i] : q.items[i].t)])) : null; }).filter(Boolean)];
        if (tip === 'card') return [h('div', {}, ...linii(4)), [q.arata ? q.arata() : rich(q.a)]];
        return [h('div', {}, q.hint ? h('small', {}, q.hint) : null, ...(/_{3}/.test(q.qM || q.q) ? [] : linii(1))), [rich(T().solutie(q))]];
      });
      const fig = q => { try { return o.figura ? o.figura(q) : null; } catch (e) { return null; } };
      const cap = t => h('h3', {}, t + (titlu ? ' · ' + titlu : ''));
      return [h('div', { class: 'rb-foaie' }, cap('Fișă de lucru'), h('p', { class: 'rb-nume' }, h('span', {}, 'Nume: ', scurt()), h('span', {}, 'Data: ', scurt())), h('ol', {}, ...items.map((q, i) => h('li', {}, rich(q.qM || q.q), fig(q), r[i][0])))),
        h('div', { class: 'rb-foaie' }, cap('Răspunsuri'), h('ol', {}, ...items.map((q, i) => h('li', {}, ...r[i][1], q.why ? h('small', {}, rich(q.whyM || q.why)) : null))))];
    }

    // ---------- ce cheamă robotelul ----------
    return {
      greseala,
      // elevul completează ce lipsea („vineri”, „fracții”); o întrebare nouă („ce e un epitet”) nu e materia testului; altfel null
      asteapta(q) {
        if (!ASTEPT) return null;
        const cuv = norm(q).split(' ').length, altceva = /\?\s*$/.test(String(q)) || /^(ce|cum|care|cat|cata|cate|cati|cand|unde|cine|de ce|diferenta|compara|explica|calculeaza|transforma)\b/.test(norm(q));
        if (!altceva && cuv <= 5 && (ASTEPT.zi ? true : !!citesteZi(q, new Date()).zi)) return 'plan';
        ASTEPT = null; return null;
      },
      // null = nu e pentru antrenor
      raspunde(ce, q, despre) {
        if (ce !== 'plan') ASTEPT = null;
        if (ce === 'plan') return plan(q);
        if (ce === 'evaluare') return evaluarea(q);
        if (ce === 'gaseste') return gaseste(despre);
        if (ce === 'fisa') return fisa(despre);
        if (ce === 'rezumat') return rezumatul(despre);
        if (ce === 'greseala') return ultimaGreseala();
        if (ce === 'intreaba' && merge()) return /^continua/.test(norm(q)) && inJoc() ? da(...jocul()) : intreabaMa(despre);
        return null;
      },
      inJoc,
      pasi() { // pentru „Ce fac acum?”: ce are de făcut azi din plan
        const p = merge() && planul(app()), pas = p && deFacut(p);
        const e = merge() && planulEv(), pe = e && pasulEvaluarii(e), vezi = q => () => { U.open(); U.ask(q); };
        return (pas ? [{ rang: 1.5, text: anunt(p, null, TEST) + ' Urmează: ' + descrie(p, pas) + '.', buton: '📅 Vezi planul', mergi: vezi('Planul meu') }] : [])
          .concat(pe ? [{ rang: 2.5, text: 'Pentru ' + NUME_EV + ', săptămâna aceasta: ' + descrieEv(pe) + '.', buton: '📅 ' + NUME_EV, mergi: vezi(NUME_EV) }] : []);
      },
      sugestii: () => merge() ? ['Întreabă-mă tu', planul(app()) ? 'Planul meu' : 'Am un ' + TEST].concat(EV ? NUME_EV : [], poateGresi() ? GASESTE : [], 'Fișă de tipărit') : [],
      // o dată pe zi, la deschiderea aplicației: { text, buton, intreaba? } sau null; planul pentru evaluare, o dată la fiecare pas
      amintire() {
        const x = this.amintirePlan(); if (x || !merge()) return x;
        const e = planulEv(), pas = e && pasulEvaluarii(e); if (!pas || e.a >= pas.z) return null;
        e.a = cheia(miez(new Date())); salveaza(idEv(), e);
        return { text: pas.f === 'recap' ? 'Azi e ' + NUME_EV + '. Succes!' : 'Pentru ' + NUME_EV + ', săptămâna aceasta: ' + descrieEv(pas) + '.', buton: 'Hai să vedem', intreaba: NUME_EV };
      },
      amintirePlan() {
        const p = merge() && planul(app()); if (!p) return null;
        const azi = cheia(miez(new Date()));
        if (p.t < azi && zilePana(dinCheie(p.t), new Date()) > 14) { salveaza(app(), null); return null; } // test de mult trecut
        const pas = deFacut(p); if (p.a === azi || (p.t >= azi && !pas)) return null;
        p.a = azi; salveaza(app(), p);
        const r = rezumat(), k = r ? r.scadente.length : 0;
        return p.t < azi ? { text: 'Ai avut ' + TEST + (p.n ? ' la „' + p.n + '”' : '') + '. Cum a fost?', buton: 'Îți spun' }
          : { text: anunt(p, null, TEST) + (p.t === azi ? ' Recapitulăm puțin?' : ' Azi ai: ' + (pas.f === 'proba' && k ? plural(k, 'greșeală de repetat', 'greșeli de repetat') + ' și un test de probă' : descrie(p, pas)) + '.'), buton: 'Hai să vedem' };
      },
    };
  }

  const API = { v: 1, EVALUARI, imparteEvaluarea, pasulEvaluarii, simulari, diferenta, compara, citestePlan, imparte, deFacut, planul, planuri, candE, leaga };
  if (typeof window !== 'undefined') window.Antrenor = API;
  if (typeof module === 'object' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
