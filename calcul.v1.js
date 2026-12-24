/*
 * Calculele robotelului: „cât face 3/4 + 1/2”, „20% din 50”, „transformă 3 km în m”, cu pașii arătați.
 * Se încarcă înainte de robotel.v2.js, doar unde se socotește:
 *   <script src="https://talantul-in-negot.github.io/shared/calcul.v1.js?v=1"></script>
 *
 *   Calcul.raspunde(text) → { cerere, pasi: [text], rezultat, numere: [text], final: [text] } sau null (textul nu e un calcul)
 *
 * Doar logică pură (merge și în node). Numerele sunt fracții exacte (BigInt): 0,1 + 0,2 = 0,3, iar 1/3 rămâne 1/3.
 * Ce nu înțelege până la capăt lasă pe seama aplicației: mai bine niciun rezultat decât unul greșit.
 */
(function (root) {
  'use strict';
  if (typeof BigInt === 'undefined') { root.Calcul = { v: 1, raspunde: () => null }; return; } // browser foarte vechi
  const B = BigInt, ZERO = B(0), UNU = B(1), ZECE = B(10);
  const abs = a => a < ZERO ? -a : a;
  const cmmdc = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };

  // ---------- fracții ----------
  const fr = (n, d) => { n = B(n); d = d == null ? UNU : B(d); if (d < ZERO) { n = -n; d = -d; } const g = cmmdc(n, d) || UNU; return { n: n / g, d: d / g }; };
  const OP = {
    '+': (a, b) => fr(a.n * b.d + b.n * a.d, a.d * b.d), '-': (a, b) => fr(a.n * b.d - b.n * a.d, a.d * b.d),
    '·': (a, b) => fr(a.n * b.n, a.d * b.d), ':': (a, b) => fr(a.n * b.d, a.d * b.n),
    '^': (a, b) => { const e = b.n < ZERO ? -b.n : b.n, r = fr(a.n ** e, a.d ** e); return b.n < ZERO ? fr(r.d, r.n) : r; },
  };
  // „2,5” → 5/2; „1.000” și „1 000” = o mie
  const dinText = s => { s = s.replace(/[.\s](?=\d{3}(\D|$))/g, '').replace('.', ','); const [a, b = ''] = s.split(','); return fr(B(a + b), ZECE ** B(b.length)); };
  const mii = s => s.length > 4 ? s.replace(/\B(?=(\d{3})+$)/g, ' ') : s;
  // scrierea zecimală, dacă se termină (cel mult 8 zecimale); altfel null
  function zecimal(x) {
    let d = x.d, k = 0; while (d % ZECE === ZERO) { d /= ZECE; k++; }
    let doi = 0, cinci = 0; while (d % B(2) === ZERO) { d /= B(2); doi++; } while (d % B(5) === ZERO) { d /= B(5); cinci++; }
    k += Math.max(doi, cinci); if (d !== UNU || k > 8) return null;
    const t = String(abs(x.n) * ZECE ** B(k) / x.d).padStart(k + 1, '0'), z = t.slice(t.length - k);
    return (x.n < ZERO ? '-' : '') + mii(t.slice(0, t.length - k)) + (k ? ',' + z : '');
  }
  const catFr = x => x.d === UNU ? (x.n < ZERO ? '-' : '') + mii(String(abs(x.n))) : x.n + '/' + x.d;
  const aprox = x => { const v = Number(x.n) / Number(x.d); return v.toFixed(2).replace('.', ','); };
  // stil: 'f' = calcul cu fracții (rămâne fracție), 'z' = cu zecimale sau întregi (zecimală, dacă se termină)
  const arata = (x, stil) => stil === 'z' ? zecimal(x) || catFr(x) : catFr(x);
  function rezultatul(x, stil) {
    if (x.d === UNU) return catFr(x);
    const z = zecimal(x), a = abs(x.n), mixt = a > x.d ? (x.n < ZERO ? '-' : '') + a / x.d + ' ' + a % x.d + '/' + x.d : null; // 5/4 = 1 1/4
    if (stil === 'z' && z) return z;
    return [catFr(x), mixt ? mixt + ' (număr mixt)' : null, z ? z : null].filter(Boolean).join(' = ') + (z ? '' : ' ≈ ' + aprox(x));
  }

  // ---------- citirea expresiei ----------
  const SUS = '⁰¹²³⁴⁵⁶⁷⁸⁹', NUM = '\\d{1,3}(?:[. ]\\d{3})+(?:,\\d+)?(?!\\d)|\\d+(?:[.,]\\d+)?';
  const faraSemne = s => [...String(s)].map(c => { const x = c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return x.length === 1 ? x : c; }).join('').toLowerCase();
  function semne(s) {
    return s.replace(new RegExp('[' + SUS + ']+', 'g'), x => '^' + [...x].map(c => SUS.indexOf(c)).join(''))
      .replace(/\b(?:o )?jumatate\b/g, '1/2').replace(/\btrei sferturi\b/g, '3/4').replace(/\b(?:un )?sfert\b/g, '1/4').replace(/\b(?:o )?treime\b/g, '1/3')
      .replace(/\b(?:ridicat )?la (?:puterea )?(?:a doua|patrat)\b/g, '^2').replace(/\b(?:ridicat )?la (?:puterea a treia|a treia|cub)\b/g, '^3').replace(/\b(?:ridicat )?la puterea(?: a)?\b/g, '^')
      .replace(/\b(?:inmultit|inmultita) cu\b|\bori\b/g, '·').replace(/\b(?:impartit|impartita) la\b/g, ':').replace(/\bsupra\b/g, '/').replace(/\b(?:plus|adunat cu)\b/g, '+').replace(/\bminus\b/g, '-')
      .replace(/(\d|\))\s*[x×*•∙⋅]\s*(?=[\d(\-])/g, '$1·').replace(/÷/g, ':').replace(/[–−]/g, '-').replace(/\s+/g, ' ').trim();
  }
  // textul → arbore; aruncă dacă nu e o expresie întreagă
  function citeste(s) {
    const re = new RegExp('(\\d+) (\\d+)/(\\d+)|(\\d+) ?/ ?(\\d+)(?! ?[/^,.]|\\d)|(' + NUM + ')|([-+·:/^()\\[\\]{}])|(\\s+)|(.)', 'g'), t = [];
    let m, fractii = false;
    while ((m = re.exec(s))) {
      if (m[9]) throw 0;
      if (m[8]) continue;
      if (m[1]) { if (m[3] === '0') throw 'zero'; fractii = true; t.push({ x: fr(B(m[1]) * B(m[3]) + B(m[2]), B(m[3])), cum: m[1] + ' ' + m[2] + '/' + m[3] }); }
      else if (m[4] && !(t.length && t[t.length - 1] === '^')) { if (/^0+$/.test(m[5])) throw 'zero'; fractii = true; t.push({ x: fr(B(m[4]), B(m[5])), cum: m[4] + '/' + m[5], sus: B(m[4]), jos: B(m[5]) }); }
      else if (m[4]) { re.lastIndex = m.index + m[4].length; t.push({ x: fr(B(m[4])), cum: m[4] }); }
      else if (m[6]) { if (/^0\d/.test(m[6]) || m[6].length > 14) throw 0; t.push({ x: dinText(m[6]), cum: m[6].replace(/[.](?=\d{3}(\D|$))/g, ' ').replace('.', ',') }); }
      else t.push(m[7].replace(/[[{]/, '(').replace(/[\]}]/, ')').replace('/', ':'));
    }
    let i = 0, ops = 0;
    const bin = (op, a, b) => { ops++; return { op, a, b }; };
    const atom = () => {
      const c = t[i++]; if (c == null) throw 0;
      if (c === '(') { const e = suma(); if (t[i++] !== ')') throw 0; return e.op ? Object.assign(e, { par: true }) : e; }
      if (typeof c === 'string') throw 0;
      return c;
    };
    const putere = () => { const a = atom(); if (t[i] !== '^') return a; i++; const minus = t[i] === '-' && ++i; const b = atom(); if (!b.x || b.x.d !== UNU || b.x.n > B(30)) throw 0; return bin('^', a, minus ? { x: fr(-b.x.n), cum: '-' + b.cum } : b); };
    const semn = () => { if (t[i] === '+' && i === 0) i++; if (t[i] !== '-') return putere(); i++; const e = putere(); return e.op ? bin('·', { x: fr(-1), cum: '-1', minus: true }, e) : { x: fr(-e.x.n, e.x.d), cum: '-' + e.cum }; };
    const produs = () => { let a = semn(); while (t[i] === '·' || t[i] === ':' || t[i] === '(') { const op = t[i] === '(' ? '·' : t[i++]; a = bin(op, a, semn()); } return a; };
    function suma() { let a = produs(); while (t[i] === '+' || t[i] === '-') { const op = t[i++]; a = bin(op, a, produs()); } return a; }
    const e = suma(); if (i < t.length || !ops || ops > 12) throw 0;
    return { e, fractii };
  }

  // ---------- socotirea, pas cu pas ----------
  const RANG = { '^': 3, '·': 2, ':': 2, '+': 1, '-': 1 };
  const NUME = { '^': 'puterea', '·': 'înmulțirea', ':': 'împărțirea', '+': 'adunarea', '-': 'scăderea' };
  const baza = a => !a.op && /[-/]/.test(a.cum) ? '(' + a.cum + ')' : scrie(a, true);
  const scrie = (e, prim) => e.op ? (e.par ? '(' : '') + (e.a.minus ? '-' + scrie(e.b, true) : (e.op === '^' ? baza(e.a) + '^' : scrie(e.a, true) + ' ' + e.op + ' ') + scrie(e.b)) + (e.par ? ')' : '') : !prim && e.cum[0] === '-' ? '(' + e.cum + ')' : e.cum;
  const frumos = s => s.replace(/\^\(?(-?\d+)\)?/g, (m, e) => [...e].map(c => c === '-' ? '⁻' : SUS[c]).join(''));
  // operația care se face acum: întâi parantezele cele mai din interior, apoi puterile, înmulțirile și împărțirile, la urmă adunările; de la stânga
  function urmatoarea(e, ad, l) {
    if (!e.op) return l;
    ad += e.par ? 1 : 0;
    if (!e.a.op && !e.b.op) l.push({ e, ad, r: RANG[e.op] });
    urmatoarea(e.a, ad, l); urmatoarea(e.b, ad, l);
    return l;
  }
  function explica(e, r, stil) {
    const { a, b, op } = e, txt = frumos(scrie(Object.assign({}, e, { par: false }), true)), eq = arata(r, stil);
    if (op === '^') { const k = Number(b.x.n); return k >= 2 && k <= 5 ? txt + ' = ' + Array(k).fill(baza(a)).join(' · ') + ' = ' + eq : txt + ' = ' + eq + (k === 0 ? ' (orice număr nenul la puterea 0 este 1)' : k < 0 ? ' (puterea negativă răstoarnă fracția)' : ''); }
    if (stil !== 'f' || (a.x.d === UNU && b.x.d === UNU && !a.jos && !b.jos)) return txt + ' = ' + eq;
    // fracțiile, ca la lecție: același numitor, numărător cu numărător, inversul; la urmă simplificarea
    const F = y => y.jos ? { n: y.x.n < ZERO ? -abs(y.sus) : y.sus, d: y.jos } : { n: y.x.n, d: y.x.d }, p = F(a), q = F(b), st = (n, d) => n + '/' + d;
    const pus = s => s[0] === '-' ? '(' + s + ')' : s;
    let n, d, mijloc;
    if (op === '+' || op === '-') {
      d = p.d * q.d / cmmdc(p.d, q.d); const x = p.n * (d / p.d), y = q.n * (d / q.d); n = op === '+' ? x + y : x - y;
      mijloc = (p.d === q.d ? '' : ' = ' + st(x, d) + ' ' + op + ' ' + pus(st(y, d))) + ' = ' + st(n, d);
    } else {
      const inv = op === ':' ? { n: q.d, d: q.n } : q; n = p.n * inv.n; d = p.d * inv.d; if (d < ZERO) { n = -n; d = -d; }
      mijloc = (op === ':' ? ' = ' + st(p.n, p.d) + ' · ' + pus(st(inv.n, inv.d)) : '') + ' = ' + st(n, d);
    }
    const g = cmmdc(n, d);
    const cum = (op === '+' || op === '-') && p.d !== q.d ? 'Aducem la același numitor (' + d + '): ' : op === ':' ? 'Înmulțim cu inversul: ' : '';
    return cum + txt + mijloc + (d === UNU || g > UNU ? ' = ' + eq + (g > UNU && d !== UNU ? ' (am simplificat cu ' + g + ')' : '') : '');
  }
  function socoteste(s) {
    const { e, fractii } = citeste(s), stil = fractii ? 'f' : 'z', cerere = frumos(scrie(e, true)), pasi = [], numere = [];
    (function aduna(x) { if (x.op) { aduna(x.a); aduna(x.b); } else numere.push(x.cum); })(e);
    const una = !e.a.op && !e.b.op;
    const semnul = y => { if (!y.op) return; semnul(y.a); semnul(y.b); if (y.a.minus && !y.b.op) { const v = OP['·'](y.a.x, y.b.x); Object.assign(y, { op: null, a: null, b: null, par: false, x: v, cum: arata(v, stil), jos: null }); } };
    for (;;) {
      semnul(e); if (!e.op) break;
      const l = urmatoarea(e, 0, []); l.sort((x, y) => y.ad - x.ad || y.r - x.r); const { e: x, ad } = l[0]; // sort e stabil: la egalitate, cea din stânga
      if ((x.op === ':' && x.b.x.n === ZERO) || (x.op === '^' && x.a.x.n === ZERO && x.b.x.n <= ZERO)) throw 'zero';
      const r = OP[x.op](x.a.x, x.b.x); if (abs(r.n) > B(1e15) || r.d > B(1e12)) throw 0;
      const text = explica(x, r, stil), rest = l.length > 1 || x !== e;
      const nume = ad ? 'Paranteza' : NUME[x.op][0].toUpperCase() + NUME[x.op].slice(1);
      Object.assign(x, { op: null, a: null, b: null, par: false, x: r, cum: arata(r, stil), jos: null });
      semnul(e);
      pasi.push(una ? text : nume + ': ' + text + (rest ? (e.op ? '. Rămâne ' : '. Rezultă ') + frumos(scrie(e, true)) : ''));
    }
    const x = e.x; let rezultat = rezultatul(x, stil), final = [catFr(x), zecimal(x), rezultat].filter(Boolean);
    // 17 : 5, cu numere naturale: și câtul cu rest
    const imp = una && !fractii && /^(\d+) ?: ?(\d+)$/.exec(s.replace(/(\d)[. ](?=\d{3}(\D|$))/g, '$1'));
    if (imp && x.d !== UNU && B(imp[1]) > B(imp[2])) { rezultat += '. Cu rest: câtul ' + B(imp[1]) / B(imp[2]) + ' și restul ' + B(imp[1]) % B(imp[2]); if (!zecimal(x)) pasi.length = 0; }
    if (una && pasi.length === 1 && !fractii && !/ = .* = |[(]/.test(pasi[0].replace(/[(]-/g, ''))) pasi.length = 0; // „12 · 7 = 84” se vede deja la rezultat
    const negativ = numere.some(n => n[0] === '-'), tema = fractii ? 'Fracții' : !una ? 'Ordinea operațiilor' : /\^/.test(s) ? 'Puteri' : negativ ? 'Numere întregi' : null;
    return { cerere, pasi, rezultat, numere, final, tema };
  }

  // ---------- procente ----------
  function procente(s) {
    let m = new RegExp('^(' + NUM + ') ?(?:%|la suta|procente) din (' + NUM + ')$').exec(s);
    if (m) {
      const p = dinText(m[1]), x = dinText(m[2]), r = OP[':'](OP['·'](p, x), fr(100)), P = arata(p, 'z'), X = arata(x, 'z');
      return { cerere: P + '% din ' + X, pasi: [P + '% înseamnă ' + P + '/100', P + '/100 · ' + X + ' = ' + arata(OP['·'](p, x), 'z') + ' : 100 = ' + arata(r, 'z')], rezultat: arata(r, 'z'), tema: 'Procente', numere: [P, X], final: [arata(r, 'z')] };
    }
    m = new RegExp('^(?:la suta|procente?|ce procent) (?:e|este|sunt|reprezinta|inseamna) (' + NUM + ') din (' + NUM + ')$').exec(s);
    if (m) {
      const a = dinText(m[1]), b = dinText(m[2]); if (b.n === ZERO) throw 'zero';
      const r = OP[':'](OP['·'](a, fr(100)), b), A = arata(a, 'z'), X = arata(b, 'z'), z = zecimal(r), R = (z || aprox(r)) + '%';
      return { cerere: A + ' din ' + X + ', în procente', pasi: ['Scriem raportul: ' + A + '/' + X, 'Îl înmulțim cu 100: ' + A + ' · 100 : ' + X + (z ? ' = ' : ' ≈ ') + (z || aprox(r))], rezultat: (z ? '' : 'aproximativ ') + R, tema: 'Procente', numere: [A, X], final: [R, z || aprox(r)] };
    }
    m = new RegExp('^(\\d+)/(\\d+) din (' + NUM + ')$').exec(s);
    if (m) {
      if (/^0+$/.test(m[2])) throw 'zero';
      const x = dinText(m[3]), X = arata(x, 'z'), r = OP['·'](fr(B(m[1]), B(m[2])), x), R = rezultatul(r, 'z');
      return { cerere: m[1] + '/' + m[2] + ' din ' + X, pasi: ['„Din” înseamnă înmulțire: ' + m[1] + '/' + m[2] + ' · ' + X, (m[1] === '1' ? '' : m[1] + ' · ') + X + ' : ' + m[2] + ' = ' + arata(r, 'z')], rezultat: R, numere: [m[1] + '/' + m[2], X], final: [catFr(r), R] };
    }
    return null;
  }

  // ---------- care e mai mare ----------
  function comparare(s) {
    const N = '(-?(?:\\d+/\\d+|' + NUM + '))', m = new RegExp('^compara(?: numerele| fractiile)? ' + N + ' (?:cu|si) ' + N + '$').exec(s) || new RegExp('^(?:care|ce)(?: numar| fractie)? (?:e|este) mai (?:mare|mica|mic)(?: dintre)?[,:]? ' + N + ' (?:sau|si|ori) ' + N + '$').exec(s);
    if (!m) return null;
    const cit = t => { const neg = t[0] === '-', y = t.replace('-', ''), p = y.split('/'); if (p[1] && /^0+$/.test(p[1])) throw 'zero'; const v = p[1] ? { n: B(p[0]), d: B(p[1]) } : dinText(y); return { n: neg ? -v.n : v.n, d: v.d, t: (neg ? '-' : '') + (p[1] ? y : arata(dinText(y), 'z')), fr: !!p[1] }; };
    const a = cit(m[1]), b = cit(m[2]), d = a.d * b.d / cmmdc(a.d, b.d), x = a.n * (d / a.d), y = b.n * (d / b.d), semn = x < y ? '<' : x > y ? '>' : '=', pasi = [];
    if ((a.fr || b.fr) && a.d !== b.d) pasi.push('Aducem la același numitor (' + d + '): ' + a.t + ' = ' + x + '/' + d + ' și ' + b.t + ' = ' + y + '/' + d);
    if (a.fr || b.fr) pasi.push(x === y ? 'Numărătorii sunt egali' : 'Comparăm numărătorii: ' + x + ' ' + semn + ' ' + y);
    else if (a.n < ZERO && b.n < ZERO && x !== y) pasi.push('La numere negative, mai mare e cel mai aproape de 0');
    return { cerere: a.t + ' și ' + b.t, pasi, rezultat: a.t + ' ' + semn + ' ' + b.t, numere: [a.t, b.t], final: [a.t + ' ' + semn + ' ' + b.t, semn, semn === '=' ? '' : (x > y ? a.t : b.t)].filter(Boolean), tema: a.fr || b.fr ? 'Compararea fracțiilor' : null };
  }

  // ---------- unități de măsură ----------
  // [simbol, feluri de a-l scrie, cât înseamnă în unitatea de bază, grupa, numele cu articol pentru „câți … are un …”]
  const U = {};
  const unitate = (grupa, l) => l.forEach(([s, val, nume]) => { const [n, d] = String(val).split('/'); const u = { s, x: fr(B(n), B(d || 1)), g: grupa }; [s.toLowerCase(), ...nume.split('|').filter(Boolean)].forEach(k => { U[k] = u; }); });
  unitate('lungime', [['km', 1000, 'kilometru|kilometri|kilometrii'], ['hm', 100, 'hectometru|hectometri'], ['dam', 10, 'decametru|decametri'], ['m', 1, 'metru|metri|metrii'], ['dm', '1/10', 'decimetru|decimetri'], ['cm', '1/100', 'centimetru|centimetri'], ['mm', '1/1000', 'milimetru|milimetri']]);
  unitate('masă', [['t', 1000000, 'tona|tone'], ['q', 100000, 'chintal|chintale'], ['kg', 1000, 'kilogram|kilograme|kil|kile'], ['hg', 100, 'hectogram|hectograme'], ['dag', 10, 'decagram|decagrame'], ['g', 1, 'gram|grame'], ['dg', '1/10', 'decigram|decigrame'], ['cg', '1/100', 'centigram|centigrame'], ['mg', '1/1000', 'miligram|miligrame']]);
  unitate('timp', [['s', 1, 'sec|secunda|secunde'], ['min', 60, 'minut|minute'], ['h', 3600, 'ora|ore'], ['zile', 86400, 'zi'], ['săptămâni', 604800, 'saptamana|saptamani']]);
  unitate('volum', [['m³', 1000, 'm3|metru cub|metri cubi'], ['dm³', 1, 'dm3|decimetru cub|decimetri cubi'], ['cm³', '1/1000', 'cm3|centimetru cub|centimetri cubi'], ['mm³', '1/1000000', 'mm3'], ['hl', 100, 'hectolitru|hectolitri'], ['dal', 10, 'decalitru|decalitri'], ['l', 1, 'litru|litri'], ['dl', '1/10', 'decilitru|decilitri'], ['cl', '1/100', 'centilitru|centilitri'], ['ml', '1/1000', 'mililitru|mililitri']]);
  unitate('arie', [['km²', 1000000, 'km2|kilometru patrat|kilometri patrati'], ['ha', 10000, 'hectar|hectare'], ['ari', 100, 'ar'], ['m²', 1, 'm2|metru patrat|metri patrati'], ['dm²', '1/100', 'dm2|decimetru patrat|decimetri patrati'], ['cm²', '1/10000', 'cm2|centimetru patrat|centimetri patrati'], ['mm²', '1/1000000', 'mm2|milimetru patrat|milimetri patrati']]);
  unitate('viteză', [['km/h', '5/18', 'km pe h|km pe ora|kilometri pe ora'], ['m/s', 1, 'm pe s|metri pe secunda']]);
  const UN = Object.keys(U).sort((a, b) => b.length - a.length).map(k => k.replace(/[/]/g, ' ?/ ?')).join('|');
  const aflaU = t => U[t.replace(/ ?\/ ?/, '/')];
  function unitati(s) {
    let m = new RegExp('^(' + NUM + ') ?(' + UN + ') (?:in|la|=|inseamna cati|inseamna cate|are cati|are cate|are|cati|cate|cat e in|cat inseamna in) ?(' + UN + ')$').exec(s), v, a, b;
    if (m) { v = m[1]; a = aflaU(m[2]); b = aflaU(m[3]); }
    else {
      m = new RegExp('^(?:cati|cate|cat) (?:de )?(' + UN + ') (?:are|au|sunt|e|este|inseamna|fac|face|intra|incap)(?: (?:intr|in))?[- ]?(un|o|' + NUM + ') ?(' + UN + ')$').exec(s); if (!m) return null;
      v = /\d/.test(m[2]) ? m[2] : '1'; a = aflaU(m[3]); b = aflaU(m[1]);
    }
    if (!a || !b || a === b || a.g !== b.g) return null;
    const x = dinText(v), k = OP[':'](a.x, b.x), r = OP['·'](x, k), Z = y => zecimal(y) || catFr(y), V = Z(x), R = zecimal(r) || '≈ ' + aprox(r), pasi = [];
    if (a.g === 'viteză') pasi.push('1 m/s = 3,6 km/h', a.s === 'km/h' ? 'Din km/h în m/s împărțim la 3,6: ' + V + ' : 3,6 ' + (zecimal(r) ? '= ' : '') + R : 'Din m/s în km/h înmulțim cu 3,6: ' + V + ' · 3,6 = ' + R);
    else if (k.d === UNU) { pasi.push('1 ' + unul(a) + ' = ' + Z(k) + ' ' + b.s); if (V !== '1' && k.n !== UNU) pasi.push('Trecem la o unitate mai mică, deci înmulțim: ' + V + ' · ' + Z(k) + ' = ' + R); }
    else { const inv = fr(k.d, k.n); if (inv.d !== UNU) return null; pasi.push('1 ' + unul(b) + ' = ' + Z(inv) + ' ' + a.s, 'Trecem la o unitate mai mare, deci împărțim: ' + V + ' : ' + Z(inv) + ' ' + (zecimal(r) ? '= ' : '') + R); }
    return { cerere: V + ' ' + (V === '1' ? unul(a) : a.s) + ' în ' + b.s, pasi, rezultat: R + ' ' + b.s, numere: [V], final: [R, R + ' ' + b.s], unitati: true };
  }
  const unul = u => ({ 'zile': 'zi', 'săptămâni': 'săptămână', 'ari': 'ar' }[u.s] || u.s);

  // ---------- întrebarea elevului ----------
  const CADRU = /^(?:(?:te rog|robotel\w*|hai|si|dar|imi|poti sa(?:-mi| imi)?|vreau sa(?: stiu)?|spune-?(?: ?mi)?|zi-?(?: ?mi)?|ajuta-ma sa) )*(?:(?:cat|cati|cate) (?:face|fac|e|este|da|inseamna)|ce (?:rezultat da|da|face)|calculeaza|calculati|calculez|calcul|socoteste|afla|aflu|efectueaza|rezolva|transforma|transformati|transform|converteste|care (?:e|este) rezultatul(?: (?:la|pentru|lui))?)(?:-mi| mi)?(?: calculul)?[ :]+/;
  /* text: întrebarea, cu sau fără „cât face”. Întoarce și { zero: true } când calculul cere o împărțire la 0. */
  function raspunde(text) {
    let s = faraSemne(text).replace(/[?!=\s.]+$/, '').replace(/ (?:te rog|robotel\w*)$/, '').replace(/\s+/g, ' ').trim(); if (!/\d|jumatate|sfert|treime|^cat/.test(s) || s.length > 90) return null;
    const cerut = CADRU.test(s), fara = s.replace(CADRU, '').trim();
    try {
      const u = unitati(fara) || unitati(s) || comparare(s); if (u) return u;
      const e = semne(fara), d = /^(suma|diferenta|produsul|catul) (?:dintre |numerelor |dintre numerele |lui )?(.+?) (?:si|cu|la) (.+)$/.exec(fara);
      const p = procente(e) || procente(e.replace(/^(?:cat )?/, '')); if (p) return p;
      if (d) { const op = { suma: '+', diferenta: '-', produsul: '·', catul: ':' }[d[1]], x = semne(d[2]), y = semne(d[3]), nr = new RegExp('^-?(?:' + NUM + '|\\d+/\\d+)$'); return nr.test(x) && nr.test(y) ? socoteste('(' + x + ') ' + op + ' (' + y + ')') : null; }
      // „cât e 6/3”, „3/4 ca fracție zecimală”: linia de fracție e o împărțire
      const una = /^(\d+) ?\/ ?(\d+)( (?:in|ca) (?:numar |fractie )?zecimal[ae]?)?$/.exec(e); if (una && (cerut || una[3])) return socoteste(una[1] + ':' + una[2]);
      // fără „cât face”, un șir cu cratime sau două puncte poate fi o dată, un scor sau un verset
      if (!cerut && /^\d+([-:/.])\d+(\1\d+)*$/.test(e)) return null;
      return socoteste(e);
    } catch (x) { return x === 'zero' ? { zero: true, cerere: fara, pasi: [], rezultat: null, numere: [], final: [] } : null; }
  }

  const API = { v: 1, raspunde };
  root.Calcul = API;
  if (typeof module === 'object' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
