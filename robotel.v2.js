/* Robotelul v2 — motorul comun al asistentului din aplicațiile Talantul în negot.
   Nu e inteligență artificială: răspunsurile vin din conținutul fiecărei aplicații.

   Motorul se ocupă de: mascota (butonul cu robotul), fereastra de întrebări, sugestii,
   deschidere/închidere (și Escape), robotul 3D (three.js) cu reacții, salut și privire.
   Aplicația îi dă: ce răspunde (raspunde) și, dacă vrea, propriul HTML al ferestrei.

   Folosire minimă (fereastra și stilurile implicite):
     Robotel.init({
       glosar: [[termen, tab, textDeCautat | null, definitie]], faq: [[/regex/, tab, raspuns]],
       sugestii: ['Întrebare'], deschide: tab => { ... }, zona: 'main section.active',
     });

   Folosire completă (aplicația își păstrează aspectul):
     Robotel.init({
       panou: '<div class="..."> ... data-rb="fata|inchide|sugestii|form|intrebare|raspuns" ... </div>',
       stil: false,                         // nu adaugă stilurile implicite
       mascota: elementSauSelector,         // altfel își face un <button class="mascot">
       svg: '<svg>…</svg>',                 // robotul desenat, când nu merge 3D
       clasaSugestie: 'askq', clasa3D: 'bot3d',
       marime: { mic: 72, mare: 116, fata: [46, 52] },
       priveste: { in: '#app', nou: '.q', tinta: null },   // se uită la fiecare întrebare nouă
       sugestii: () => [...],               // listă sau funcție (apelată la deschidere)
       raspunde: (q, R) => ({ noduri: [...], gasit: true }) | null,   // null = tratat, nu afișa nimic
       intrebare: q => nod,                 // bula cu întrebarea (implicit .helper-q)
       laDeschidere: R => {}, laInchidere: R => {},
     });

   API: Robotel.open(), close(), toggle(), ask(q), say(q, noduri), react('happy'|'worry'|'sad'|'ok'), sarbatoreste() (sau document.dispatchEvent(new CustomEvent('robotel:bucurie'))),
        Robotel.h, norm, stem, cut (unelte), Robotel.svg. Alias vechi: window.HELPER, window.ROBOTEL. */
(function () {
  'use strict';
  // three.js stă lângă motor (shared/vendor), pe același site cu aplicațiile: nicio sursă din afară nu rulează în pagini.
  const THREE_URL = ((typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || 'https://talantul-in-negot.github.io/shared/robotel.v2.js').replace(/[^/]*$/, '') + 'vendor/three.r128.min.js';
  if (typeof window !== 'undefined' && window.Robotel && window.Robotel.v === 2) return;

  const CSS = `
  .mascot{position:fixed;right:14px;bottom:calc(var(--navh,0px) + 10px);z-index:40;width:70px;height:78px;border:0;background:transparent;
    padding:0;cursor:pointer;display:grid;place-items:center;filter:drop-shadow(0 6px 6px rgba(20,40,80,.35))}
  .mascot svg{overflow:visible;animation:bot-float 3.2s ease-in-out infinite}
  .mascot.bot3d svg{display:none}
  .mascot.bot3d canvas{display:block;filter:drop-shadow(0 6px 6px rgba(20,40,80,.35))}
  .helper-face canvas{display:block}
  .mascot .head{animation:bot-tilt 7s ease-in-out infinite;transform-origin:32px 40px;transform-box:view-box}
  .mascot .eye{animation:bot-blink 4.5s infinite;transform-origin:center;transform-box:fill-box}
  .mascot .tip{animation:bot-glow 1.8s ease-in-out infinite}
  .mascot .shadow{animation:bot-shadow 3.2s ease-in-out infinite;transform-origin:center;transform-box:fill-box}
  .mascot .m-happy,.mascot .m-worry{display:none}
  .mascot.worry .m-ok{display:none}.mascot.worry .m-worry{display:inline}.mascot.worry .tip{fill:#ff8a65}
  .mascot.happy .m-ok{display:none}.mascot.happy .m-happy{display:inline}
  .mascot.hop svg{animation:bot-hop .55s ease-out,bot-float 3.2s ease-in-out .55s infinite}
  .mascot.party svg{animation:bot-party 2.4s ease-in-out,bot-float 3.2s ease-in-out 2.4s infinite}
  @keyframes bot-party{0%{transform:translateY(0) rotate(0)}15%{transform:translateY(-22px) rotate(0)}30%{transform:translateY(0) rotate(180deg)}45%{transform:translateY(-22px) rotate(360deg)}60%{transform:translateY(0) rotate(360deg)}75%{transform:translateY(-22px) rotate(360deg)}100%{transform:translateY(0) rotate(360deg)}}
  @media(prefers-reduced-motion:reduce){.mascot.party svg{animation:bot-hop .55s ease-out}}
  @keyframes bot-float{0%,100%{transform:translateY(0) rotateY(-8deg)}50%{transform:translateY(-5px) rotateY(8deg)}}
  @keyframes bot-tilt{0%,70%,100%{transform:rotate(0)}78%{transform:rotate(-7deg)}88%{transform:rotate(5deg)}}
  @keyframes bot-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
  @keyframes bot-glow{0%,100%{opacity:.55}50%{opacity:1}}
  @keyframes bot-shadow{0%,100%{transform:scaleX(1);opacity:.35}50%{transform:scaleX(.8);opacity:.2}}
  @keyframes bot-hop{0%{transform:translateY(0) scale(1,1)}30%{transform:translateY(2px) scale(1.08,.92)}60%{transform:translateY(-10px) scale(.96,1.05)}100%{transform:translateY(0) scale(1,1)}}
  .helper-pop{position:fixed;right:14px;bottom:calc(var(--navh,0px) + 94px);z-index:41;width:min(380px,calc(100vw - 20px));max-height:min(66vh,560px);
    display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#1f2a5a);border:3px solid var(--ink,#1f2a5a);border-radius:20px;
    box-shadow:0 14px 36px rgba(0,0,0,.35);overflow:hidden;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  .helper-pop[hidden]{display:none}
  .helper-head{display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--ink,#1f2a5a);color:#fff}
  .helper-face{flex:none;width:46px;height:52px;display:grid;place-items:center}
  .helper-face svg{width:34px;height:38px}
  .helper-title{flex:1;line-height:1.25;font-size:.95rem}
  .helper-title span{display:block;font-size:.75rem;opacity:.85;font-weight:400}
  .helper-x{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:50%;width:26px;height:26px;font-size:17px;cursor:pointer}
  .helper-qs{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px 0}
  .askq{border:1px solid #c5cfe8;background:#f4f7fd;color:var(--ink,#1f2a5a);border-radius:99px;padding:5px 10px;font-size:.8rem;cursor:pointer}
  .helper-form{display:flex;gap:6px;padding:10px 12px}
  .helper-form input{flex:1;min-width:0;border:2px solid #c5cfe8;border-radius:99px;padding:7px 12px;font:inherit;font-size:.9rem}
  .helper-out{overflow:auto;padding:0 12px 8px;flex:1;min-height:0}
  .helper-q{background:#e9f0fd;border-radius:14px 14px 3px 14px;padding:5px 11px;margin:2px 0 8px auto;width:fit-content;max-width:90%;font-weight:700;font-size:.85rem}
  .helper-q:empty{display:none}
  .helper-card{background:#f4f7fd;border-radius:14px;padding:9px 11px;margin:6px 0}
  .helper-card p{margin:.3em 0 .5em;font-size:.9rem}
  .helper-kind{font-size:.72rem;color:var(--muted,#6b7394);margin:2px 0}
  .helper-card b{display:block}
  .helper-note{margin:0;padding:4px 12px 8px;font-size:.72rem;color:var(--muted,#6b7394);text-align:center}
  :where(.helper-pop) :where(.btn){border:none;background:#2f6fd6;color:#fff;padding:9px 14px;border-radius:8px;font-size:.95rem;cursor:pointer;margin:4px 4px 4px 0}
  :where(.helper-pop) :where(.btn.sec){background:#e7ecf8;color:var(--ink,#1f2a5a)}
  .flash-found{animation:found 2s ease-out}
  @keyframes found{0%,30%{box-shadow:0 0 0 4px #ffd43b,0 0 20px 6px rgba(255,212,59,.7)}100%{box-shadow:none}}
  @media(prefers-reduced-motion:reduce){.mascot svg,.mascot .head,.mascot .eye,.mascot .tip,.mascot .shadow,.flash-found{animation:none!important}}
  @media(max-width:600px){.mascot{width:58px;height:64px}.helper-pop{right:6px;left:6px;width:auto;max-height:55vh}}`;

  const ROBOT = '<svg width="46" height="52" viewBox="0 0 64 72"><defs><radialGradient id="abBody" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#6fa8e6"/><stop offset=".55" stop-color="#2f6fb8"/><stop offset="1" stop-color="#173e70"/></radialGradient><radialGradient id="abFace" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d6e2f0"/></radialGradient><radialGradient id="abTip" cx="40%" cy="35%" r="65%"><stop offset="0" stop-color="#fff6c2"/><stop offset="1" stop-color="#f5b400"/></radialGradient><linearGradient id="abShine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><ellipse class="shadow" cx="32" cy="68" rx="17" ry="3.2" fill="#173e70"/><g class="head"><line x1="32" y1="6" x2="32" y2="15" stroke="#2f6fb8" stroke-width="3" stroke-linecap="round"/><circle class="tip" cx="32" cy="6" r="4.2" fill="url(#abTip)"/><rect x="8" y="26" width="5" height="14" rx="2.5" fill="#173e70"/><rect x="51" y="26" width="5" height="14" rx="2.5" fill="#173e70"/><rect x="10" y="14" width="44" height="40" rx="15" fill="url(#abBody)"/><rect x="15" y="21" width="34" height="25" rx="10" fill="url(#abFace)"/><ellipse cx="25" cy="18.5" rx="11" ry="3" fill="url(#abShine)"/><g class="eye"><ellipse cx="25" cy="32" rx="3.4" ry="4.2" fill="#173e70"/><circle cx="26.2" cy="30.6" r="1.2" fill="#fff"/></g><g class="eye"><ellipse cx="39" cy="32" rx="3.4" ry="4.2" fill="#173e70"/><circle cx="40.2" cy="30.6" r="1.2" fill="#fff"/></g><circle class="cheek" cx="20" cy="38" r="2.3" fill="#f7a1a1" opacity=".7"/><circle class="cheek" cx="44" cy="38" r="2.3" fill="#f7a1a1" opacity=".7"/><path class="mouth m-ok" d="M27 39.5 q5 3.5 10 0" stroke="#173e70" stroke-width="2" fill="none" stroke-linecap="round"/><path class="mouth m-happy" d="M26 38.5 q6 6 12 0 z" fill="#173e70"/><path class="mouth m-worry" d="M27 41.5 q5 -3 10 0" stroke="#173e70" stroke-width="2" fill="none" stroke-linecap="round"/></g><rect x="22" y="55" width="20" height="8" rx="4" fill="url(#abBody)"/></svg>';

  // ---------- unelte ----------
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ş/g, 's').replace(/ţ/g, 't').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const stem = (w, sufixe) => { for (const suf of (sufixe || ['ului', 'ilor', 'elor', 'ul', 'le', 'ii', 'ei', 'ea', 'a', 'e', 'i'])) if (w.endsWith(suf) && w.length - suf.length >= 4) return w.slice(0, -suf.length); return w; };
  const cut = (s, n) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;
  const STOP = new Set(('ce este e sunt lui care cum unde cand cat cate cati de da in la pe cu si sau un o ar al ale ai fi are am nu se mi imi spune spuneti arata explica explicatie despre mai ceva vreau vrei stiu numeste numesc inseamna ma poti poate pot fac face fie dintre intre pentru ca cine ceea acest aceasta lectia lectie notiunea notiune').split(' '));

  /* Căutarea comună: dă scor fiecărei noțiuni după cuvintele din întrebare (comparate după rădăcină).
     items: [{ term, text, lt? }] deja normalizate (lt = titlul lecției, opțional).
     o: { norm, stem, stop, minLen (cuvinte mai lungi de atât), campuri: {t, l, x}, bonus(x, toks, at), sinonime }
     Încearcă și: (1) corectarea cuvintelor scrise greșit (cele care nu apar nicăieri, apropiate de un cuvânt din conținut),
     (2) sinonimele (grupuri de expresii echivalente, vezi Robotel.variante).
     Întoarce { toks, hits } cu hits sortate (cel mai bun primul); fiecare hit e o copie a noțiunii + sc, idx. */

  // distanța Damerau-Levenshtein (inserare, ștergere, înlocuire, schimbare de două litere alăturate)
  function dist(a, b) {
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 9;
    const d = [];
    for (let i = 0; i <= m; i++) d[i] = [i];
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  const VOC = new WeakMap();
  function vocabular(items, f) {
    let v = VOC.get(items);
    if (!v || v.n !== items.length) {
      const cnt = new Map();
      items.forEach(x => [f.t, f.l, f.x].forEach(k => String(x[k] || '').split(' ').forEach(w => { if (w.length > 2) cnt.set(w, (cnt.get(w) || 0) + 1); })));
      v = { n: items.length, cnt, words: [...cnt.keys()] };
      VOC.set(items, v);
    }
    return v;
  }
  // un cuvânt care nu începe nicăieri un cuvânt din conținut e înlocuit cu cel mai apropiat cuvânt din conținut
  function corecteaza(k, items, o, f) {
    if (k.length < 4) return k;
    const v = vocabular(items, f);
    if (v.words.some(w => w.startsWith(k))) return k;
    const maxd = k.length >= 12 ? 2 : 1; // o greșeală; două doar la cuvinte foarte lungi (altfel „interjecția” ar deveni „interdicție”)
    let best = null, bd = 9, bc = 0;
    for (const w of v.words) {
      const s = o.stem(w), ds = dist(k, s), dw = dist(k, w), d = Math.min(ds, dw), c = v.cnt.get(w);
      if (d <= maxd && (d < bd || (d === bd && c > bc))) { best = ds <= dw ? s : w; bd = d; bc = c; }
    }
    return best || k;
  }
  function ruleaza(items, query, o, f) {
    const toks = o.norm(query).split(' ').filter(w => w.length > o.minLen && !o.stop.has(w)).map(o.stem).map(k => corecteaza(k, items, o, f));
    if (!toks.length) return { toks, hits: [] };
    const at = (txt, k) => (' ' + (txt || '')).includes(' ' + k);
    const hits = [];
    const pass = relaxed => items.forEach((x, idx) => {
      let matched = 0, sc = 0;
      toks.forEach(k => {
        const a = at(x[f.t], k), b = at(x[f.l], k), c = at(x[f.x], k);
        if (a || b || c) matched++;
        sc += (a ? 4 : 0) + (b ? 2 : 0) + (c ? 1 : 0);
      });
      if (relaxed ? !toks.some(k => at(x[f.t], k) || at(x[f.l], k)) : matched < (toks.length <= 2 ? toks.length : Math.ceil(toks.length * 2 / 3)) || !sc) return;
      if (matched === toks.length) sc += 3;
      if (o.bonus) sc += o.bonus(x, toks, at) || 0;
      hits.push(Object.assign({}, x, { sc, idx }));
    });
    pass(false);
    if (!hits.length && toks.length > 1) pass(true);
    return { toks, hits };
  }
  function cauta(items, query, o) {
    o = Object.assign({ norm, stem: w => stem(w), stop: STOP, minLen: 2, campuri: {} }, o || {});
    const f = Object.assign({ t: 'term', l: 'lt', x: 'text' }, o.campuri);
    const vars = variante(query, o);
    if (vars.length === 1) {
      const r = ruleaza(items, query, o, f);
      r.hits.sort((a, b) => b.sc - a.sc || a.idx - b.idx);
      return r;
    }
    const merged = new Map(); let toks;
    vars.forEach((qs, i) => {
      const r = ruleaza(items, qs, o, f);
      if (!i) toks = r.toks;
      r.hits.forEach(x => { const p = merged.get(x.idx); if (!p || x.sc > p.sc) merged.set(x.idx, x); });
    });
    return { toks, hits: [...merged.values()].sort((a, b) => b.sc - a.sc || a.idx - b.idx) };
  }

  /* Sinonime: grupuri de expresii echivalente, ex. [['subiect omis', 'subiect neexprimat']].
     Dacă întrebarea conține o expresie din grup (după rădăcină), se mai încearcă o întrebare cu fiecare altă expresie.
     Întoarce lista de întrebări de încercat, prima fiind cea originală. */
  function variante(query, o) {
    o = o || {};
    const nm = o.norm || norm, st = o.stem || (w => stem(w)), groups = o.sinonime || R.sin || [];
    const out = [query];
    if (!groups.length) return out;
    const words = nm(query).split(' ').filter(Boolean), qst = words.map(w => st(w));
    groups.forEach(g => g.forEach((phrase, i) => {
      const fst = nm(phrase).split(' ').filter(Boolean).map(w => st(w));
      const used = new Set();
      if (!fst.length || !fst.every(s => { const j = qst.findIndex((x, p) => x === s && !used.has(p)); if (j < 0) return false; used.add(j); return true; })) return;
      const rest = words.filter((w, j) => !used.has(j)).join(' ');
      g.forEach((alt, j) => { if (j !== i) out.push((rest + ' ' + nm(alt)).trim()); });
    }));
    return [...new Set(out)];
  }

  /* „Voiai să întrebi…?”: cele mai apropiate expresii de întrebare, după asemănarea literelor (grupuri de 3).
     cand: [{ label, n }] (n = textul normalizat al etichetei). Întoarce până la `max` etichete. */
  const tri = s => { const t = '  ' + s + ' ', r = new Set(); for (let i = 0; i < t.length - 2; i++) r.add(t.slice(i, i + 3)); return r; };
  function apropiate(cand, query, max) {
    const qn = norm(query).split(' ').filter(w => w.length > 2 && !STOP.has(w)).join(' ');
    if (!qn) return [];
    const qt = tri(qn), qw = qn.split(' ');
    const scored = cand.map(c => {
      const ct = tri(c.n); let inter = 0; qt.forEach(t => { if (ct.has(t)) inter++; });
      let sc = inter / (qt.size + ct.size - inter);
      if (qw.some(w => c.n.split(' ').some(x => x.startsWith(w) || (w.length > 3 && dist(w, x) <= 1)))) sc += 0.3;
      return { label: c.label, sc };
    }).filter(x => x.sc >= 0.34).sort((a, b) => b.sc - a.sc);
    const seen = new Set(), out = [];
    for (const x of scored) { const k = norm(x.label); if (seen.has(k)) continue; seen.add(k); out.push(x.label); if (out.length >= (max || 3)) break; }
    return out;
  }
  // „Vezi și”: alte rezultate apropiate de primul (cel puțin 60% din scorul lui)
  const vezisi = (hits, n, same) => hits.filter((x, i) => i > 0 && !(same && same(x, hits[0])) && x.sc >= hits[0].sc * 0.6).slice(0, n);
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in (attrs || {})) { if (k === 'class') e.className = attrs[k]; else if (k.startsWith('on')) e[k] = attrs[k]; else e.setAttribute(k, attrs[k]); }
    kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
    return e;
  };

  const PANOU = `<div class="helper-pop" role="dialog" aria-label="{titlu}">
    <div class="helper-head"><div class="helper-face" data-rb="fata" aria-hidden="true">{svg}</div>
      <div class="helper-title"><strong>{titlu}</strong><span>{subtitlu}</span></div>
      <button type="button" class="helper-x" data-rb="inchide" aria-label="Închide">×</button></div>
    <div class="helper-qs" data-rb="sugestii"></div>
    <form class="helper-form" data-rb="form"><input type="text" maxlength="80" data-rb="intrebare" placeholder="{placeholder}" aria-label="Întrebarea ta"><button type="submit" class="btn">Întreabă</button></form>
    <div class="helper-out" data-rb="raspuns" aria-live="polite"></div>
    <p class="helper-note">{nota}</p></div>`;

  const R = { v: 2, h, norm, stem, cut, cauta, variante, apropiate, vezisi, sin: [], stop: STOP, svg: ROBOT, open() {}, close() {}, toggle() {}, sarbatoreste() {}, titlu() {}, ask() {}, say() {}, react() {} };
  let started = false;

  R.init = function (cfg) {
    if (started) return R;
    started = true;
    cfg = Object.assign({
      titlu: 'Întreabă robotelul', subtitlu: 'Te duc la răspuns în aplicație.',
      placeholder: 'Scrie o întrebare', negasit: 'Nu am găsit exact asta. Încearcă un singur termen.',
      nota: 'Răspunsurile vin din noțiunile aplicației, nu de la o inteligență artificială.',
      glosar: [], faq: [], sugestii: [], deschide: null, zona: 'main section.active',
      stil: true, panou: null, mascota: null, svg: ROBOT, clasaSugestie: 'askq', clasa3D: 'bot3d',
      marime: { mic: 64, mare: 100, fata: [40, 46] }, priveste: null, treiD: true,
    }, cfg || {});
    if (cfg.svg !== ROBOT) R.svg = cfg.svg;
    if (cfg.sinonime) R.sin = cfg.sinonime;
    R.clasaSug = cfg.clasaSugestie;

    if (cfg.stil) document.head.prepend(h('style', { id: 'robotel-css' }, CSS)); // primul, ca aplicația să-l poată suprascrie

    // ---------- fereastra ----------
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const tpl = document.createElement('template');
    tpl.innerHTML = (cfg.panou || PANOU).trim()
      .replace(/\{svg\}/g, cfg.svg).replace(/\{(titlu|subtitlu|placeholder|nota)\}/g, (m, k) => esc(cfg[k]));
    const pop = tpl.content.firstElementChild;
    pop.hidden = true;
    const part = n => pop.querySelector(`[data-rb="${n}"]`);
    const face = part('fata'), chips = part('sugestii'), form = part('form'), input = part('intrebare'), out = part('raspuns'), xbtn = part('inchide');
    document.body.append(pop);

    // ---------- mascota ----------
    let mascot = typeof cfg.mascota === 'string' ? document.querySelector(cfg.mascota) : cfg.mascota;
    const ownMascot = !mascot; // clasele de stare (happy/worry/hop) le pune doar pe mascota lui
    if (!mascot) {
      mascot = h('button', { type: 'button', class: 'mascot', 'aria-label': cfg.titlu });
      mascot.innerHTML = cfg.svg.replace(/width="46" height="52"/, 'width="60" height="68"');
      document.body.append(mascot);
    }
    // titlul ferestrei (ex. „Salut Ana!” când aplicația știe numele); fără argument revine la titlul din configurare
    const titlu0 = cfg.titlu, titEl = pop.querySelector('.helper-title strong');
    R.titlu = x => { const s = x || titlu0; if (titEl) titEl.textContent = s; pop.setAttribute('aria-label', s); };
    const hop = () => { if (!ownMascot) return; mascot.classList.remove('hop'); void mascot.offsetWidth; mascot.classList.add('hop'); };
    const moodClass = m => { if (!ownMascot) return; mascot.classList.remove('happy', 'worry'); if (m && m !== 'ok') mascot.classList.add(m); };

    // ---------- răspunsul implicit: glosar + întrebări frecvente ----------
    function goTo(entry) {
      if (cfg.deschide) cfg.deschide(entry[1]);
      if (!entry[2]) return;
      setTimeout(() => {
        const needle = entry[2].replace(/<\/?h3>/g, '');
        for (const el of document.querySelectorAll(cfg.zona + ' *')) {
          if (el.children.length === 0 && el.textContent.includes(needle)) {
            const target = el.closest('h2,h3,.card') || el;
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.remove('flash-found'); void target.offsetWidth; target.classList.add('flash-found');
            break;
          }
        }
      }, 80);
    }
    // „Voiai să întrebi…?”: butoane cu cele mai apropiate expresii (sau, fără potriviri, cu sugestiile aplicației)
    function voiaiSa(cand, q, rezerva) {
      let lab = cand ? apropiate(cand, q, 3) : [];
      const lab0 = lab;
      if (!lab.length && rezerva) lab = rezerva.slice(0, 3);
      if (!lab.length) return null;
      return h('div', { class: 'helper-card' }, h('p', {}, lab0.length ? 'Voiai să întrebi:' : 'Poți încerca, de exemplu:'), ...lab.map(l => h('button', { type: 'button', class: cfg.clasaSugestie, onclick: () => ask(l) }, l)));
    }
    R.voiaiSa = voiaiSa;
    /* Scheletul comun al unui răspuns de aplicație: întrebări frecvente → rezultatul căutării (doar dacă e destul de bun)
       → „Vezi și” → „nu am găsit” cu „Voiai să întrebi…?”. Aplicația dă datele și felul de a desena cardurile.
       o: { q, faq: [{k: regex, …}], hits (cel mai bun primul, cu .sc), pre: [noduri puse primele], post: [noduri după rezultate],
            prag (scorul sub care căutarea cedează în fața întrebării frecvente, 7), nVezi (3), same(a, b) (rezultate de același fel),
            carduri: { faq(f), hit(x, mare), eticheta(text, fel: 'gasit'|'vezi'), nimic() → noduri }, cand: [{label, n}] pentru „Voiai să întrebi…?” }
       Întoarce { noduri, gasit }; reacția robotului o face ask() singur, după gasit. */
    function compune(o) {
      const n = o.n != null ? o.n : norm(o.q || ''), C = o.carduri || {}; // o.n: întrebarea deja normalizată de aplicație (dacă are normalizarea ei)
      const et = C.eticheta || (x => h('p', { class: 'helper-kind' }, x));
      const faq = (o.faq || []).find(f => f.k.test(n)) || null;
      let hits = o.hits || [];
      const pre = (o.pre || []).filter(Boolean), out = [...pre];
      if (faq) out.push(C.faq(faq));
      if (faq && hits.length && hits[0].sc < (o.prag == null ? 7 : o.prag)) hits = [];
      if (hits.length) {
        if (!faq) out.push(et('Am găsit asta:', 'gasit'));
        out.push(C.hit(hits[0], !faq));
        const more = vezisi(hits, o.nVezi || 3, o.same || ((a, b) => a.term === b.term));
        if (more.length) out.push(et('Vezi și:', 'vezi'), ...more.map(x => C.hit(x, false)));
      }
      const gasit = !!(pre.length || faq || hits.length);
      out.push(...(o.post || []).filter(Boolean));
      if (!out.length) {
        out.push(...[].concat(C.nimic ? C.nimic() : h('div', { class: 'helper-card' }, h('p', {}, cfg.negasit))));
        const cand = typeof o.cand === 'function' ? o.cand() : o.cand; // leneș: se calculează doar când nu s-a găsit nimic
        const sug = cand && voiaiSa(cand, o.q);
        if (sug) out.push(sug);
      }
      return { noduri: out, gasit };
    }
    R.compune = compune;
    function card(def, entry) {
      return h('div', { class: 'helper-card' }, h('p', {}, def), entry[1] && cfg.deschide ? h('button', { type: 'button', class: 'btn sec', onclick: () => { goTo(entry); if (innerWidth < 700) close(); } }, '📍 Du-mă la răspuns') : null);
    }
    // termenul din glosar se potrivește dacă toate cuvintele lui apar în întrebare (după rădăcină:
    // „subiectul inclus” → subiect inclus); la egalitate câștigă termenul cu mai multe cuvinte
    const words = s => norm(s).split(' ').filter(Boolean);
    function glosarHit1(q) {
      const n = norm(q), qs = new Set(words(q).map(w => stem(w)));
      const ok = g => words(g[0]).every(w => qs.has(stem(w))) || n.includes(norm(g[0]));
      return cfg.glosar.filter(ok).sort((a, b) => words(b[0]).length - words(a[0]).length || b[0].length - a[0].length)[0];
    }
    // întâi întrebarea originală, apoi variantele cu sinonime
    function glosarHit(q) { let best = null; for (const v of variante(q)) { const g = glosarHit1(v); if (g && (!best || words(g[0]).length > words(best[0]).length)) best = g; } return best; } // cea mai specifică potrivire (mai multe cuvinte) câștigă; la egalitate, întrebarea originală
    // baza de cunoștințe (opțională): cfg.cunostinte() → [{ tab, term, text, el, kind }], construită o dată
    let KB = null;
    const kb = () => KB || (KB = (cfg.cunostinte ? cfg.cunostinte() : []).map(x => Object.assign({}, x, { raw: x, term: norm(x.term), text: norm(x.text), lt: norm(x.kind || '') })));
    function arata(x) {
      if (cfg.deschide && x.tab) cfg.deschide(x.tab);
      setTimeout(() => {
        const el = x.el; if (!el || !el.isConnected) return;
        el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        el.classList.remove('flash-found'); void el.offsetWidth; el.classList.add('flash-found');
      }, 80);
      if (innerWidth < 700) close();
    }
    function kbCard(x, big) {
      const r = x.raw;
      return h('div', { class: 'helper-card' }, r.kind ? h('div', { class: 'helper-kind' }, r.kind) : null, h('b', {}, r.term),
        h('p', {}, big ? cut(r.text, 320) : cut(r.text, 120)),
        r.buton === false ? null : h('button', { type: 'button', class: 'btn sec', onclick: () => arata(r) }, big ? '📍 Du-mă la răspuns' : 'Vezi în aplicație →')); // buton:false = conținut de citit aici, nu un loc din pagină
    }
    function raspunsImplicit(q) {
      const n = norm(q);
      const faq = cfg.faq.find(f => f[0].test(n));
      const hit = glosarHit(q);
      const noduri = [];
      if (hit) noduri.push(card(hit[3], hit));
      else if (faq) noduri.push(card(faq[2], ['', faq[1]]));
      else {
        const r = cauta(kb(), q, { bonus: x => x.sub ? 1 : 0 }); // subsecțiunile (h3) sunt mai precise
        if (r.hits.length) {
          noduri.push(kbCard(r.hits[0], true));
          const more = vezisi(r.hits, 2, (a, b) => a.raw === b.raw || !!(a.raw.el && b.raw.el && (a.raw.el === b.raw.el || a.raw.el.contains(b.raw.el) || b.raw.el.contains(a.raw.el)))); // elementele din pagină se compară pe el; cunoștințele fără el (text pur) pe identitate
          if (more.length) noduri.push(h('p', { class: 'helper-kind' }, 'Vezi și:'), ...more.map(x => kbCard(x, false)));
        }
      }
      const gasit = noduri.length > 0;
      if (!gasit) {
        const cand = kb().map(x => ({ label: cut(x.raw.term, 60), n: x.term })).concat(cfg.glosar.map(g => ({ label: g[0].charAt(0).toUpperCase() + g[0].slice(1), n: norm(g[0]) })));
        const sugLista = typeof cfg.sugestii === 'function' ? cfg.sugestii() : cfg.sugestii;
        const sug = voiaiSa(cand, q) || (sugLista.length ? voiaiSa(null, q, sugLista) : null);
        noduri.push(h('div', { class: 'helper-card' }, h('p', {}, cfg.negasit)), ...(sug ? [sug] : []));
      }
      return { noduri, gasit };
    }

    R.implicit = raspunsImplicit; // aplicația poate trata întâi cazurile ei și lăsa restul răspunsului implicit (glosar, întrebări frecvente, cunoștințe)
    // ---------- întrebări ----------
    const bubble = cfg.intrebare || (q => h('div', { class: 'helper-q' }, q));
    function say(q, noduri) {
      pop.classList.add('answered');
      out.replaceChildren(...(q != null ? [bubble(q)] : []), ...noduri);
      out.scrollTop = 0;
    }
    function ask(q) {
      q = String(q).trim(); if (!q) return;
      // statisticile (shared/statistici.v1.js), dacă aplicația le încarcă: „Cum mă descurc?”, „Ce greșeli am făcut?”
      const st = typeof window !== 'undefined' && window.Statistici && window.Statistici.raspunde ? window.Statistici.raspunde(q, R) : null;
      const r = st || (cfg.raspunde || raspunsImplicit)(q, R);
      if (!r) return; // tratat de aplicație (de ex. un sfat), nu afișăm nimic
      if (input) input.value = q;
      say(q, r.noduri || []);
      if (typeof r.gasit === 'boolean') react(r.gasit ? 'happy' : 'worry'); // reacția robotului, la fel în toate aplicațiile
      if (cfg.laRaspuns) cfg.laRaspuns(!!r.gasit, q);
    }
    function drawChips() {
      if (!chips) return;
      const list = (typeof cfg.sugestii === 'function' ? cfg.sugestii() : cfg.sugestii).slice();
      // cu statisticile încărcate (shared/statistici.v1.js), o sugestie fixă în toate aplicațiile
      if (typeof window !== 'undefined' && window.Statistici && window.Statistici.raspunde) list.push('Cum mă descurc?', 'Deschide statisticile');
      chips.replaceChildren(...list.map(q => h('button', { type: 'button', class: cfg.clasaSugestie, onclick: () => ask(q) }, q)));
    }
    function open() {
      pop.hidden = false; pop.classList.remove('answered');
      BOTS.forEach(b => b.wave(clock()));
      drawChips();
      document.body.classList.add('helper-open');
      if (cfg.salut && !out.firstChild) out.replaceChildren(cfg.salutNod ? cfg.salutNod(cfg.salut) : h('div', { class: 'helper-card' }, h('p', {}, cfg.salut))); // fără clasa answered: sugestiile rămân la vedere
      if (cfg.laDeschidere) cfg.laDeschidere(R);
      if (input) setTimeout(() => input.focus({ preventScroll: true }), 50);
    }
    function close() {
      pop.hidden = true; document.body.classList.remove('helper-open');
      if (cfg.laInchidere) cfg.laInchidere(R);
    }
    const toggle = () => pop.hidden ? open() : close();
    if (form) form.onsubmit = e => { e.preventDefault(); ask(input.value); };
    if (xbtn) xbtn.onclick = close;
    mascot.onclick = toggle;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) close(); });
    // clic sau atingere în afara ferestrei (și a robotului): se închide, ca să poți folosi aplicația; ferestrele aplicației (ex. statisticile) nu o țin deschisă
    document.addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !mascot.contains(e.target)) close(); }, true);

    // ---------- robotul 3D (three.js); fără bibliotecă rămâne robotul desenat ----------
    const BOTS = [];
    function makeBot(w, h) {
      var T = window.THREE; if (!T) return null;
      var ren; try { ren = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return null; }
      ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); ren.setSize(w, h);
      ren.outputEncoding = T.sRGBEncoding;
      ren.domElement.style.display = 'block';
      var scene = new T.Scene(), cam = new T.PerspectiveCamera(28, w / h, 0.1, 50);
      cam.position.set(0, 0.35, 7.2); cam.lookAt(0, 0.15, 0);
      scene.add(new T.HemisphereLight(0xffffff, 0x5a6a85, 0.9));
      var key = new T.DirectionalLight(0xffffff, 0.9); key.position.set(-3, 4, 5); scene.add(key);
      var rim = new T.DirectionalLight(0x9cc8ff, 0.6); rim.position.set(3, 1, -3); scene.add(rim);
      var std = function (c, r, m, e) { return new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m || 0, emissive: e || 0x000000 }); };
      var g = new T.Group(); scene.add(g);
      var head = new T.Group(); g.add(head);
      // body: soft rounded shell
      var shell = new T.Mesh(new T.SphereGeometry(1, 64, 48), std(0x3f86d8, 0.32, 0.15)); shell.scale.set(1.08, 0.95, 0.92); head.add(shell);
      // face screen
      var screen = new T.Mesh(new T.SphereGeometry(1, 64, 48), std(0x0f2440, 0.18, 0.3)); screen.scale.set(0.8, 0.6, 0.42); screen.position.set(0, 0.02, 0.6); head.add(screen);
      // eyes and mouth glow
      var glow = new T.MeshStandardMaterial({ color: 0x8ff0ff, emissive: 0x4fdcff, emissiveIntensity: 1.1, roughness: 0.3 });
      var eyes = [-0.3, 0.3].map(function (x) { var e = new T.Mesh(new T.SphereGeometry(1, 32, 24), glow); e.scale.set(0.12, 0.17, 0.06); e.position.set(x, 0.08, 1.0); head.add(e); return e; });
      var mouth = new T.Mesh(new T.TorusGeometry(0.15, 0.035, 12, 32, Math.PI), glow); mouth.position.set(0, -0.2, 1.0); mouth.rotation.z = Math.PI; head.add(mouth);
      // ears, antenna
      [-1, 1].forEach(function (s) { var ear = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.14, 32), std(0x1c4f8f, 0.35, 0.2)); ear.rotation.z = Math.PI / 2; ear.position.set(s * 1.07, 0.02, 0); head.add(ear); });
      var stalk = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.42, 16), std(0x1c4f8f, 0.4)); stalk.position.y = 1.08; head.add(stalk);
      var tipMat = new T.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffb300, emissiveIntensity: 0.8, roughness: 0.3 });
      var tip = new T.Mesh(new T.SphereGeometry(0.13, 32, 24), tipMat); tip.position.y = 1.34; head.add(tip);
      // little arms
      var arms = [-1, 1].map(function (s) { var a = new T.Mesh(new T.SphereGeometry(1, 32, 24), std(0x2f6fb8, 0.35, 0.1)); a.scale.set(0.16, 0.24, 0.16); a.position.set(s * 1.0, -0.62, 0.15); g.add(a); return a; });
      var self = { el: ren.domElement, mood: 'ok', hopAt: -9, look: 0, lookY: 0, waveAt: -9, partyAt: -9 };
      self.party = function (t) { self.partyAt = t; self.hopAt = t; };
      self.wave = function (t) { self.waveAt = t; self.hopAt = t; };
      self.setMood = function (m) {
        self.mood = m;
        tipMat.color.set(m === 'worry' ? 0xff8a65 : 0xffd54f); tipMat.emissive.set(m === 'worry' ? 0xff5722 : 0xffb300);
        mouth.rotation.z = Math.PI; mouth.position.y = -0.2;
        mouth.scale.set(m === 'happy' ? 1.7 : 1, m === 'happy' ? 1.7 : 1, 1); mouth.position.y = m === 'happy' ? -0.24 : -0.2;
      };
      self.hop = function (t) { self.hopAt = t; };
      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      self.tick = function (t) {
        self.lastT = t;
        var a = still ? 0 : 1, dt = t - self.hopAt, hop = dt < 0.6 ? Math.sin(dt / 0.6 * Math.PI) * 0.35 : 0;
        var cheer = self.mood === 'happy' && dt < 2.2 ? dt / 2.2 * Math.PI * 2 : 0;
        // bucurie mare (realizare): trei sărituri, două rotiri complete, brațele sus
        var pd = t - self.partyAt, party = pd >= 0 && pd < 2.8, pk = party ? pd / 2.8 : 0;
        if (party) { hop = Math.abs(Math.sin(pk * Math.PI * 3)) * 0.6; cheer = (1 - Math.pow(1 - pk, 2)) * Math.PI * 4; }
        g.position.y = a * (Math.sin(t * 1.8) * 0.07 + hop);
        g.rotation.y = a * (Math.sin(t * 0.6) * 0.2 + self.look * 0.75) + cheer;
        head.rotation.x = a * self.lookY * 0.5;
        head.rotation.z = a * (self.mood === 'worry' ? Math.sin(t * 1.3) * 0.08 : Math.sin(t * 0.9) * 0.04);
        var wd = t - self.waveAt, waving = wd >= 0 && wd < 2.2, bd = wd - 0.1;
        var blink = ((t % 4.3) < 0.13 || (bd > 0 && bd < 0.14) || (bd > 0.35 && bd < 0.49)) ? 0.15 : 1;
        eyes.forEach(function (e) { e.scale.y = 0.17 * blink; e.position.x = Math.sign(e.position.x) * 0.3 + self.look * 0.1; e.position.y = 0.08 - self.lookY * 0.08; });
        arms.forEach(function (arm, i) { if (party && a) { arm.position.set((i ? 1 : -1) * 1.05, 0.25, 0.15); arm.rotation.z = (i ? -1 : 1) * (2.3 + Math.sin(pd * 14) * 0.35); return; } if (i && waving) { arm.position.set(1.18, -0.05, 0.2); arm.rotation.z = a * Math.sin(wd * 15) * 0.7; return; } arm.position.set((i ? 1 : -1) * 1.0, -0.62, 0.15); arm.rotation.z = a * (self.mood === 'happy' && dt < 2.2 ? (i ? -1 : 1) * Math.sin(t * 9) * 0.6 : Math.sin(t * 1.8 + i) * 0.15); });
        tipMat.emissiveIntensity = 0.6 + 0.4 * Math.sin(t * 3.5);
        ren.render(scene, cam);
      };
      BOTS.push(self); return self;
    }
    const T0 = performance.now(), clock = () => (performance.now() - T0) / 1000;
    const visible = el => el.isConnected && el.offsetWidth > 0;
    let mx = innerWidth / 2, my = innerHeight / 2, lockT = 0;
    const aim = (x, px, py) => { const r = x.el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; x.look = Math.max(-1, Math.min(1, (px - cx) / 350)); x.lookY = Math.max(-1, Math.min(1, (py - cy) / 300)); };
    // robotul se uită ~2,8 s la un element (de ex. la o întrebare nouă), apoi revine la mouse sau deget
    function lookAt(el) {
      if (!el || !BOTS.length) return;
      const r = el.getBoundingClientRect(), px = r.left + Math.min(r.width / 2, 160), py = r.top + r.height / 2;
      lockT = clock() + 2.8; BOTS.forEach(x => aim(x, px, py));
      setTimeout(() => { if (clock() >= lockT - 0.05) BOTS.forEach(x => aim(x, mx, my)); }, 2900);
    }
    function init3D() {
      if (BOTS.length) return;
      const m = cfg.marime, W = innerWidth >= 900 ? m.mare : m.mic;
      const big = makeBot(W, Math.round(W * 1.11)), small = face ? makeBot(m.fata[0], m.fata[1]) : null;
      if (!big) return;
      mascot.replaceChildren(big.el); mascot.classList.add(cfg.clasa3D);
      if (small) face.replaceChildren(small.el);
      // mouse, deget sau stylus: robotul se uită după punctul atins (pe telefon, cât timp degetul e pe ecran și la fiecare atingere)
      const urmareste = e => { mx = e.clientX; my = e.clientY; if (clock() < lockT) return; BOTS.forEach(x => aim(x, mx, my)); };
      addEventListener('pointermove', urmareste, { passive: true });
      addEventListener('pointerdown', urmareste, { passive: true });
      // pe telefon, când glisezi, browserul preia gestul ca derulare și oprește evenimentele pointer (pointercancel): touchmove continuă
      const atingere = e => { const p = e.touches && e.touches[0]; if (p) urmareste(p); };
      addEventListener('touchstart', atingere, { passive: true });
      addEventListener('touchmove', atingere, { passive: true });
      if (cfg.priveste) {
        const root = document.querySelector(cfg.priveste.in || 'body') || document.body;
        new MutationObserver(() => {
          const el = root.querySelector(':is(' + cfg.priveste.nou + '):not([data-rb-vazut])');
          if (!el) return;
          el.dataset.rbVazut = 1;
          const t = cfg.priveste.tinta;
          lookAt(!t ? el : typeof t === 'function' ? t(el) : document.querySelector(t));
        }).observe(root, { childList: true, subtree: true });
      }
      (function loop() { const t = clock(); BOTS.forEach(x => { if (visible(x.el)) x.tick(t); }); requestAnimationFrame(loop); })();
    }
    if (cfg.treiD) {
      if (window.THREE) init3D();
      else { const s = document.createElement('script'); s.async = true; s.src = cfg.three || THREE_URL; s.onload = () => window.THREE && init3D(); s.onerror = () => {}; document.head.append(s); }
    }

    // ---------- reacții: happy / worry (sad = worry) / ok ----------
    let moodTimer = 0;
    function react(mood) {
      mood = mood === 'sad' ? 'worry' : (mood || 'ok');
      BOTS.forEach(b => { b.setMood(mood); b.hop(clock()); });
      moodClass(mood);
      hop();
      clearTimeout(moodTimer);
      if (mood !== 'ok') moodTimer = setTimeout(() => { moodClass('ok'); BOTS.forEach(b => b.setMood('ok')); }, 2600);
    }

    // realizare în aplicație (insignă, nivel nou, pagină terminată, test trecut): robotul sare și se învârte de bucurie
    let partyTimer = 0;
    function sarbatoreste() {
      BOTS.forEach(b => { b.setMood('happy'); b.party(clock()); });
      if (ownMascot) { moodClass('happy'); mascot.classList.remove('party'); void mascot.offsetWidth; mascot.classList.add('party'); }
      clearTimeout(partyTimer);
      partyTimer = setTimeout(() => { moodClass('ok'); BOTS.forEach(b => b.setMood('ok')); if (ownMascot) mascot.classList.remove('party'); }, 3000);
    }
    document.addEventListener('robotel:bucurie', sarbatoreste);
    Object.assign(R, { open, close, toggle, ask, say, react, sarbatoreste, lookAt, el: { pop, mascot, out, input, chips } });
    window.HELPER = { open, close, toggle, ask, react, robot: R.svg }; // nume vechi, păstrate pentru compatibilitate
    window.ROBOTEL = { react };
    return R;
  };

  if (typeof window !== 'undefined') window.Robotel = R;
  if (typeof module === 'object' && module.exports) module.exports = R; // Node: testele căutării și folosirea din aplicații cu build (interviu)
})();
