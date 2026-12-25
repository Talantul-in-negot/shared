/* Statistici v1 — jurnalul comun al răspunsurilor din aplicațiile Talantul în negoț.
 *
 * Câte întrebări ai răspuns, din ce secțiuni, care au fost greșelile. Totul rămâne în browser (localStorage,
 * cheia `stat:<aplicație>`), pe același site, deci orice aplicație le vede pe toate. Nimic nu pleacă în rețea.
 *
 * În aplicație:
 *   <script src="https://talantul-in-negot.github.io/shared/statistici.v1.js?v=1"></script>   (înaintea robotelului)
 *   Statistici.start({ app: 'ro', eticheta: 'Română', sectiune: q => q.key })
 *     - ascultă evenimentul 'exercitii:raspuns' al playerului comun (shared/exercitii.v1.js) și jurnalizează singur.
 *     - opțional, pentru materii cu notație proprie (formule):
 *         text: s => s      textul fără marcaje, așa cum se păstrează și se arată („{{1//2}}” → „1/2”)
 *         cheie: q => '…'   ce deosebește două întrebări; implicit textul întrebării (cu evidențierile)
 *                           și răspunsul corect; „Care enunț este corect?” poate apărea la mai multe întrebări
 *   Statistici.log('interviu', { e: 'Interviu', s: 'Java', ok: false, q: 'text întrebare', c: 'răspuns corect', a: 'răspuns dat' })
 *     - pentru aplicațiile care nu folosesc playerul.
 *
 * Interogare:
 *   Statistici.rezumat(app)  → { n, ok, gresite, pct, azi, sapt, sectiuni: [{ s, n, ok, gresite, pct }], deReluat: [{ q, c, a, s, n }] }
 *   Statistici.aplicatii()   → [{ app, e, n }]  (cele cu răspunsuri)
 *   Statistici.saptamana()   → ultimele 7 zile din toate aplicațiile; Statistici.textSaptamana(new Date(), { elev, planuri }) → același lucru, ca text pentru părinți
 *   Statistici.serie(app, 'zile'|'sapt'|'luni') → [{ de, n, ok, … }]  răspunsurile adunate pe zile, săptămâni sau luni
 *   Statistici.curenta()     → aplicația pornită cu start(), sau null
 *   Statistici.deschide({ app, reia }) → ecranul de statistici (grafic în timp, bare pe secțiuni, greșeli); reia: true începe direct reluarea greșelilor
 *   Statistici.raspunde(întrebare, Robotel) → carduri pentru robot („Cum mă descurc?”, „Ce greșeli am făcut?”), altfel null;
 *     motorul robotelului îl cheamă singur dacă modulul e încărcat.
 *
 * O greșeală poate aduce și ce trebuie văzut ca să poți răspunde din nou: v = Statistici.variante(q, text), cu q în formatul
 * din exercitii.v1.js (variantele la grilă, listele la potrivire și grupare).
 *
 * Ce se păstrează (mic, ca să nu umple localStorage, partajat de toate aplicațiile): totaluri, câte un contor pe
 * secțiune, ultimele 400 de zile (câteva cifre pe zi, pentru graficul progresului), ultimele 8 zile lucrate pe secțiuni (pentru rezumatul săptămânii), cel mult 120 de întrebări greșite (cu răspunsul corect și cel dat). */
(function (root) {
  'use strict';

  const PREFIX = 'stat:', MAX_GRESELI = 120, MAX_ZILE = 400, ZILE_SECTIUNI = 8, CUT = 160;
  // reluarea greșelilor, spațiat: după o reușită revii peste 1 zi, apoi peste 3 zile; a treia reușită = stăpânită.
  // După TARZIU zile, o greșeală stăpânită mai e întrebată o singură dată: dacă nu o mai știi, reluarea începe din nou.
  // (stăpânită: m; d = ziua verificării, 0 = verificată sau stăpânită înainte să existe verificarea)
  const INTERVALE = [1, 3], TARZIU = 21;
  // miezul nopții de peste n zile; cu setDate, nu cu 24 de ore: când se schimbă ora, ziua are 23 sau 25 de ore
  const peste = (ms, n) => { const x = new Date(ms); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + n); return x.getTime(); };

  const azi = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  // cuvintele scoase în evidență (<b>, <u>, [[…]], {{…}}) rămân marcate cu **…**: altfel „verbul îngroșat” nu mai are sens
  const evid = s => s.replace(/<(b|strong|u|mark)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/\[\[([\s\S]*?)\]\]/g, (m, x) => '**' + x.replace(/\{\{|\}\}/g, '') + '**').replace(/\{\{([\s\S]*?)\}\}/g, '**$1**');
  const taie = (s, n = CUT) => {
    s = evid(String(s == null ? '' : s)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (s.length <= n) return s;
    s = s.slice(0, n - 1).replace(/\*$/, '');
    if (s.split('**').length % 2 === 0) { const i = s.lastIndexOf('**'); s = s.slice(0, i) + s.slice(i + 2); } // marcaj tăiat la jumătate
    return s + '…';
  };
  // textul salvat, gata de pus în pagină: porțiunile **marcate** devin evidențiate
  const marcat = (h, s) => String(s).split(/\*\*(.+?)\*\*/).map((p, i) => i % 2 ? h('mark', { style: 'background:#ffe680;color:#1f2a5a;border-radius:4px;padding:0 3px' }, p) : p);
  // „1 întrebare”, „5 întrebări”, „21 de întrebări”
  const plural = (n, sg, pl) => n === 1 ? '1 ' + sg : n === 0 || (n % 100 > 0 && n % 100 < 20) ? n + ' ' + pl : n + ' de ' + pl;
  const proc = (ok, n) => n ? Math.round(100 * ok / n) : 0;

  // ---------- ce trebuie văzut ca să poți răspunde la reluare ----------
  // o = variantele (grilă, adevărat/fals); l + r = cele două liste (potrivire: ce se potrivește cu ce; grupare: ce și în ce grupă); f = are figură
  const texte = (x, max, n) => (Array.isArray(x) ? x : []).filter(s => typeof s === 'string' && s).slice(0, max).map(s => taie(s, n));
  // progresul poate veni din fișierul sau linkul altcuiva, iar unele aplicații desenează întrebarea ca HTML: „<img” devine „< img”, adică text
  const faraEtichete = s => String(s).replace(/<(?=[a-z\/!?])/gi, '< ');
  function curataVariante(v) {
    if (!v || typeof v !== 'object') return null;
    const o = texte(v.o, 8, CUT), l = texte(v.l, 12, 80), r = texte(v.r, 12, 80), z = {};
    if (o.length > 1) z.o = o;
    if (l.length && r.length) { z.l = l; z.r = r; }
    if (v.f) z.f = 1;
    return Object.keys(z).length ? z : null;
  }
  function variante(q, text = x => x) {
    if (!q || typeof q !== 'object') return null;
    const t = x => (Array.isArray(x) ? x : []).map(s => String(text(s))), abc = x => [...new Set(x)].sort((a, b) => a.localeCompare(b, 'ro')); // sortate: ordinea nu dă răspunsul de gol
    const v = q.type === 'mcq' ? { o: t(q.options) } : q.type === 'tf' ? { o: ['Adevărat', 'Fals'] }
      : q.type === 'match' && Array.isArray(q.pairs) ? { l: t(q.pairs.map(p => p[0])), r: abc(t(q.pairs.map(p => p[1]))) }
      : q.type === 'classify' && Array.isArray(q.items) ? { l: t(q.items.map(i => i.t)), r: t(q.categories) } : {};
    if (q.figure || q.graf) v.f = 1;
    return curataVariante(v);
  }
  // variantele se pot apăsa numai dacă răspunsul corect e exact una dintre ele (tăiate la fel, două variante lungi pot deveni egale)
  const seApasa = g => !!(g.v && g.v.o && new Set(g.v.o).size === g.v.o.length && g.v.o.includes(g.c));

  // ---------- stocare ----------
  const depozit = () => { try { return root.localStorage || null; } catch (e) { return null; } };
  const gol = () => ({ e: '', p: '', n: 0, ok: 0, s: {}, z: {}, w: {}, g: [] });
  function citeste(app) {
    const ls = depozit(); if (!ls) return gol();
    try {
      const o = JSON.parse(ls.getItem(PREFIX + app));
      if (!o || typeof o !== 'object') return gol();
      const d = gol();
      d.e = typeof o.e === 'string' ? o.e : '';
      d.p = typeof o.p === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.p) ? o.p : '';
      d.n = +o.n > 0 ? +o.n : 0; d.ok = +o.ok > 0 ? +o.ok : 0;
      if (o.s && typeof o.s === 'object' && !Array.isArray(o.s)) for (const k in o.s) { const v = o.s[k]; if (Array.isArray(v) && v[0] >= 0 && v[1] >= 0) d.s[k] = [+v[0], +v[1]]; }
      if (o.z && typeof o.z === 'object' && !Array.isArray(o.z)) for (const k in o.z) { const v = o.z[k]; if (Array.isArray(v) && v[0] >= 0 && v[1] >= 0) d.z[k] = [+v[0], +v[1]]; }
      if (o.w && typeof o.w === 'object' && !Array.isArray(o.w)) for (const k in o.w) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && o.w[k] && typeof o.w[k] === 'object') for (const s in o.w[k]) { const v = o.w[k][s]; if (Array.isArray(v) && v[0] >= 0 && v[1] >= 0) (d.w[k] || (d.w[k] = {}))[s] = [+v[0], +v[1]]; }
      if (Array.isArray(o.g)) d.g = o.g.filter(x => x && typeof x.q === 'string' && typeof x.k === 'string').slice(0, MAX_GRESELI).map(x => { ['q', 'c', 'a', 's', 'e'].forEach(k => { if (x[k] != null) x[k] = faraEtichete(x[k]); }); const v = curataVariante(x.v); if (v) x.v = v; else delete x.v; return x; });
      return d;
    } catch (e) { return gol(); } // date stricate: pornim de la zero, fără să stricăm aplicația
  }
  function scrie(app, d) { try { depozit().setItem(PREFIX + app, JSON.stringify(d)); } catch (e) { /* fără stocare: doar în sesiune */ } }

  // o reușită la o greșeală: revine mai târziu, iar după ultima e stăpânită
  function reusita(g, now) {
    g.r = true; if (g.m) { g.d = 0; return; } // verificarea târzie, trecută
    g.b = (g.b || 0) + 1; g.m = g.b > INTERVALE.length; g.d = peste(now.getTime(), g.m ? TARZIU : INTERVALE[g.b - 1]);
  }
  // de reluat acum: o greșeală nestăpânită căreia i-a venit rândul sau una stăpânită care își așteaptă verificarea
  const scadenta = (g, now) => (!g.m || g.d > 0) && (g.d || 0) <= now.getTime();

  // ---------- jurnalul (logică pură) ----------
  function aplica(d, ev, now) {
    const ok = !!ev.ok, s = taie(ev.s || 'General', 60) || 'General';
    if (!d.p) d.p = Object.keys(d.z).sort()[0] || azi(now); // prima zi cunoscută (la date vechi: cea mai veche zi păstrată)
    d.n++; if (ok) d.ok++;
    const a = d.s[s] || (d.s[s] = [0, 0]); a[0]++; if (ok) a[1]++;
    const z = azi(now), zz = d.z[z] || (d.z[z] = [0, 0]); zz[0]++; if (ok) zz[1]++;
    const zile = Object.keys(d.z).sort(); while (zile.length > MAX_ZILE) delete d.z[zile.shift()];
    // pe secțiuni, doar ultimele zile: pentru „la ce a lucrat săptămâna aceasta”
    const dw = d.w || (d.w = {}), w = dw[z] || (dw[z] = {}), ws = w[s] || (w[s] = [0, 0]); ws[0]++; if (ok) ws[1]++;
    const zw = Object.keys(dw).sort(); while (zw.length > ZILE_SECTIUNI) delete dw[zw.shift()];
    const q = taie(ev.q), c = ev.c == null ? null : taie(ev.c), k = ev.k ? String(ev.k).slice(0, 400) : q && taie(ev.q, 240) + ' | ' + (c || '');
    if (k) {
      let i = d.g.findIndex(x => x.k === k);
      if (i < 0 && !ev.k && c == null) i = d.g.findIndex(x => x.q === q); // fără răspunsul corect în eveniment: după text
      // greșeală păstrată cu cheia veche (primele 80 de litere și cifre): aceeași întrebare și același răspuns corect
      if (i < 0) {
        const n = norm(q), vechi = n.slice(0, 80);
        i = vechi ? d.g.findIndex(x => x.k === vechi && (c == null || x.c === c) && (x.q === q || (!x.q.includes('**') && norm(x.q) === n))) : -1;
        if (i >= 0) d.g[i].k = k;
      }
      if (!ok) {
        const g = i >= 0 ? d.g.splice(i, 1)[0] : { k, q, c: '', a: '', s, n: 0 };
        g.n++; g.t = now.getTime(); g.r = false; g.s = s; g.q = q; g.b = 0; g.d = now.getTime(); g.m = false; // greșită din nou: de reluat imediat
        if (ev.c != null) g.c = taie(ev.c); if (ev.a != null) g.a = taie(ev.a);
        const v = curataVariante(ev.v); if (v) g.v = v;
        d.g.unshift(g); if (d.g.length > MAX_GRESELI) d.g.length = MAX_GRESELI;
      } else if (i >= 0) { // răspunsă corect după greșeală, în exerciții: e o reluare reușită, dacă îi venise rândul (deci cel mult una pe zi)
        const g = d.g[i], v = curataVariante(ev.v); if (v) g.v = v;
        if (scadenta(g, now)) reusita(g, now); else g.r = true;
      }
    }
    return d;
  }
  function log(app, ev, now = new Date()) {
    if (!app || !ev) return;
    const d = citeste(app);
    if (ev.e) d.e = taie(ev.e, 40);
    aplica(d, ev, now);
    scrie(app, d);
  }

  // ---------- interogare ----------
  function rezumat(app, now = new Date()) {
    const d = typeof app === 'object' && app ? app : citeste(app);
    const zile = n => { let t = 0, o = 0; for (let i = 0; i < n; i++) { const x = new Date(now); x.setDate(x.getDate() - i); const v = d.z[azi(x)]; if (v) { t += v[0]; o += v[1]; } } return { n: t, ok: o }; };
    const incepe = n => { const x = new Date(now); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - (n - 1)); return x.getTime(); };
    const dela = n => d.g.filter(x => x.t >= incepe(n)).sort((a, b) => b.t - a.t);
    const sectiuni = Object.keys(d.s).map(s => ({ s, n: d.s[s][0], ok: d.s[s][1], gresite: d.s[s][0] - d.s[s][1], pct: proc(d.s[s][1], d.s[s][0]) }))
      .sort((a, b) => b.n - a.n || a.s.localeCompare(b.s));
    const zk = Object.keys(d.z).sort(), sumaZile = zk.reduce((t, k) => t + d.z[k][0], 0);
    return {
      prima: d.p || zk[0] || '', completa: sumaZile === d.n,
      peZile: zk.slice(-7).reverse().map(k => ({ zi: k, n: d.z[k][0], ok: d.z[k][1] })),
      e: d.e, n: d.n, ok: d.ok, gresite: d.n - d.ok, pct: proc(d.ok, d.n), azi: zile(1), sapt: zile(7), sectiuni,
      deReluat: d.g.slice().sort((a, b) => b.n - a.n || b.t - a.t),
      toateGresite: d.g.length, stapanite: d.g.filter(x => x.m).length,
      scadente: d.g.filter(x => scadenta(x, now)).sort((a, b) => !!a.m - !!b.m || b.n - a.n || (b.t || 0) - (a.t || 0)),
      urmatoarea: d.g.filter(x => (x.d || 0) > now.getTime()).map(x => x.d).sort((a, b) => a - b)[0] || null, greseliAzi: dela(1), greseliSapt: dela(7),
    };
  }
  function aplicatii() {
    const ls = depozit(), out = [];
    if (!ls) return out;
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k && k.startsWith(PREFIX)) { const app = k.slice(PREFIX.length), d = citeste(app); if (d.n > 0) out.push({ app, e: d.e || app, n: d.n }); }
    }
    return out.sort((a, b) => b.n - a.n || a.app.localeCompare(b.app));
  }
  // ---------- săptămâna, pentru părinți ----------
  /* Ultimele 7 zile, din toate aplicațiile: { de, pana, zile (câte cu răspunsuri), n, ok, inainte (câte în cele 7 zile dinainte), aplicatii: [{ app, e, n, ok, pct,
     sectiuni: [{ s, n, ok }], greu: [{ s, n, ex: { q, c, a } }], scadente }] }. greu = secțiunile cu greșeli pe care încă nu le-a reluat cu bine. */
  function saptamana(now = new Date()) {
    const zi = i => { const x = new Date(now); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - i); return azi(x); }, acum = Array.from({ length: 7 }, (x, i) => zi(i)), vechi = Array.from({ length: 7 }, (x, i) => zi(i + 7));
    const lucrate = new Set(), out = { de: acum[6], pana: acum[0], zile: 0, n: 0, ok: 0, inainte: 0, aplicatii: [] };
    for (const a of aplicatii()) {
      const d = citeste(a.app), r = rezumat(d, now);
      vechi.forEach(z => { out.inainte += (d.z[z] || [0])[0]; });
      if (!r.sapt.n) continue;
      acum.forEach(z => { if (d.z[z] && d.z[z][0]) lucrate.add(z); });
      const s = {}; acum.forEach(z => { for (const k in d.w[z] || {}) { const v = s[k] || (s[k] = [0, 0]); v[0] += d.w[z][k][0]; v[1] += d.w[z][k][1]; } });
      const greu = {}; r.greseliSapt.filter(g => !g.m && !g.r).forEach(g => { const x = greu[g.s] || (greu[g.s] = { s: g.s, n: 0, ex: null }); x.n++; if (!x.ex && g.c && g.a && g.q.length <= 110 && g.c.length <= 60 && g.a.length <= 60 && !(g.v && g.v.f)) x.ex = { q: g.q, c: g.c, a: g.a }; });
      out.n += r.sapt.n; out.ok += r.sapt.ok;
      out.aplicatii.push({ app: a.app, e: a.e, n: r.sapt.n, ok: r.sapt.ok, pct: proc(r.sapt.ok, r.sapt.n), scadente: r.scadente.length,
        sectiuni: Object.keys(s).map(k => ({ s: k, n: s[k][0], ok: s[k][1] })).sort((x, y) => y.n - x.n), greu: Object.values(greu).sort((x, y) => y.n - x.n) });
    }
    out.zile = lucrate.size; out.aplicatii.sort((x, y) => y.n - x.n);
    return out;
  }
  /* Rezumatul săptămânii ca text simplu, gata de trimis. o: { elev, planuri: [{ app, t: 'AAAA-LL-ZZ', n }] (Antrenor.planuri()) } */
  function textSaptamana(now = new Date(), o = {}) {
    const S = saptamana(now), data = (z, f) => { const p = z.split('-'); return new Date(+p[0], p[1] - 1, +p[2]).toLocaleDateString('ro-RO', f); }, zl = { day: 'numeric', month: 'long' };
    const curat = s => String(s).replace(/\*\*/g, ''), L = ['Rezumatul săptămânii: ' + data(S.de, zl) + ' – ' + data(S.pana, zl)];
    if (o.elev) L.push('Elev: ' + o.elev);
    if (!S.n) L.push('În ultimele 7 zile nu sunt răspunsuri la exerciții pe acest dispozitiv.');
    else {
      const dif = S.n - S.inainte;
      L.push('Zile cu exerciții: ' + S.zile + ' din 7. Răspunsuri: ' + S.n + ', din care corecte ' + proc(S.ok, S.n) + '%.' + (S.inainte ? ' Săptămâna dinainte: ' + S.inainte + (dif > 0 ? ' (acum mai multe)' : dif < 0 ? ' (acum mai puține)' : '') + '.' : ''));
      S.aplicatii.forEach(a => {
        L.push('', a.e + ': ' + plural(a.n, 'răspuns', 'răspunsuri') + ', ' + a.pct + '% corecte');
        if (a.sectiuni.length) L.push('  S-a lucrat la: ' + a.sectiuni.slice(0, 4).map(x => x.s + ' (' + x.ok + ' din ' + x.n + ')').join('; ') + (a.sectiuni.length > 4 ? ' și încă ' + (a.sectiuni.length - 4) : ''));
        if (a.greu.length) {
          L.push('  Mai greu: ' + a.greu.slice(0, 3).map(x => x.s + ' (' + plural(x.n, 'greșeală', 'greșeli') + ')').join('; '));
          const e = (a.greu.find(x => x.ex) || {}).ex; if (e) L.push('  Exemplu: ' + curat(e.q), '    Răspuns dat: ' + curat(e.a) + '. Corect: ' + curat(e.c) + (/[.!?]$/.test(e.c) ? '' : '.'));
        } else L.push('  Fără greșeli rămase din această săptămână.');
      });
    }
    const pl = (o.planuri || []).map(p => { const a = aplicatii().find(x => x.app === p.app); return '  ' + data(p.t, { weekday: 'long', day: 'numeric', month: 'long' }) + ': ' + (a ? a.e : p.app) + (p.n ? ', ' + p.n : ''); });
    if (pl.length) L.push('', 'Teste care urmează:', ...pl);
    const rest = S.aplicatii.reduce((t, a) => t + a.scadente, 0), greu = S.aplicatii.flatMap(a => a.greu.map(x => ({ e: a.e, s: x.s, n: x.n }))).sort((x, y) => y.n - x.n)[0], ajutor = [];
    if (greu) ajutor.push('  Cereți o explicație cu voce tare despre „' + greu.s + '” (' + greu.e + '): cine poate explica a înțeles.');
    if (rest) ajutor.push('  ' + (rest === 1 ? 'Are 1 greșeală' : 'Are ' + plural(rest, '', 'greșeli')) + ' de repetat: butonul „Repetă greșelile” din aplicație, câteva minute.');
    if (S.n && !greu && !rest) ajutor.push('  O vorbă bună ajunge: munca se vede.');
    if (ajutor.length) L.push('', 'Cum puteți ajuta:', ...ajutor);
    L.push('', 'Date salvate pe acest dispozitiv, în browser. Un alt telefon sau calculator are cifrele lui.');
    return L.join('\n');
  }
  function sterge(app) { try { depozit().removeItem(PREFIX + app); } catch (e) { /* nimic */ } }

  // o reluare: „știam” sau „nu știam” pentru o greșeală; nu schimbă cifrele de răspunsuri, doar programul reluărilor
  function reluare(app, k, stiut, now = new Date()) {
    const d = citeste(app), g = d.g.find(x => x.k === k); if (!g) return null;
    if (stiut) reusita(g, now);
    else { g.b = 0; g.r = false; g.m = false; g.d = peste(now.getTime(), 1); }
    scrie(app, d); return g;
  }

  // ---------- salvarea progresului într-un fișier și încărcarea lui (alt telefon, alt browser) ----------
  // O aplicație nouă care salvează progres își trece cheia în PERMIS, altfel copilul îl pierde la mutarea pe alt telefon.
  // Doar chei cunoscute ale aplicațiilor (progres, puncte, statistici, profiluri); niciodată date de cont sau altceva din browser.
  // Nu cuprinde aplicațiile cu cont sau bază de date proprie (citim-impreuna: contul; germana: baza din browser).
  const PERMIS = /^(stat:.+|(plan|sim):[a-z0-9-]+|[a-z0-9]+-xp|mat6-v1|rom6-v1|interviewprep-store|players|cur|friends|best|(prof|st|xp|best)_.+|pian\.(progress|scores|edits)\.v1)$/;
  // Fișierul vine de oriunde (de ex. de la un coleg), iar aplicațiile de pe site împart aceeași stocare, inclusiv contul de la
  // citim-impreuna: fiecare cheie trebuie să aibă forma ei. Starea de la engleza nu conține niciodată marcaje HTML.
  const eObiect = v => !!v && typeof v === 'object' && !Array.isArray(v), eText = v => typeof v === 'string';
  const faraMarcaje = v => eText(v) ? !/[<>]/.test(v) : v && typeof v === 'object' ? Object.values(v).every(faraMarcaje) : true;
  const FORMA = [
    [/^best(_|$)/, v => typeof v === 'number' && v >= 0 && v <= 100],
    [/^players$/, v => Array.isArray(v) && v.length > 0 && v.every(eText)],
    [/^cur$/, eText],
    [/^((prof|st|xp)_.+|friends)$/, v => eObiect(v) && faraMarcaje(v)],
    [/./, v => !!v && typeof v === 'object'],
  ];
  function valoareBuna(k, text) {
    if (typeof text !== 'string' || text.length >= 5e6) return false;
    try { return FORMA.find(f => f[0].test(k))[1](JSON.parse(text)); } catch (e) { return false; }
  }
  function exportaProgres(now = new Date()) {
    const ls = depozit(), chei = {};
    if (ls) for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && PERMIS.test(k)) { const v = ls.getItem(k); if (v != null) chei[k] = v; } }
    return { v: 1, de: 'talantul', la: now.toISOString(), chei };
  }
  function importaProgres(o) {
    if (!o || o.de !== 'talantul' || o.v !== 1 || !o.chei || typeof o.chei !== 'object') return { ok: false, eroare: 'Fișierul nu este un progres salvat din aplicațiile Talantul.' };
    const ls = depozit(); if (!ls) return { ok: false, eroare: 'Browserul nu permite salvarea datelor.' };
    const bune = Object.keys(o.chei).filter(k => PERMIS.test(k) && valoareBuna(k, o.chei[k]));
    if (!bune.length) return { ok: false, eroare: 'Fișierul nu conține progres de importat.' };
    const vechi = bune.map(k => [k, ls.getItem(k)]), copie = ls.getItem(INAINTE), copii = progresInainte();
    // același link deschis încă o dată: nu e nimic de schimbat, iar copia progresului adevărat nu se atinge
    if (vechi.every(([k, v]) => v === o.chei[k])) return { ok: true, n: bune.length, inapoi: !!copii };
    const pune = () => bune.forEach(k => ls.setItem(k, o.chei[k]));
    try { try { pune(); } catch (e) { ls.removeItem(INAINTE); pune(); } } // fără loc: se renunță întâi la copia veche
    catch (e) { // întâi se eliberează tot locul, apoi se pun la loc valorile vechi (care încăpeau)
      try { bune.forEach(k => ls.removeItem(k)); vechi.forEach(([k, v]) => { if (v != null) ls.setItem(k, v); }); if (copie != null) ls.setItem(INAINTE, copie); } catch (e2) { /* nimic */ } return { ok: false, eroare: 'Nu am putut salva (spațiu plin sau stocare blocată). Nimic nu s-a schimbat.' }; }
    // copia de dinainte, ca să se poată pune la loc, cu cele mai vechi sub ea (cel mult MAX_COPII, câte încap); fără spațiu, încărcarea rămâne bună
    const alte = copii ? [{ la: copii.la, chei: copii.chei }, ...(copii.alte || [])].slice(0, MAX_COPII - 1) : [];
    for (let n = alte.length; n >= 0; n--) try { ls.setItem(INAINTE, JSON.stringify(Object.assign({ la: new Date().toISOString(), chei: Object.fromEntries(vechi) }, n ? { alte: alte.slice(0, n) } : {}))); return { ok: true, n: bune.length, inapoi: true }; } catch (e) { /* mai puține */ }
    try { ls.removeItem(INAINTE); } catch (e) { /* nimic */ } // o copie mai veche, singură, ar pune la loc altceva decât ce a fost
    return { ok: true, n: bune.length, inapoi: false };
  }
  const INAINTE = 'talantul-inainte', MAX_COPII = 3; // nu e în PERMIS: nu pleacă pe alt aparat
  // { la, chei, alte: [{ la, chei }] }: ultima copie, apoi cele mai vechi
  function progresInainte() { try { const o = JSON.parse(depozit().getItem(INAINTE)); if (!o || !eObiect(o.chei)) return null; if (o.alte) o.alte = Array.isArray(o.alte) ? o.alte.filter(x => x && eObiect(x.chei)) : []; return o; } catch (e) { return null; } }
  function puneLaLoc() {
    const o = progresInainte(), ls = depozit(); if (!o) return false;
    try { Object.keys(o.chei).filter(k => PERMIS.test(k)).forEach(k => { if (typeof o.chei[k] === 'string') ls.setItem(k, o.chei[k]); else ls.removeItem(k); }); ls.removeItem(INAINTE); const alte = o.alte || []; if (alte.length) ls.setItem(INAINTE, JSON.stringify(Object.assign({}, alte[0], alte.length > 1 ? { alte: alte.slice(1) } : {}))); return true; } catch (e) { return false; }
  }
  // câte răspunsuri cuprinde un progres: arată elevului dacă îl mută în direcția bună
  const cateRaspunsuri = chei => Object.keys(chei || {}).filter(k => /^stat:/.test(k)).reduce((t, k) => { try { return t + (+JSON.parse(chei[k]).n || 0); } catch (e) { return t; } }, 0);

  /* Salvarea. Browserul poate șterge datele (Safari: după 7 zile de folosire fără vizite aici; toate: când nu mai e loc).
     Cerem să le păstreze și îi amintim elevului să facă o copie; niciuna nu e o garanție. { z: ziua, n: răspunsuri atunci, a: ziua amintirii } */
  const SALVAT = 'talantul-salvat', zileIntre = (z, acum) => Math.round((new Date(azi(acum) + 'T12:00') - new Date(z + 'T12:00')) / 864e5);
  function citesteSalvarea() { try { const o = JSON.parse(depozit().getItem(SALVAT)), zi = x => /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : ''; return { z: zi(o.z), n: +o.n || 0, a: zi(o.a) }; } catch (e) { return { z: '', n: 0, a: '' }; } }
  function scrieSalvarea(o) { try { depozit().setItem(SALVAT, JSON.stringify(o)); } catch (e) { /* fără stocare */ } }
  function noteazaSalvarea(now = new Date()) { scrieSalvarea({ z: azi(now), n: cateRaspunsuri(exportaProgres().chei), a: azi(now) }); }
  // amintirea: de la 100 de răspunsuri nesalvate, dacă ultima copie e mai veche de 30 de zile; cel mult o dată la 14 zile
  function amintireSalvare(now = new Date()) {
    const s = citesteSalvarea(), n = cateRaspunsuri(exportaProgres().chei), noi = s.n > n ? n : n - s.n;
    if (noi < 100 || (s.z && zileIntre(s.z, now) < 30) || (s.a && zileIntre(s.a, now) < 14)) return null;
    scrieSalvarea(Object.assign(s, { a: azi(now) }));
    return { text: 'Ai ' + plural(n, 'răspuns', 'răspunsuri') + ' numai pe acest aparat. ' + (s.z ? 'Ultima copie e de acum ' + plural(zileIntre(s.z, now), 'zi', 'zile') + '. ' : '') + 'Faci o copie, ca să nu se piardă?', buton: 'Da, salvez' };
  }
  function pastreazaDatele() { try { const s = navigator.storage; if (s && s.persist) s.persisted().then(da => da || s.persist()).catch(() => {}); } catch (e) { /* browser vechi */ } }

  /* Progresul într-un link: textul comprimat stă după „#”, deci nu ajunge la niciun server, dar oricine are linkul îl poate vedea.
     „z” = comprimat, „j” = necomprimat (browser fără CompressionStream). */
  const MAX_TEXT = 2e7;
  async function impacheteaza(text) {
    let oct = new TextEncoder().encode(text), fel = 'j';
    if (typeof CompressionStream === 'function') { oct = new Uint8Array(await new Response(new Blob([oct]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); fel = 'z'; }
    let s = ''; for (let i = 0; i < oct.length; i += 8192) s += String.fromCharCode.apply(null, oct.subarray(i, i + 8192));
    return fel + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  async function despacheteaza(cod) {
    const oct = Uint8Array.from(atob(cod.slice(1).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    if (cod[0] === 'j') return new TextDecoder().decode(oct);
    const cit = new Blob([oct]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), dec = new TextDecoder(); let t = '';
    for (;;) { const { done, value } = await cit.read(); if (done) return t + dec.decode(); t += dec.decode(value, { stream: true }); if (t.length > MAX_TEXT) { cit.cancel(); throw new Error('prea mare'); } }
  }

  // ---------- graficul: progresul în timp ----------
  // două grafice mici, unul sub altul, pe aceleași zile: reușita (linie, 0–100%) și câte răspunsuri (coloane); fiecare cu scara lui
  const VEDERI = { zile: '14 zile', sapt: '13 săptămâni', luni: '12 luni' };
  const scurt = (d, o) => d.toLocaleDateString('ro-RO', o).replace('.', '');
  /* Răspunsurile adunate pe zile, săptămâni (de luni) sau luni; și cele goale, ca timpul să fie la scară.
     [{ de: Date, eticheta: scurtă, nume: lungă, n, ok }], cea mai veche prima */
  function serie(app, vedere = 'zile', now = new Date()) {
    const z = (typeof app === 'object' && app ? app : citeste(app)).z, out = [];
    const zi0 = new Date(now); zi0.setHours(0, 0, 0, 0);
    const cate = { zile: 14, sapt: 13, luni: 12 }[vedere] || 14;
    for (let i = cate - 1; i >= 0; i--) {
      const de = new Date(zi0), pana = new Date(zi0);
      if (vedere === 'luni') { de.setDate(1); de.setMonth(de.getMonth() - i); pana.setTime(de.getTime()); pana.setMonth(pana.getMonth() + 1); }
      else if (vedere === 'sapt') { de.setDate(de.getDate() - (de.getDay() + 6) % 7 - 7 * i); pana.setTime(de.getTime()); pana.setDate(pana.getDate() + 7); }
      else { de.setDate(de.getDate() - i); pana.setTime(de.getTime()); pana.setDate(pana.getDate() + 1); }
      let n = 0, ok = 0;
      for (const x = new Date(de); x < pana; x.setDate(x.getDate() + 1)) { const v = z[azi(x)]; if (v) { n += v[0]; ok += v[1]; } }
      const ultima = new Date(pana); ultima.setDate(ultima.getDate() - 1);
      out.push({ de, n, ok, eticheta: scurt(de, vedere === 'luni' ? { month: 'short' } : { day: 'numeric', month: 'short' }),
        nume: vedere === 'luni' ? scurt(de, { month: 'long', year: 'numeric' }) : vedere === 'sapt' ? scurt(de, { day: 'numeric', month: 'short' }) + ' – ' + scurt(ultima, { day: 'numeric', month: 'short' }) : scurt(de, { weekday: 'long', day: 'numeric', month: 'long' }) });
    }
    return out;
  }
  // vederile care arată ceva în plus: săptămânile după două săptămâni de date, lunile după 13 săptămâni
  function vederi(app, now = new Date()) {
    const k = Object.keys((typeof app === 'object' && app ? app : citeste(app)).z).sort()[0]; if (!k) return [];
    const [a, l, z] = k.split('-').map(Number), zile = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(a, l - 1, z)) / 864e5);
    return ['zile', ...(zile >= 14 ? ['sapt'] : []), ...(zile >= 91 ? ['luni'] : [])];
  }
  // ultimele 7 zile față de cele 7 dinainte; doar cu destule răspunsuri în amândouă, altfel diferența nu spune nimic
  function comparatie(app, now = new Date()) {
    const s = serie(app, 'zile', now), suma = l => l.reduce((t, x) => ({ n: t.n + x.n, ok: t.ok + x.ok }), { n: 0, ok: 0 });
    const v = suma(s.slice(0, 7)), a = suma(s.slice(7));
    return v.n < 10 || a.n < 10 ? null : { acum: proc(a.ok, a.n), inainte: proc(v.ok, v.n) };
  }

  const API = { v: 1, saptamana, textSaptamana, serie, vederi, comparatie, variante, reluare, exportaProgres, importaProgres, progresInainte, puneLaLoc, impacheteaza, despacheteaza, log, rezumat, aplicatii, amintireSalvare, sterge, norm, plural, taie, azi, _aplica: aplica, _citeste: citeste };
  if (typeof document === 'undefined') { // în node: doar logica, pentru teste
    API.curenta = () => null; API.raspunde = () => null; API.deschide = () => {}; API.start = () => {}; API.are = () => false;
    if (typeof module !== 'undefined') module.exports = API;
    return;
  }

  // ---------- pornirea în aplicație ----------
  let curent = null, eticheta = '', inchideAcum = null;
  function start(cfg) {
    curent = cfg.app; eticheta = cfg.eticheta || cfg.app;
    if (cfg.player === false) return;
    const text = x => { if (x == null || !cfg.text) return x; try { return cfg.text(String(x)); } catch (e) { return x; } };
    if (cfg.text) { // greșelile păstrate înainte cu marcajele brute („**1//2**”) se curăță o dată
      const d = citeste(curent); let schimbat = false;
      d.g.forEach(g => ['q', 'c', 'a'].forEach(c => { const v = typeof g[c] === 'string' ? text(g[c].replace(/\*\*([^*]+\/\/[^*]+)\*\*/g, '{{$1}}')) : g[c]; if (v !== g[c]) { g[c] = v; schimbat = true; } }));
      if (schimbat) scrie(curent, d);
    }
    // Firefox întreabă elevul, deci acolo cerem numai când apasă „Salvează progresul”; celelalte hotărăsc singure
    if (!/Firefox/i.test((root.navigator || {}).userAgent || '') && citeste(curent).n >= 20) pastreazaDatele();
    document.addEventListener('exercitii:raspuns', e => {
      const d = e.detail || {}, q = d.q || {}; if (q.faraStat) return; // întrebare făcută pe loc („Găsește greșeala”): nu e din aplicație, nu se repetă
      let s = null; try { s = cfg.sectiune ? cfg.sectiune(q) : (q.sectiune || q.sec || q.cat); } catch (x) { /* secțiunea rămâne „General” */ }
      let k = q.cheieStat || null; try { if (!k && cfg.cheie) k = cfg.cheie(q); } catch (x) { /* rămâne cheia implicită */ }
      log(curent, { e: eticheta, s, ok: d.ok, k, q: text(q.qM || q.q), c: text(d.sol), a: text(d.dat), v: variante(q, text) });
    });
  }
  API.curenta = () => curent;
  const are = app => { const a = app || curent; return aplicatii().some(x => x.app === a); };

  // ---------- răspunsul robotului ----------
  // „Cum mă descurc?”, „Câte întrebări am răspuns?”, „Ce greșeli am făcut?”, „Statistici la toate aplicațiile”
  // doar întrebări despre PROGRESUL utilizatorului (persoana întâi sau comandă): „ce este un studiu statistic?” sau „câte întrebări sunt despre Spring?” rămân la aplicație
  const POTRIVIRE = /cum ma descurc|cum stau\b|cate (intrebari|raspunsuri|exercitii) (am|ai)\b|(intrebari|raspunsuri) (am )?(raspuns|dat)\b|(ce|care|cate) greseli (am|ai)\b|greselile mele|ce am gresit|progresul meu|cum am progresat|graficul (meu|cu progresul)|rezultatele mele|\bstatisticile? (mele|mea|tale|meu)\b|\bstatistici(le)? (la|pe) toate|^(vreau sa vad |da mi |arata mi )?statistici(le)?$|\b(deschide|arata|afiseaza|vezi|vreau sa vad)\b.*\bstatistici/;
  const dataRo = z => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(z || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('ro-RO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
  // „Azi” și „ultimele 7 zile” doar când spun altceva decât totalul (altfel repetă aceeași cifră)
  function perioade(r) {
    const p = [];
    if (r.sapt.n < r.n) p.push('Ultimele 7 zile: ' + r.sapt.n + ' (' + r.sapt.ok + ' corecte).');
    if (r.azi.n < r.sapt.n) p.unshift('Azi: ' + r.azi.n + ' (' + r.azi.ok + ' corecte).');
    else if (r.azi.n < r.n && !p.length) p.push('Azi: ' + r.azi.n + ' (' + r.azi.ok + ' corecte).');
    return p.join(' ');
  }
  function raspunde(q, R) {
    if (!curent || !R || !R.h) return null;
    const n = R.norm(q);
    if (!POTRIVIRE.test(n)) return null;
    const h = R.h, toate = /toate|aplicati|peste tot|total/.test(n);
    // „Deschide statisticile”: direct ecranul, fără răspuns lung
    if (/\b(deschide|arata|afiseaza|vreau sa vad|vezi)\b/.test(n) && /statistic/.test(n)) {
      if (typeof innerWidth !== 'undefined' && innerWidth < 700 && R.close) R.close();
      API.deschide({ app: curent });
      return { gasit: true, noduri: [h('div', { class: 'helper-card' }, h('button', { type: 'button', class: 'btn sec', onclick: () => { if (innerWidth < 700 && R.close) R.close(); API.deschide({ app: curent }); } }, '📊 Deschide statisticile'))] };
    }
    const lista = toate ? aplicatii() : (are(curent) ? [{ app: curent, e: eticheta }] : []);
    const deschide = app => h('button', { type: 'button', class: 'btn sec', onclick: () => { if (innerWidth < 700 && R.close) R.close(); API.deschide({ app }); } }, '📊 Deschide statisticile');
    if (!lista.length) {
      const alte = aplicatii();
      return { gasit: true, noduri: [h('div', { class: 'helper-card' },
        h('p', {}, h('b', {}, 'Încă nu ai răspuns la nimic aici.')),
        h('p', {}, 'Fă câteva exerciții sau un test și îți arăt câte ai răspuns, din ce secțiuni și ce greșeli ai făcut.'),
        alte.length ? deschide(alte[0].app) : null)] };
    }
    const doarGreseli = /greseli|greselile|gresit/.test(n);
    const noduri = lista.map(x => {
      const r = rezumat(x.app), cap = (toate ? (x.e || x.app) + ': ai' : 'Ai');
      const parti = [h('p', {}, h('b', {}, cap + ' răspuns la ' + plural(r.n, 'întrebare', 'întrebări') + ': ' + r.ok + ' corecte, ' + r.gresite + ' greșite (' + r.pct + '%).'))];
      if (!doarGreseli) {
        const pe = perioade(r); if (pe) parti.push(h('p', {}, pe));
        if (r.prima) parti.push(h('p', {}, 'Numărate de la ' + dataRo(r.prima) + (r.completa ? '' : ' (zilele mai vechi nu se mai păstrează, dar totalul le include)') + '.'));
        if (r.peZile.length > 1) parti.push(h('p', {}, 'Pe zile: ' + r.peZile.map(z => dataRo(z.zi).replace(/ \d{4}$/, '') + ' ' + z.n + ' (' + z.ok + ' corecte)').join(' · ') + '.'));
        parti.push(h('p', { class: 'helper-kind' }, '📱 Datele sunt de pe acest dispozitiv: le citesc din memoria locală a browserului (nu din cont și nu din cache-ul aplicației). Pe alt telefon sau după ce ștergi datele browserului nu apar singure; le poți muta cu „Mută pe alt aparat”, mai jos.'));
      }
      if (doarGreseli) {
        const lista2 = (tit, g) => parti.push(h('p', { class: 'helper-kind' }, tit + ' (' + g.length + ')'), g.length ? h('ul', { class: 'st-lista' }, ...g.slice(0, 5).map(z => h('li', {}, ...marcat(h, z.q), ...(z.c ? [' → ', ...marcat(h, z.c)] : []), z.n > 1 ? ' (de ' + z.n + ' ori)' : null))) : h('p', {}, 'Nicio greșeală. Bravo!'));
        lista2('Greșeli azi', r.greseliAzi); lista2('Greșeli în ultimele 7 zile', r.greseliSapt);
      }
      if (doarGreseli) parti.push(deschide(x.app));
      return h('div', { class: 'helper-card' }, ...parti);
    });
    return { gasit: true, noduri };
  }

  // ---------- ecranul de statistici ----------
  const CSS = `.st-fond{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;padding:12px;overflow:auto}
.st-fer{background:var(--card,#fff);color:var(--ink,#1f2a5a);border-radius:18px;max-width:560px;width:100%;box-shadow:0 14px 36px rgba(0,0,0,.35);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin:auto}
.st-cap{display:flex;align-items:center;gap:8px;padding:12px 16px;background:var(--accent,var(--pri,#2f6fd6));color:#fff;border-radius:18px 18px 0 0}
.st-cap h2{flex:1;margin:0;font-size:1.1rem;color:inherit}
.st-x{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:99px;width:34px;height:34px;font-size:1.1rem;cursor:pointer}
.st-corp{padding:14px 16px 18px}
.st-tab{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.st-tab button{border:2px solid var(--accent,var(--pri,#2f6fd6));background:transparent;color:inherit;border-radius:99px;padding:5px 12px;font:inherit;font-weight:700;cursor:pointer}
.st-tab button[aria-pressed=true]{background:var(--accent,var(--pri,#2f6fd6));color:#fff}
.st-cifre{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.st-cifre div{background:rgba(127,127,127,.12);border-radius:12px;padding:8px;text-align:center}
.st-cifre b{display:block;font-size:1.4rem}
.st-cifre span{font-size:.78rem;opacity:.8}
.st-corp h3{margin:14px 0 6px;font-size:1rem}
.st-rand{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:center;margin:6px 0;font-size:.92rem}
.st-bara{grid-column:1/-1;height:9px;border-radius:99px;background:rgba(127,127,127,.2);overflow:hidden}
.st-bara i{display:block;height:100%;background:var(--accent,var(--pri,#2f6fd6))}
.st-gr{border-left:4px solid #d9534f;background:rgba(217,83,79,.08);border-radius:8px;padding:6px 10px;margin:6px 0;font-size:.9rem}
.st-gr small{display:block;opacity:.85}
.st-lista{margin:.2em 0 .4em 1.1em;padding:0;font-size:.9rem}
.st-jos{display:flex;justify-content:space-between;gap:8px;margin-top:16px}
.st-jos button{border:2px solid rgba(127,127,127,.5);background:transparent;color:inherit;border-radius:10px;padding:6px 12px;font:inherit;cursor:pointer}
.st-gol{padding:18px 4px;text-align:center;opacity:.85}
.st-reia{display:block;width:100%;margin:8px 0 4px;border:0;border-radius:12px;padding:10px 14px;font:inherit;font-weight:800;cursor:pointer;background:var(--accent,var(--pri,#2f6fd6));color:#fff}
.st-mut{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.st-mut button{border:2px solid rgba(127,127,127,.5);background:transparent;color:inherit;border-radius:10px;padding:6px 12px;font:inherit;cursor:pointer}
.st-mut small{flex-basis:100%;opacity:.8}
.st-link{width:100%;box-sizing:border-box;margin-top:10px;padding:8px 10px;border-radius:10px;border:2px solid rgba(127,127,127,.5);background:transparent;color:inherit;font:inherit;font-size:.9rem}
.st-acti button:disabled{opacity:.5;cursor:default}
.st-card{background:rgba(127,127,127,.12);border-radius:14px;padding:12px 14px;margin:8px 0}
.st-card b{display:block;font-size:1.05rem;margin-bottom:4px}
.st-acti{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.st-acti button{flex:1;min-width:120px;border:2px solid var(--accent,var(--pri,#2f6fd6));background:transparent;color:var(--accent,var(--pri,#2f6fd6));border-radius:12px;padding:9px 12px;font:inherit;font-weight:800;cursor:pointer}
.st-acti button.pl{background:var(--accent,var(--pri,#2f6fd6));color:#fff}
.st-var{display:grid;gap:8px;margin-top:10px}
.st-var button{border:2px solid rgba(127,127,127,.5);background:transparent;color:inherit;border-radius:12px;padding:10px 12px;font:inherit;text-align:left;cursor:pointer}
.st-var button:disabled{cursor:default;opacity:1}
.st-var .da{border-color:#2b8a3e;background:rgba(43,138,62,.18)}
.st-var .nu{border-color:#d9534f;background:rgba(217,83,79,.18)}
.st-graf{position:relative;margin:4px 0 2px;touch-action:pan-y;border-radius:8px}
.st-graf svg{display:block;max-width:100%}
.st-gr0{stroke:currentColor;stroke-opacity:.16}
.st-fir{stroke:currentColor;stroke-opacity:.45}
.st-ax{font-size:11px;fill:currentColor;opacity:.75}
.st-ti{font-size:12px;font-weight:600;fill:currentColor}
.st-val{font-size:13px;font-weight:700;fill:currentColor}
.st-col{fill:var(--accent,var(--pri,#2f6fd6))}
.st-lin{fill:none;stroke:var(--accent,var(--pri,#2f6fd6));stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.st-pct{fill:var(--accent,var(--pri,#2f6fd6));stroke:var(--card,#fff);stroke-width:2;paint-order:stroke}
.st-bula{position:absolute;top:26px;pointer-events:none;background:var(--card,#fff);color:inherit;border:1px solid rgba(127,127,127,.5);border-radius:10px;padding:6px 10px;font-size:.82rem;line-height:1.35;box-shadow:0 4px 14px rgba(0,0,0,.2);white-space:nowrap}
.st-bula b,.st-bula span{display:block}
.st-bula[hidden]{display:none}
.st-cifrele summary{cursor:pointer;font-size:.9rem;font-weight:600;padding:6px 0}
.st-pliat{margin-top:10px}.st-pliat>summary{font-size:1rem;font-weight:800;padding:8px 0}
@media print{.st-fond{position:static;background:none}.st-x,.st-jos,.st-tab,.st-reia,.st-mut,.st-acti{display:none}}
@media print{body:has(>.st-fond)>:not(.st-fond){display:none!important}}`;

  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at, text) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text != null) e.textContent = text; return e; };
  function grafic(app, h, vedere, setV) {
    const poate = vederi(app), v = poate.includes(vedere) ? vedere : poate[poate.length > 1 ? 1 : 0], date = serie(app, v), cu = date.filter(x => x.n);
    const cap = [h('h3', {}, 'Progresul în timp')], c = comparatie(app);
    if (c) cap.push(h('p', {}, 'În ultimele 7 zile: ', h('b', {}, c.acum + '% corecte'), '. În cele 7 zile dinainte: ' + c.inainte + '%.' + (c.acum >= c.inainte + 3 ? ' Crești!' : '')));
    if (poate.length > 1) cap.push(h('div', { class: 'st-tab' }, ...poate.map(k => h('button', { type: 'button', 'aria-pressed': String(k === v), onclick: () => setV(k) }, VEDERI[k]))));
    const cutie = h('div', { class: 'st-graf', tabindex: '0', role: 'img', 'aria-label': 'Grafic, ' + VEDERI[v] + ': ' + (cu.length ? cu.map(x => x.nume + ' ' + proc(x.ok, x.n) + '% din ' + x.n).join('; ') : 'niciun răspuns') + '.' });
    let latime = 0, ales = -1;
    const S = 34, D = 10, R1 = [24, 124], R2 = [160, 216], H = 238; // marginile, cele două benzi (sus, jos) și înălțimea
    function deseneaza() {
      latime = cutie.clientWidth || 340;
      const W = Math.max(220, latime), pas = (W - S - D) / date.length, x = i => S + pas * (i + .5);
      const y1 = p => R1[1] - (R1[1] - R1[0]) * p / 100, max = Math.max(...date.map(d => d.n), 1);
      const rot = [2, 4, 5, 10, 20, 40, 50, 100, 200, 400, 500, 1000, 2000, 5000].find(m => m >= max) || max, y2 = n => R2[1] - (R2[1] - R2[0]) * n / rot;
      const svg = sv('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' });
      const linie = (y, t) => svg.append(sv('line', { x1: S, x2: W - D, y1: y, y2: y, class: 'st-gr0' }), sv('text', { x: S - 6, y: y + 4, 'text-anchor': 'end', class: 'st-ax' }, t));
      svg.append(sv('text', { x: 0, y: 11, class: 'st-ti' }, 'Cât la sută ai răspuns corect'), sv('text', { x: 0, y: 147, class: 'st-ti' }, 'Câte răspunsuri ai dat'));
      [0, 50, 100].forEach(p => linie(y1(p), p + '%')); [0, rot].forEach(n => linie(y2(n), String(n)));
      const fir = sv('line', { y1: R1[0], y2: R2[1], class: 'st-fir', visibility: 'hidden' }); svg.append(fir);
      const lat = Math.min(24, Math.max(3, pas - 2));
      date.forEach((d, i) => { if (!d.n) return; const t = Math.min(y2(d.n), R2[1] - 2), r = Math.min(4, lat / 2, R2[1] - t), a = x(i) - lat / 2, b = a + lat;
        svg.append(sv('path', { class: 'st-col', d: `M${a} ${R2[1]}V${t + r}Q${a} ${t} ${a + r} ${t}H${b - r}Q${b} ${t} ${b} ${t + r}V${R2[1]}Z` })); });
      const p = date.map((d, i) => d.n ? [x(i), y1(proc(d.ok, d.n))] : null).filter(Boolean);
      if (p.length > 1) svg.append(sv('path', { class: 'st-lin', d: 'M' + p.map(q => q.join(' ')).join('L') }));
      p.forEach(q => svg.append(sv('circle', { cx: q[0], cy: q[1], r: 4, class: 'st-pct' })));
      if (p.length) { const u = cu[cu.length - 1], [ux, uy] = p[p.length - 1], val = proc(u.ok, u.n), coboara = p.length > 1 && p[p.length - 2][1] < uy; svg.append(sv('text', { x: Math.min(ux, W - 18), y: (val > 85 || coboara) && val > 20 ? uy + 18 : uy - 9, 'text-anchor': 'middle', class: 'st-val' }, val + '%')); }
      const rar = Math.ceil(50 / pas);
      date.forEach((d, i) => { if ((date.length - 1 - i) % rar === 0 && x(i) > S + 8) svg.append(sv('text', { x: Math.min(x(i), W - 18), y: H - 6, 'text-anchor': 'middle', class: 'st-ax' }, d.eticheta)); });
      const bula = h('div', { class: 'st-bula', hidden: '' });
      const alege = i => {
        ales = i; if (i < 0) { bula.hidden = true; fir.setAttribute('visibility', 'hidden'); return; }
        const d = date[i];
        bula.replaceChildren(h('b', {}, d.n ? proc(d.ok, d.n) + '% corecte' : 'Niciun răspuns'), ...(d.n ? [h('span', {}, d.ok + ' din ' + plural(d.n, 'răspuns', 'răspunsuri'))] : []), h('span', {}, d.nume));
        bula.hidden = false; fir.setAttribute('x1', x(i)); fir.setAttribute('x2', x(i)); fir.setAttribute('visibility', 'visible');
        const l = bula.offsetWidth || 120; bula.style.left = Math.max(0, Math.min(W - l, x(i) < W / 2 ? x(i) + 10 : x(i) - l - 10)) + 'px';
      };
      const dela = e => { const r = svg.getBoundingClientRect(); alege(Math.max(0, Math.min(date.length - 1, Math.floor((e.clientX - r.left - S) / pas)))); };
      cutie.onpointermove = dela; cutie.onpointerdown = dela; cutie.onpointerleave = e => { if (e.pointerType === 'mouse') alege(-1); }; cutie.onblur = () => alege(-1);
      cutie.onkeydown = e => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!m) return; e.preventDefault(); alege(ales < 0 ? date.length - 1 : Math.max(0, Math.min(date.length - 1, ales + m))); };
      cutie.replaceChildren(svg, bula);
    }
    deseneaza();
    // la rotirea telefonului sau când fereastra se îngustează, graficul se redesenează la noua lățime
    if (root.ResizeObserver) new ResizeObserver(() => { if (cutie.clientWidth && Math.abs(cutie.clientWidth - latime) > 2) deseneaza(); }).observe(cutie);
    const tabel = h('details', { class: 'st-cifrele' }, h('summary', {}, 'Vezi cifrele'), ...cu.slice().reverse().map(d => h('div', { class: 'st-rand' }, h('span', {}, d.nume), h('b', {}, d.ok + '/' + d.n + ' · ' + proc(d.ok, d.n) + '%'))));
    return [...cap, cutie, tabel];
  }

  function ecran(f, app, h, redeseneaza, perioada, setP, pornesteReluare, vedere, setV, deschise) {
    const pliat = (k, titlu, ...kids) => h('details', Object.assign({ class: 'st-cifrele st-pliat', ontoggle: e => { deschise[k] = e.target.open; } }, deschise[k] ? { open: '' } : {}), h('summary', {}, titlu), ...kids);
    const r = rezumat(app);
    const corp = [];
    if (!r.n) { corp.push(h('div', { class: 'st-gol' }, 'Încă nu ai răspuns la nimic în această aplicație. Fă un exercițiu sau un test și revino.')); return corp; }
    corp.push(h('div', { class: 'st-cifre' },
      h('div', {}, h('b', {}, String(r.n)), h('span', {}, 'răspunsuri')),
      h('div', {}, h('b', {}, String(r.ok)), h('span', {}, 'corecte')),
      h('div', {}, h('b', {}, r.pct + '%'), h('span', {}, 'reușită'))));
    corp.push(h('p', {}, [perioade(r), 'Greșite în total: ' + r.gresite + '.'].filter(Boolean).join(' ')));
    if (r.prima) corp.push(h('p', {}, h('b', {}, 'Numărate de la ' + dataRo(r.prima)), r.completa ? '.' : ' (zilele mai vechi nu se mai păstrează, dar totalul le include).'));
    if (r.peZile.length > 1) {
      corp.push(...grafic(app, h, vedere, setV));
    } else corp.push(h('p', {}, h('small', {}, '📈 Graficul cu progresul în timp apare după a doua zi de exersat.')));
    corp.push(h('p', { class: 'st-gol' }, '📱 Datele sunt de pe acest dispozitiv: sunt citite din memoria locală a browserului (nu din cont și nu din cache-ul aplicației). Pe alt telefon sau după ce ștergi datele browserului nu apar singure; le poți muta cu „Mută pe alt aparat”, mai jos.'));
    if (r.sectiuni.length) {
      corp.push(pliat('sectiuni', 'Pe secțiuni (' + r.sectiuni.length + ')', ...r.sectiuni.map(s => h('div', { class: 'st-rand' }, h('span', {}, s.s), h('b', {}, s.ok + '/' + s.n + ' · ' + s.pct + '%'),
        h('div', { class: 'st-bara', role: 'img', 'aria-label': s.s + ': ' + s.pct + '% corecte' }, h('i', { style: 'width:' + s.pct + '%' }))))));
    }
    const P = { azi: ['Azi', r.greseliAzi, 'Nicio greșeală azi. Bravo!'], sapt: ['Ultimele 7 zile', r.greseliSapt, 'Nicio greșeală în ultimele 7 zile. Bravo!'], toate: ['De reluat', r.deReluat.filter(g => !g.m || r.scadente.includes(g)), 'Nicio greșeală de reluat. Bravo!'] };
    const per = P[perioada] ? perioada : 'toate', lg = P[per][1];
    corp.push(h('h3', {}, 'Greșeli'));
    if (r.scadente.length) corp.push(h('button', { type: 'button', class: 'st-reia', onclick: pornesteReluare }, '🔁 Reia greșelile (' + Math.min(r.scadente.length, 20) + ')'));
    else if (r.deReluat.length) corp.push(h('p', { class: 'st-gol' }, (r.deReluat.every(g => g.m) ? 'Toate greșelile sunt stăpânite 🎉' + (r.urmatoarea ? ' Verificăm dacă le mai știi ' : '') : 'Nimic de reluat acum. Următoarea reluare: ') + (r.urmatoarea ? new Date(r.urmatoarea).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' }) + '.' : '')));
    const lista = [h('div', { class: 'st-tab' }, ...Object.keys(P).map(k => h('button', { type: 'button', 'aria-pressed': String(k === per), onclick: () => { setP(k); redeseneaza(); } }, P[k][0] + ' (' + P[k][1].length + ')')))];
    if (!lg.length) lista.push(h('div', { class: 'st-gol' }, P[per][2]));
    lg.slice(0, 30).forEach(g => lista.push(h('div', { class: 'st-gr' }, h('b', {}, ...marcat(h, g.q)),
      g.a ? h('small', {}, 'Ai răspuns: ', ...marcat(h, g.a)) : null, g.c ? h('small', {}, 'Corect: ', ...marcat(h, g.c)) : null,
      h('small', {}, g.s + (g.n > 1 ? ' · greșită de ' + g.n + ' ori' : '') + (g.m ? ' · stăpânită ✔' : g.r ? ' · corectată între timp' : '')))));
    corp.push(pliat('greseli', 'Vezi greșelile', ...lista));
    return corp;
  }
  function deschide(o) {
    o = o || {};
    const apps = aplicatii(); let app = o.app || curent || (apps[0] && apps[0].app);
    const h = (tag, at, ...kids) => { const e = document.createElement(tag); for (const k in at || {}) { if (k.startsWith('on')) e[k] = at[k]; else e.setAttribute(k, at[k]); } kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); }); return e; };
    if (!document.getElementById('statistici-css')) document.head.append(h('style', { id: 'statistici-css' }, CSS));
    if (inchideAcum) inchideAcum(); // ferestrele vechi se închid corect (cu tot cu listener), nu doar se scot din pagină
    const vechi = document.querySelector('.st-fond'); if (vechi) vechi.remove();
    const fond = h('div', { class: 'st-fond' }), fer = h('div', { class: 'st-fer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Statistici' });
    const inainte = document.activeElement; // unde se întoarce focusul la închidere
    const inchide = () => { const era = fond.contains(document.activeElement); fond.remove(); if (era && inainte && inainte.isConnected && inainte.focus) inainte.focus({ preventScroll: true }); document.removeEventListener('keydown', tasta, true); if (inchideAcum === inchide) inchideAcum = null; };
    // Escape închide doar statisticile: robotul (care ascultă tot pe document) vede defaultPrevented și rămâne cum e
    const tasta = e => { if (e.key === 'Escape') { e.preventDefault(); inchide(); return; }
      if (e.key !== 'Tab') return; // Tab rămâne în fereastră
      const b = [...fer.querySelectorAll('button')], prim = b[0], ultim = b[b.length - 1], a = document.activeElement;
      if (e.shiftKey ? a === prim || !fer.contains(a) : a === ultim || !fer.contains(a)) { e.preventDefault(); (e.shiftKey ? ultim : prim).focus(); } };
    inchideAcum = inchide;
    const corp = h('div', { class: 'st-corp' }); let perioada = 'azi', vedere = null, reia = null, muta = false; const deschise = {};
    function pornesteReluare() {
      const lista = rezumat(app).scadente.slice(0, 20).map(g => g.k);
      if (lista.length) { reia = { app, lista, i: 0, stiute: 0, nu: 0, arata: false, ales: null }; deseneaza(); }
    }
    // ecranul de reluare: întrebarea, „arată răspunsul”, apoi „știam / nu știam”
    function sesiune() {
      const iesire = h('button', { type: 'button', onclick: () => { reia = null; deseneaza(); } }, reia.i >= reia.lista.length ? '← Înapoi la statistici' : 'Ieși din reluare');
      if (reia.i >= reia.lista.length) {
        return [h('h3', {}, 'Reluare încheiată'), h('div', { class: 'st-card' }, h('b', {}, reia.stiute + ' știute, ' + reia.nu + ' de mai repetat'),
          h('small', {}, reia.nu ? 'Cele neștiute revin mâine; cele știute, peste câteva zile.' : 'Bravo! Cele știute mai revin de câteva ori, tot mai rar, ca să rămână în minte.')), h('div', { class: 'st-acti' }, iesire)];
      }
      const g = citeste(reia.app).g.find(x => x.k === reia.lista[reia.i]);
      if (!g) { reia.i++; return sesiune(); }
      if (reia.k !== g.k) { reia.k = g.k; reia.tarziu = !!g.m; } // cum era înainte de răspuns
      const noteaza = stiut => { reluare(reia.app, g.k, stiut); if (stiut) reia.stiute++; else reia.nu++; };
      const mai = () => { reia.i++; reia.arata = false; reia.ales = null; deseneaza(); };
      const urm = stiut => () => { noteaza(stiut); mai(); };
      const v = g.v || {}, cap = h('p', { class: 'helper-kind' }, (reia.tarziu ? 'O mai știi? · ' : 'Reluare · ') + (reia.i + 1) + ' din ' + reia.lista.length);
      const figura = v.f ? h('small', {}, '🖼 Întrebarea are și o figură: o vezi în aplicație.') : null;
      const enunt = [h('b', {}, ...marcat(h, g.q)), h('small', {}, g.s || ''), figura];
      if (seApasa(g)) { // grilă, adevărat/fals: elevul alege, iar aplicația verifică
        const ales = reia.ales, gata = ales != null, bun = gata && v.o[ales] === g.c;
        const alege = i => () => { reia.ales = i; noteaza(v.o[i] === g.c); deseneaza(); };
        return [cap, h('div', { class: 'st-card' }, ...enunt),
          h('div', { class: 'st-var' }, ...v.o.map((x, i) => h('button', Object.assign({ type: 'button', class: gata && x === g.c ? 'da' : i === ales ? 'nu' : '', onclick: alege(i) }, gata ? { disabled: '' } : {}),
            ...marcat(h, x), gata && x === g.c ? ' ✓' : i === ales ? ' ✗' : null))),
          gata ? h('p', { role: 'status' }, h('b', {}, bun ? '✅ Corect!' : ales < 0 ? 'Răspunsul corect: ' : '❌ Nu chiar. Răspunsul corect: '), ...(bun ? [] : marcat(h, g.c))) : null,
          h('div', { class: 'st-acti' }, gata ? h('button', { type: 'button', class: 'pl', onclick: mai }, 'Mai departe →') : h('button', { type: 'button', onclick: alege(-1) }, '🤔 Nu știu'), iesire)];
      }
      const liste = v.o ? [h('ul', { class: 'st-lista' }, ...v.o.map(x => h('li', {}, ...marcat(h, x))))]
        : v.l ? [h('p', {}, ...v.l.flatMap((x, i) => [i ? ' · ' : '', ...marcat(h, x)])), h('p', {}, h('small', {}, 'De ales dintre: '), ...v.r.flatMap((x, i) => [i ? ' · ' : '', ...marcat(h, x)]))] : [];
      return [cap,
        h('div', { class: 'st-card' }, ...enunt, ...liste,
          reia.arata ? h('p', {}, ...(g.c ? ['Corect: ', ...marcat(h, g.c)] : ['Răspunsul îl găsești în aplicație, la această întrebare.'])) : null,
          reia.arata && g.a ? h('small', {}, 'Data trecută ai răspuns: ', ...marcat(h, g.a)) : null),
        h('div', { class: 'st-acti' }, ...(reia.arata
          ? [h('button', { type: 'button', class: 'pl', onclick: urm(true) }, '✅ Știam'), h('button', { type: 'button', onclick: urm(false) }, '❌ Nu știam')]
          : [h('button', { type: 'button', class: 'pl', onclick: () => { reia.arata = true; deseneaza(); } }, '👀 Arată răspunsul')]), iesire)];
    }
    function descarca() {
      const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(exportaProgres())], { type: 'application/json' })), download: 'progres-talantul-' + azi(new Date()) + '.json' });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      noteazaSalvarea(); pastreazaDatele(); deseneaza();
    }
    function incarca() {
      const inp = h('input', { type: 'file', accept: '.json,application/json' });
      inp.onchange = () => {
        const fis = inp.files && inp.files[0]; if (!fis) return;
        const cit = new FileReader();
        cit.onload = () => {
          let o = null; try { o = JSON.parse(String(cit.result)); } catch (e) { /* mesaj mai jos */ }
          primeste(o);
        };
        cit.readAsText(fis);
      };
      inp.click();
    }
    // „Mută pe alt aparat”: linkul se pregătește întâi, ca butoanele să copieze sau să trimită direct (telefonul cere asta)
    function mutarea() {
      const camp = h('input', { type: 'text', readonly: '', class: 'st-link', 'aria-label': 'Linkul cu progresul', value: 'Se pregătește…', onfocus: () => camp.select() }), stare = h('p', { role: 'status' }), lung = h('small', { hidden: '' }, 'Linkul e lung și unele aplicații de mesaje îl pot tăia. Dacă nu se deschide bine, folosește „Salvează progresul”.');
      const copiaza = h('button', { type: 'button', class: 'pl', disabled: '', onclick: async () => {
        try { await navigator.clipboard.writeText(camp.value); noteazaSalvarea(); pastreazaDatele(); stare.textContent = '✓ Linkul e copiat. Lipește-l într-un mesaj către tine.'; } catch (e) { camp.focus(); camp.select(); stare.textContent = 'Linkul e selectat: copiază-l de aici.'; }
      } }, '📋 Copiază linkul');
      const trimite = navigator.share ? h('button', { type: 'button', disabled: '', onclick: () => { navigator.share({ title: 'Progresul meu', url: camp.value }).then(() => noteazaSalvarea()).catch(() => {}); } }, '📤 Trimite') : null;
      impacheteaza(JSON.stringify(exportaProgres())).then(c => {
        camp.value = new URL('/', /^http/.test(location.href) ? location.href : 'https://talantul-in-negot.github.io/').href + '#progres=' + c;
        [copiaza, trimite].forEach(b => { if (b) b.disabled = false; }); lung.hidden = c.length < 2e4;
      }, () => { camp.value = ''; stare.textContent = 'Nu am putut face linkul. Folosește „Salvează progresul”.'; });
      return [h('h3', {}, 'Mută progresul pe alt aparat'), h('div', { class: 'st-card' }, h('p', {}, '1. Copiază linkul și trimite-ți-l: pe e-mail sau într-un mesaj către tine.'), h('p', {}, '2. Deschide-l pe celălalt aparat, în browserul în care înveți.'), h('p', {}, '3. Confirmă. Progresul de acolo se înlocuiește cu acesta.')),
        camp, h('div', { class: 'st-acti' }, copiaza, trimite, h('button', { type: 'button', onclick: () => { muta = false; deseneaza(); } }, '← Înapoi')), stare, lung,
        h('small', {}, 'Cine are linkul poate vedea progresul, așa că nu îl trimite altcuiva. Progresul nu se mută singur mai departe: dacă înveți pe ambele aparate, mută-l din nou. Nu cuprinde contul din „Citim împreună” și nici baza aplicației de germană.')];
    }
    // după redesenare, focusul rămâne pe butonul cu același nume (sau pe primul), nu iese din fereastră
    function deseneaza() {
      const a = document.activeElement, nume = corp.contains(a) ? a.textContent : null;
      umple();
      if (nume != null) { const b = [...corp.querySelectorAll('button:not(:disabled)')]; const t = b.find(x => x.textContent === nume) || b[0]; if (t) t.focus({ preventScroll: true }); }
    }
    function umple() {
      const lista = aplicatii();
      const taburi = lista.length > 1 && !(o.app || curent) ? h('div', { class: 'st-tab' }, ...lista.map(x => h('button', { type: 'button', 'aria-pressed': String(x.app === app), onclick: () => { app = x.app; deseneaza(); } }, x.e))) : null;
      const r = rezumat(app);
      const mut = h('div', { class: 'st-mut' }, h('button', { type: 'button', onclick: () => { muta = true; deseneaza(); } }, '📱 Mută pe alt aparat'), h('button', { type: 'button', onclick: descarca }, '⬇ Salvează progresul'), h('button', { type: 'button', onclick: incarca }, '⬆ Încarcă progres'),
        progresInainte() ? h('button', { type: 'button', onclick: inapoiLaVechi }, '↩ Pune la loc progresul dinainte') : null,
        r.n || citesteSalvarea().z ? h('small', { class: 'st-salvat' }, citesteSalvarea().z ? 'Ultima copie: ' + (zileIntre(citesteSalvarea().z, new Date()) > 0 ? 'acum ' + plural(zileIntre(citesteSalvarea().z, new Date()), 'zi', 'zile') : 'azi') + '.' : 'Nu ai încă o copie. Progresul stă numai în acest browser.') : null,
        h('small', {}, 'Fișierul se păstrează la tine; îl poți încărca pe alt telefon sau browser. Nu cuprinde contul din „Citim împreună” și nici baza aplicației de germană.'));
      if (muta) { corp.replaceChildren(...mutarea()); return; }
      if (reia) { corp.replaceChildren(...sesiune().filter(Boolean)); return; }
      corp.replaceChildren(...[taburi, ...ecran(fer, app, h, deseneaza, perioada, k => { perioada = k; }, pornesteReluare, vedere, k => { vedere = k; deseneaza(); }, deschise),
        r.n ? h('div', { class: 'st-jos' }, h('button', { type: 'button', onclick: () => { corp.querySelectorAll('details').forEach(d => { d.open = true; }); window.print(); } }, '🖨️ Tipărește'),
          h('button', { type: 'button', onclick: () => { if (confirm('Ștergi statisticile pentru ' + (r.e || app) + '? Nu se poate anula.')) { sterge(app); if (!(o.app || curent)) { const ramase = aplicatii(); app = ramase[0] ? ramase[0].app : app; } deseneaza(); } } }, 'Șterge statisticile')) : null, mut].filter(Boolean));
    }
    fer.append(h('div', { class: 'st-cap' }, h('h2', {}, '📊 Statisticile tale'), h('button', { type: 'button', class: 'st-x', 'aria-label': 'Închide', onclick: inchide }, '✕')), corp);
    fond.append(fer); fond.addEventListener('click', e => { if (e.target === fond) inchide(); });
    document.addEventListener('keydown', tasta, true);
    document.body.append(fond); deseneaza();
    if (o.reia) pornesteReluare();
    fer.querySelector('.st-x').focus();
  }

  // progresul venit dintr-un fișier sau dintr-un link: elevul vede ce înlocuiește, apoi confirmă
  function primeste(o) {
    if (!o || o.de !== 'talantul' || !eObiect(o.chei)) { alert('Acesta nu este un progres salvat din aplicațiile Talantul.'); return; }
    const d = o.la ? new Date(o.la) : null, cand = d && !isNaN(d) ? d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }) : 'o dată necunoscută';
    const nr = n => plural(n, 'răspuns', 'răspunsuri');
    if (!confirm('Încarci progresul salvat la ' + cand + '? Are ' + nr(cateRaspunsuri(o.chei)) + '. Pe acest aparat ai ' + nr(cateRaspunsuri(exportaProgres().chei)) + ', iar progresul de aici va fi înlocuit.')) return;
    const rez = importaProgres(o);
    if (!rez.ok) { alert(rez.eroare); return; }
    alert('Progresul a fost încărcat.' + (rez.inapoi ? ' Dacă te răzgândești, îl găsești pe cel dinainte la statistici: „Pune la loc progresul dinainte”.' : '')); location.reload();
  }
  function inapoiLaVechi() {
    const o = progresInainte(); if (!o || !confirm('Pui la loc progresul de dinainte de încărcarea din ' + new Date(o.la).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' }) + '? Cel de acum se pierde.')) return;
    if (puneLaLoc()) location.reload(); else alert('Nu am putut pune progresul la loc.');
  }
  // linkul de mutare deschis aici; dispare din adresă, ca o reîncărcare să nu întrebe iar
  async function dinLink() {
    const c = /^#progres=([zj][\w-]+)/.exec(location.hash); if (!c) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    let o = null; try { o = JSON.parse(await despacheteaza(c[1])); } catch (e) { alert('Linkul cu progresul nu e întreg sau browserul e prea vechi. Încearcă din nou sau folosește fișierul de la „Salvează progresul”.'); return; }
    primeste(o);
  }
  if (/^#progres=/.test(location.hash)) { if (document.readyState === 'complete') dinLink(); else addEventListener('load', dinLink); }
  addEventListener('hashchange', dinLink);

  Object.assign(API, { start, are, raspunde, deschide });
  root.Statistici = API;
})(typeof window !== 'undefined' ? window : globalThis);
