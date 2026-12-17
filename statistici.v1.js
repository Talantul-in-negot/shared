/* Statistici v1 — jurnalul comun al răspunsurilor din aplicațiile Talantul în negoț.
 *
 * Câte întrebări ai răspuns, din ce secțiuni, care au fost greșelile. Totul rămâne în browser (localStorage,
 * cheia `stat:<aplicație>`), pe același site, deci orice aplicație le vede pe toate. Nimic nu pleacă în rețea.
 *
 * În aplicație:
 *   <script src="https://talantul-in-negot.github.io/shared/statistici.v1.js?v=1"></script>   (înaintea robotelului)
 *   Statistici.start({ app: 'ro', eticheta: 'Română', sectiune: q => q.key })
 *     - ascultă evenimentul 'exercitii:raspuns' al playerului comun (shared/exercitii.v1.js) și jurnalizează singur.
 *   Statistici.log('interviu', { e: 'Interviu', s: 'Java', ok: false, q: 'text întrebare', c: 'răspuns corect', a: 'răspuns dat' })
 *     - pentru aplicațiile care nu folosesc playerul.
 *
 * Interogare:
 *   Statistici.rezumat(app)  → { n, ok, gresite, pct, azi, sapt, sectiuni: [{ s, n, ok, gresite, pct }], deReluat: [{ q, c, a, s, n }] }
 *   Statistici.aplicatii()   → [{ app, e, n }]  (cele cu răspunsuri)
 *   Statistici.deschide({ app }) → ecranul de statistici (fereastră cu tabel și bare pe secțiuni)
 *   Statistici.raspunde(întrebare, Robotel) → carduri pentru robot („Cum mă descurc?”, „Ce greșeli am făcut?”), altfel null;
 *     motorul robotelului îl cheamă singur dacă modulul e încărcat.
 *
 * Ce se păstrează (mic, ca să nu umple localStorage, partajat de toate aplicațiile): totaluri, câte un contor pe
 * secțiune, ultimele 90 de zile, cel mult 120 de întrebări greșite (cu răspunsul corect și cel dat). */
(function (root) {
  'use strict';

  const PREFIX = 'stat:', MAX_GRESELI = 120, MAX_ZILE = 90, CUT = 160;

  const azi = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const taie = (s, n = CUT) => { s = String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  // „1 întrebare”, „5 întrebări”, „21 de întrebări”
  const plural = (n, sg, pl) => n === 1 ? '1 ' + sg : n === 0 || (n % 100 > 0 && n % 100 < 20) ? n + ' ' + pl : n + ' de ' + pl;
  const proc = (ok, n) => n ? Math.round(100 * ok / n) : 0;

  // ---------- stocare ----------
  const depozit = () => { try { return root.localStorage || null; } catch (e) { return null; } };
  const gol = () => ({ e: '', p: '', n: 0, ok: 0, s: {}, z: {}, g: [] });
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
      if (Array.isArray(o.g)) d.g = o.g.filter(x => x && typeof x.q === 'string' && typeof x.k === 'string').slice(0, MAX_GRESELI);
      return d;
    } catch (e) { return gol(); } // date stricate: pornim de la zero, fără să stricăm aplicația
  }
  function scrie(app, d) { try { depozit().setItem(PREFIX + app, JSON.stringify(d)); } catch (e) { /* fără stocare: doar în sesiune */ } }

  // ---------- jurnalul (logică pură) ----------
  function aplica(d, ev, now) {
    const ok = !!ev.ok, s = taie(ev.s || 'General', 60) || 'General';
    if (!d.p) d.p = Object.keys(d.z).sort()[0] || azi(now); // prima zi cunoscută (la date vechi: cea mai veche zi păstrată)
    d.n++; if (ok) d.ok++;
    const a = d.s[s] || (d.s[s] = [0, 0]); a[0]++; if (ok) a[1]++;
    const z = azi(now), zz = d.z[z] || (d.z[z] = [0, 0]); zz[0]++; if (ok) zz[1]++;
    const zile = Object.keys(d.z).sort(); while (zile.length > MAX_ZILE) delete d.z[zile.shift()];
    const q = taie(ev.q), k = norm(q).slice(0, 80);
    if (k) {
      const i = d.g.findIndex(x => x.k === k);
      if (!ok) {
        const g = i >= 0 ? d.g.splice(i, 1)[0] : { k, q, c: '', a: '', s, n: 0 };
        g.n++; g.t = now.getTime(); g.r = false; g.s = s; g.q = q;
        if (ev.c != null) g.c = taie(ev.c); if (ev.a != null) g.a = taie(ev.a);
        d.g.unshift(g); if (d.g.length > MAX_GRESELI) d.g.length = MAX_GRESELI;
      } else if (i >= 0) d.g[i].r = true; // răspunsă corect după greșeală: nu mai e „de reluat”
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
      toateGresite: d.g.length, greseliAzi: dela(1), greseliSapt: dela(7),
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
  function sterge(app) { try { depozit().removeItem(PREFIX + app); } catch (e) { /* nimic */ } }

  const API = { v: 1, log, rezumat, aplicatii, sterge, norm, plural, taie, azi, _aplica: aplica, _citeste: citeste };
  if (typeof document === 'undefined') { // în node: doar logica, pentru teste
    API.raspunde = () => null; API.deschide = () => {}; API.start = () => {}; API.are = () => false;
    if (typeof module !== 'undefined') module.exports = API;
    return;
  }

  // ---------- pornirea în aplicație ----------
  let curent = null, eticheta = '', inchideAcum = null;
  function start(cfg) {
    curent = cfg.app; eticheta = cfg.eticheta || cfg.app;
    if (cfg.player === false) return;
    document.addEventListener('exercitii:raspuns', e => {
      const d = e.detail || {}, q = d.q || {};
      let s = null; try { s = cfg.sectiune ? cfg.sectiune(q) : (q.sectiune || q.sec || q.cat); } catch (x) { /* secțiunea rămâne „General” */ }
      log(curent, { e: eticheta, s, ok: d.ok, q: q.qM || q.q, c: d.sol, a: d.dat });
    });
  }
  const are = app => { const a = app || curent; return aplicatii().some(x => x.app === a); };

  // ---------- răspunsul robotului ----------
  // „Cum mă descurc?”, „Câte întrebări am răspuns?”, „Ce greșeli am făcut?”, „Statistici la toate aplicațiile”
  // doar întrebări despre PROGRESUL utilizatorului (persoana întâi sau comandă): „ce este un studiu statistic?” sau „câte întrebări sunt despre Spring?” rămân la aplicație
  const POTRIVIRE = /cum ma descurc|cum stau\b|cate (intrebari|raspunsuri|exercitii) (am|ai)\b|(intrebari|raspunsuri) (am )?(raspuns|dat)\b|(ce|care|cate) greseli (am|ai)\b|greselile mele|ce am gresit|rezultatele mele|\bstatisticile? (mele|mea|tale|meu)\b|\bstatistici(le)? (la|pe) toate|^(vreau sa vad |da mi |arata mi )?statistici(le)?$|\b(deschide|arata|afiseaza|vezi|vreau sa vad)\b.*\bstatistici/;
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
      return { gasit: true, noduri: [h('div', { class: 'helper-card' }, h('p', {}, '📊 Am deschis statisticile.'))] };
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
        parti.push(h('p', { class: 'helper-kind' }, '📱 Datele sunt de pe acest dispozitiv: le citesc din memoria locală a browserului (nu din cont și nu din cache-ul aplicației). Pe alt telefon sau după ce ștergi datele browserului, nu apar.'));
      }
      if (doarGreseli) {
        const lista2 = (tit, g) => parti.push(h('p', { class: 'helper-kind' }, tit + ' (' + g.length + ')'), g.length ? h('ul', { class: 'st-lista' }, ...g.slice(0, 5).map(z => h('li', {}, z.q + (z.c ? ' → ' + z.c : '') + (z.n > 1 ? ' (de ' + z.n + ' ori)' : '')))) : h('p', {}, 'Nicio greșeală. Bravo!'));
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
.st-tab button{border:2px solid var(--accent,var(--pri,#2f6fd6));background:transparent;color:var(--accent,var(--pri,#2f6fd6));border-radius:99px;padding:5px 12px;font:inherit;font-weight:700;cursor:pointer}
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
@media print{.st-fond{position:static;background:none}.st-x,.st-jos,.st-tab{display:none}}`;

  function ecran(f, app, h, redeseneaza, perioada, setP) {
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
      corp.push(h('h3', {}, 'Pe zile'));
      r.peZile.forEach(z => corp.push(h('div', { class: 'st-rand' }, h('span', {}, dataRo(z.zi)), h('b', {}, z.ok + '/' + z.n + ' · ' + proc(z.ok, z.n) + '%'))));
    }
    corp.push(h('p', { class: 'st-gol' }, '📱 Datele sunt de pe acest dispozitiv: sunt citite din memoria locală a browserului (nu din cont și nu din cache-ul aplicației). Pe alt telefon sau după ce ștergi datele browserului, nu apar.'));
    if (r.sectiuni.length) {
      corp.push(h('h3', {}, 'Pe secțiuni'));
      r.sectiuni.forEach(s => corp.push(h('div', { class: 'st-rand' }, h('span', {}, s.s), h('b', {}, s.ok + '/' + s.n + ' · ' + s.pct + '%'),
        h('div', { class: 'st-bara', role: 'img', 'aria-label': s.s + ': ' + s.pct + '% corecte' }, h('i', { style: 'width:' + s.pct + '%' })))));
    }
    const P = { azi: ['Azi', r.greseliAzi, 'Nicio greșeală azi. Bravo!'], sapt: ['Ultimele 7 zile', r.greseliSapt, 'Nicio greșeală în ultimele 7 zile. Bravo!'], toate: ['De reluat', r.deReluat, 'Nicio greșeală de reluat. Bravo!'] };
    const per = P[perioada] ? perioada : 'toate', lg = P[per][1];
    corp.push(h('h3', {}, 'Greșeli'));
    corp.push(h('div', { class: 'st-tab' }, ...Object.keys(P).map(k => h('button', { type: 'button', 'aria-pressed': String(k === per), onclick: () => { setP(k); redeseneaza(); } }, P[k][0] + ' (' + P[k][1].length + ')'))));
    if (!lg.length) corp.push(h('div', { class: 'st-gol' }, P[per][2]));
    lg.slice(0, 30).forEach(g => corp.push(h('div', { class: 'st-gr' }, h('b', {}, g.q),
      g.a ? h('small', {}, 'Ai răspuns: ' + g.a) : null, g.c ? h('small', {}, 'Corect: ' + g.c) : null,
      h('small', {}, g.s + (g.n > 1 ? ' · greșită de ' + g.n + ' ori' : '') + (g.r ? ' · corectată între timp' : '')))));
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
    const inchide = () => { fond.remove(); document.removeEventListener('keydown', tasta, true); if (inchideAcum === inchide) inchideAcum = null; };
    // Escape închide doar statisticile: robotul (care ascultă tot pe document) vede defaultPrevented și rămâne cum e
    const tasta = e => { if (e.key === 'Escape') { e.preventDefault(); inchide(); } };
    inchideAcum = inchide;
    const corp = h('div', { class: 'st-corp' }); let perioada = 'azi';
    function deseneaza() {
      const lista = aplicatii();
      const taburi = lista.length > 1 && !(o.app || curent) ? h('div', { class: 'st-tab' }, ...lista.map(x => h('button', { type: 'button', 'aria-pressed': String(x.app === app), onclick: () => { app = x.app; deseneaza(); } }, x.e))) : null;
      const r = rezumat(app);
      corp.replaceChildren(...[taburi, ...ecran(fer, app, h, deseneaza, perioada, k => { perioada = k; }),
        r.n ? h('div', { class: 'st-jos' }, h('button', { type: 'button', onclick: () => window.print() }, '🖨️ Tipărește'),
          h('button', { type: 'button', onclick: () => { if (confirm('Ștergi statisticile pentru ' + (r.e || app) + '? Nu se poate anula.')) { sterge(app); if (!(o.app || curent)) { const ramase = aplicatii(); app = ramase[0] ? ramase[0].app : app; } deseneaza(); } } }, 'Șterge statisticile')) : null].filter(Boolean));
    }
    fer.append(h('div', { class: 'st-cap' }, h('h2', {}, '📊 Statisticile tale'), h('button', { type: 'button', class: 'st-x', 'aria-label': 'Închide', onclick: inchide }, '✕')), corp);
    fond.append(fer); fond.addEventListener('click', e => { if (e.target === fond) inchide(); });
    document.addEventListener('keydown', tasta, true);
    document.body.append(fond); deseneaza();
    fer.querySelector('.st-x').focus();
  }

  Object.assign(API, { start, are, raspunde, deschide });
  root.Statistici = API;
})(typeof window !== 'undefined' ? window : globalThis);
