/* Recompense v1 — XP, niveluri, insigne și zile la rând, comune aplicațiilor Talantul în negoț.
 *
 * Ascultă evenimentele playerului de exerciții (shared/exercitii.v1.js): 'exercitii:raspuns' și 'exercitii:final'.
 * Aplicația nu trebuie să-și schimbe exercițiile; doar pornește modulul:
 *
 *   Recompense.start({
 *     cheie: 'rom6-xp',                    // cheia din localStorage (diferită de a progresului lecțiilor)
 *     loc: placuta => …,                   // unde stă plăcuța (nivel, XP, zile la rând); implicit: colțul paginii
 *     josPeTelefon: true,                  // pe ecran îngust plăcuța plutește în stânga-jos (antetul rămâne pe două rânduri)
 *     insigne: [{ id, ic, nume, desc, numara: ev => bool, prag: n }],   // insignele materiei, pe lângă cele comune
 *     niveluri: [[0, 'Începător'], …],     // opțional: alte praguri
 *   });
 *
 * O insignă se câștigă fie când cand(stare, ev) e adevărat, fie după ce numara(ev) a fost adevărat de „prag” ori.
 * ev: { tip: 'raspuns', ok, mod, q } sau { tip: 'final', mod, pct, nota, right, total }.
 * Pentru aplicațiile cu jocuri proprii (de ex. engleza), motorul se folosește și fără pagină:
 *   Recompense.aplica(stare, ev, { niveluri, insigne, comune: false })
 *   ev în plus: { tip: 'xp', n } (XP din afara întrebărilor), { tip: 'insigna', id } (acordată de aplicație),
 *   { tip: 'zi' } (doar ține socoteala zilelor la rând). comune: false = doar insignele aplicației. */
(function () {
  // un parcurs perfect prin toate lecțiile unei materii dă ~10.000 XP; repetarea și testele duc mai departe
  // pragurile proprii ale unor aplicații (cheia = numele aplicației), ca să stea într-un singur loc: aplicația și pagina principală le citesc de aici
  const NIVELURI_APP = { engleza: [[0,'Începător'],[100,'Explorator'],[250,'Detectiv de verbe'],[450,'Scriitor de propoziții'],[700,'Expert Past Simple'],[1000,'Maestru'],[1400,'Legendă']] };
  const NIVELURI = [[0, 'Începător'], [100, 'Explorator'], [300, 'Cercetător'], [600, 'Isteț'], [1000, 'Harnic'], [1600, 'Priceput'], [2500, 'Expert'], [4000, 'Maestru'], [6000, 'Campion'], [9000, 'Legendă']];
  // fără nicio greșeală: după numărul de răspunsuri, nu după procentul rotunjit (199 din 200 dă tot „100%”)
  const perfect = ev => ev.right != null ? ev.right >= ev.total : ev.pct === 100;
  const INSIGNE = [
    { id: 'primul', ic: '👣', nume: 'Primul pas', desc: 'Primul răspuns corect', cand: st => st.ok >= 1 },
    { id: 'serie5', ic: '🔥', nume: 'Serie de 5', desc: '5 răspunsuri corecte la rând', cand: st => st.run >= 5 },
    { id: 'serie10', ic: '⚡', nume: 'Serie de 10', desc: '10 răspunsuri corecte la rând', cand: st => st.run >= 10 },
    { id: 'perfect', ic: '🎯', nume: 'Fără greșeală', desc: 'Un set de cel puțin 5 exerciții, tot corect', cand: (st, ev) => ev.tip === 'final' && ev.mod === 'exersare' && ev.total >= 5 && perfect(ev) },
    { id: 'nota10', ic: '🏆', nume: 'Test de 10', desc: 'Nota 10 la un test', cand: (st, ev) => ev.tip === 'final' && ev.mod === 'test' && ev.nota >= 9.5 },
    { id: 'zile3', ic: '📅', nume: '3 zile la rând', desc: 'Ai exersat 3 zile la rând', cand: st => st.zile.serie >= 3 },
    { id: 'zile7', ic: '🗓️', nume: 'O săptămână', desc: 'Ai exersat 7 zile la rând', cand: st => st.zile.serie >= 7 },
    { id: 'suta', ic: '💯', nume: '100 corecte', desc: '100 de răspunsuri corecte', cand: st => st.ok >= 100 },
  ];

  // ---------- motorul: fără pagină, testabil în node ----------
  const nou = () => ({ xp: 0, ok: 0, run: 0, maxRun: 0, insigne: {}, c: {}, zile: { ultima: '', serie: 0, max: 0 } });
  const p2 = n => String(n).padStart(2, '0');
  const ziua = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const ieri = s => { const [y, m, d] = s.split('-').map(Number); return ziua(new Date(y, m - 1, d - 1)); };
  // seria de arătat: dacă ultima zi de exersat nu e azi sau ieri, seria s-a întrerupt deja
  const serieAcum = (st, azi = ziua(new Date())) => st.zile.ultima === azi || st.zile.ultima === ieri(azi) ? st.zile.serie : 0;
  // starea salvată, cu fiecare câmp verificat: un câmp stricat pornește de la zero, celelalte rămân
  const obiect = o => !!o && typeof o === 'object' && !Array.isArray(o);
  function curata(o) {
    const st = Object.assign(nou(), obiect(o) ? o : {});
    const numere = (x, chei) => chei.forEach(k => { x[k] = +x[k] >= 0 ? +x[k] : 0; });
    ['insigne', 'c'].forEach(k => { if (!obiect(st[k])) st[k] = {}; });
    st.zile = Object.assign(nou().zile, obiect(st.zile) ? st.zile : {});
    numere(st, ['xp', 'ok', 'run', 'maxRun']); numere(st.zile, ['serie', 'max']);
    return st;
  }
  function nivel(xp, praguri = NIVELURI) {
    let i = 0; praguri.forEach((p, j) => { if (xp >= p[0]) i = j; });
    const de = praguri[i][0], pana = praguri[i + 1] ? praguri[i + 1][0] : null;
    return { i, nume: praguri[i][1], de, pana, pct: pana ? Math.round(100 * (xp - de) / (pana - de)) : 100 };
  }
  // aplică un eveniment; întoarce ce s-a câștigat: { xp, nivelNou, insigne: [...] }
  function aplica(st, ev, o = {}) {
    const praguri = o.niveluri || NIVELURI, lista = (o.comune === false ? [] : INSIGNE).concat(o.insigne || []), azi = o.azi || ziua(new Date());
    const n0 = nivel(st.xp, praguri).i;
    let xp = 0;
    // orice răspuns ține seria de zile
    if (st.zile.ultima !== azi) {
      st.zile.serie = st.zile.ultima === ieri(azi) ? st.zile.serie + 1 : 1;
      st.zile.ultima = azi; st.zile.max = Math.max(st.zile.max, st.zile.serie);
    }
    if (ev.tip === 'raspuns') {
      if (ev.ok) { st.ok++; st.run++; st.maxRun = Math.max(st.maxRun, st.run); xp = (ev.mod === 'test' ? 15 : 10) + Math.min(st.run - 1, 5) * 2; }
      else st.run = 0;
    } else if (ev.tip === 'final') {
      if (ev.mod === 'exersare' && ev.total >= 5 && perfect(ev)) xp = 20;
      if (ev.mod === 'test' && ev.nota >= 9.5) xp = 30;
    } else if (ev.tip === 'xp') xp = Math.max(0, ev.n | 0);
    st.xp += xp;
    const noi = [];
    lista.forEach(b => {
      if (st.insigne[b.id]) return;
      let da = false;
      if (ev.tip === 'insigna' && ev.id === b.id) da = true;
      else if (b.numara) { if (b.numara(ev)) st.c[b.id] = (st.c[b.id] || 0) + 1; da = (st.c[b.id] || 0) >= (b.prag || 1); }
      else if (b.cand) da = !!b.cand(st, ev);
      if (da) { st.insigne[b.id] = azi; noi.push(b.id); }
    });
    const n1 = nivel(st.xp, praguri).i;
    return { xp, nivelNou: n1 > n0 ? n1 : null, insigne: noi };
  }

  if (typeof document === 'undefined') { // în node: doar motorul, pentru teste
    module.exports = { v: 1, nou, curata, aplica, nivel, ziua, ieri, serieAcum, NIVELURI, NIVELURI_APP, INSIGNE };
    return;
  }

  // ---------- pagina: plăcuța din antet, panoul cu insigne, notificările ----------
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function start(cfg) {
    const o = { niveluri: cfg.niveluri || NIVELURI, insigne: cfg.insigne || [], comune: cfg.comune };
    const lista = (o.comune === false ? [] : INSIGNE).concat(o.insigne);
    const st = {};
    let brut; // textul din stocare de care știe fila aceasta
    // două file deschise: dacă cealaltă a salvat ceva, starea se recitește înainte de orice schimbare, altfel s-ar șterge XP-ul ei
    function sincronizeaza() {
      let t = null, o = null;
      try { t = localStorage.getItem(cfg.cheie); } catch (e) { /* stocare blocată */ }
      if (t === brut) return;
      brut = t;
      try { o = JSON.parse(t); } catch (e) { /* stricat: de la zero */ }
      const run = st.run || 0; // răspunsurile la rând țin de fila aceasta și nu trec de la o zi la alta
      Object.assign(st, curata(o)); st.run = run;
    }
    const salveaza = () => { try { const t = JSON.stringify(st); localStorage.setItem(cfg.cheie, t); brut = t; } catch (e) { /* fără stocare: doar în sesiunea asta */ } };
    sincronizeaza();
    window.addEventListener('storage', () => { sincronizeaza(); arata(); });

    stil();
    const placuta = el('button', 'rc-chip');
    placuta.type = 'button'; placuta.title = 'Nivelul, XP și insignele tale';
    const lv = el('span', 'rc-lv'), bar = el('span', 'rc-bar'), umplut = el('i'), foc = el('span', 'rc-foc');
    bar.append(umplut); placuta.append(lv, bar, foc);
    placuta.onclick = deschide;
    if (cfg.josPeTelefon) placuta.classList.add('rc-jos');
    if (cfg.loc) cfg.loc(placuta); else { placuta.classList.add('rc-colt'); document.body.append(placuta); }
    const toasturi = el('div', 'rc-toasts'); toasturi.setAttribute('aria-live', 'polite'); document.body.append(toasturi);

    function arata() {
      const n = nivel(st.xp, o.niveluri);
      lv.textContent = `⭐ ${n.i + 1}`;
      umplut.style.width = n.pct + '%';
      const serie = serieAcum(st);
      foc.textContent = serie > 1 ? `🔥 ${serie}` : '';
      placuta.setAttribute('aria-label', `Nivelul ${n.i + 1}, ${n.nume}: ${st.xp} XP. ${Object.keys(st.insigne).length} insigne. Apasă pentru detalii.`);
    }
    function toast(text) {
      const t = el('div', 'rc-toast', text); toasturi.append(t);
      setTimeout(() => t.remove(), 3200);
    }
    // ce s-a câștigat în același moment (la test: toate răspunsurile deodată) se anunță o singură dată:
    // doar cel mai mare nivel nou și cel mult 3 notificări
    let coada = null;
    function anunta(nivelNou, insigne) {
      if (!coada) { coada = { nivel: null, insigne: [] }; setTimeout(goleste, 0); }
      if (nivelNou != null) coada.nivel = nivelNou;
      coada.insigne.push(...insigne);
    }
    function goleste() {
      const c = coada; coada = null;
      const mesaje = c.insigne.map(id => { const b = lista.find(x => x.id === id); return `${b.ic} Insignă nouă: ${b.nume}`; });
      if (c.nivel != null) mesaje.unshift(`⭐ Nivel nou: ${c.nivel + 1} · ${o.niveluri[c.nivel][1]}!`);
      const arata = mesaje.length > 3 ? mesaje.slice(0, 2).concat(`… și încă ${mesaje.length - 2} insigne noi`) : mesaje;
      arata.forEach(toast);
      if (mesaje.length) { document.dispatchEvent(new CustomEvent('robotel:bucurie')); placuta.classList.remove('rc-hop'); void placuta.offsetWidth; placuta.classList.add('rc-hop'); }
    }
    // „+XP” lângă plăcuță; răspunsurile venite deodată (la test) se adună
    let plus = 0, plusEl = null, plusT;
    function plusXP(n) {
      if (!n) return;
      plus += n;
      if (!plusEl) { plusEl = el('span', 'rc-plus'); placuta.append(plusEl); }
      plusEl.textContent = `+${plus} XP`;
      plusEl.classList.remove('rc-sus'); void plusEl.offsetWidth; plusEl.classList.add('rc-sus');
      clearTimeout(plusT); plusT = setTimeout(() => { plusEl && plusEl.remove(); plusEl = null; plus = 0; }, 1300);
    }
    function trateaza(ev) {
      sincronizeaza();
      const r = aplica(st, ev, o);
      salveaza(); arata(); plusXP(r.xp);
      if (r.nivelNou != null || r.insigne.length) anunta(r.nivelNou, r.insigne);
    }
    document.addEventListener('exercitii:raspuns', e => trateaza(Object.assign({ tip: 'raspuns' }, e.detail)));
    document.addEventListener('exercitii:final', e => trateaza(Object.assign({ tip: 'final' }, e.detail)));

    // panoul: nivelul, zilele la rând și raftul cu insigne
    const dlg = el('dialog', 'rc-dlg');
    document.body.append(dlg);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    function deschide() {
      const n = nivel(st.xp, o.niveluri);
      const cap = el('div', 'rc-cap');
      const x = el('button', 'rc-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Închide'); x.onclick = () => dlg.close();
      cap.append(el('h2', '', `⭐ Nivelul ${n.i + 1} · ${n.nume}`), x);
      const b = el('div', 'rc-bar mare'), i = el('i'); i.style.width = n.pct + '%'; b.append(i);
      const xp = el('p', 'rc-mic', n.pana ? `${st.xp} / ${n.pana} XP până la nivelul ${n.i + 2} (${o.niveluri[n.i + 1][1]})` : `${st.xp} XP · ai ajuns la cel mai înalt nivel!`);
      const cifre = el('div', 'rc-cifre');
      [[serieAcum(st), serieAcum(st) === 1 ? 'zi la rând' : 'zile la rând'], [st.zile.max, 'cea mai lungă serie de zile'], [st.ok, 'răspunsuri corecte'], [st.maxRun, 'corecte la rând (record)']]
        .forEach(([v, t]) => { const c = el('div'); c.append(el('b', '', v), el('span', '', t)); cifre.append(c); });
      const raft = el('div', 'rc-ins');
      const ord = lista.filter(b => st.insigne[b.id]).concat(lista.filter(b => !st.insigne[b.id]));
      ord.forEach(b => {
        const are = !!st.insigne[b.id], c = el('div', 'rc-in' + (are ? '' : ' lk'));
        const prog = !are && b.numara && b.prag > 1 ? ` (${st.c[b.id] || 0}/${b.prag})` : '';
        c.append(el('span', 'ic', b.ic), el('b', '', b.nume), el('span', '', b.desc + prog));
        c.title = are ? `Câștigată pe ${st.insigne[b.id]}` : 'Încă nu ai câștigat-o';
        raft.append(c);
      });
      const nIns = Object.keys(st.insigne).length;
      dlg.replaceChildren(cap, b, xp, cifre, el('h3', '', `Insigne: ${nIns} din ${lista.length}`), raft,
        el('p', 'rc-mic', 'XP: 10 pe răspuns corect (15 la test), bonus pentru răspunsuri corecte la rând, +20 pentru un set fără greșeală, +30 pentru nota 10.'));
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    }

    arata();
    window.RECOMPENSE = { stare: () => st, deschide, aplica: ev => trateaza(ev) };
  }

  function stil() {
    if (document.getElementById('recompense-stil')) return;
    const s = el('style'); s.id = 'recompense-stil';
    s.textContent = `
.rc-chip{display:inline-flex;align-items:center;gap:6px;position:relative;border:1px solid rgba(0,0,0,.14);background:rgba(255,255,255,.9);color:#1f2a44;border-radius:99px;padding:4px 10px;font:inherit;font-size:13px;font-weight:800;line-height:1.2;cursor:pointer;white-space:nowrap;flex:none}
.rc-chip:hover{border-color:#f59f00}
.rc-chip.rc-colt{position:fixed;top:10px;right:10px;z-index:30}
.rc-bar{display:inline-block;width:46px;height:6px;background:rgba(0,0,0,.13);border-radius:99px;overflow:hidden}
.rc-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#fcc419,#f59f00);transition:width .5s}
.rc-bar.mare{display:block;width:100%;height:10px;margin:6px 0}
.rc-foc:empty{display:none}
.rc-plus{position:absolute;right:-6px;top:-16px;font-size:12px;font-weight:800;color:#2b8a3e;pointer-events:none;opacity:0}
.rc-plus.rc-sus{animation:rc-sus 1.2s ease-out forwards}
@keyframes rc-sus{0%{opacity:1;transform:translateY(4px)}70%{opacity:1}100%{opacity:0;transform:translateY(-12px)}}
.rc-chip.rc-hop{animation:rc-hop .6s ease-out}
@keyframes rc-hop{0%,100%{transform:scale(1)}40%{transform:scale(1.18)}}
.rc-toasts{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:60;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;width:max-content;max-width:calc(100vw - 24px)}
.rc-toast{background:#1f2a44;color:#fff;padding:9px 16px;border-radius:12px;font-weight:800;font-size:14px;box-shadow:0 6px 18px rgba(0,0,0,.25);animation:rc-in .3s ease-out}
@keyframes rc-in{from{opacity:0;transform:translateY(10px)}}
.rc-dlg{width:min(480px,calc(100vw - 24px));max-height:calc(100vh - 40px);border:0;border-radius:16px;padding:16px 18px;background:#fff;color:#1f2a44;box-shadow:0 12px 40px rgba(0,0,0,.3)}
.rc-dlg::backdrop{background:rgba(10,20,40,.4)}
.rc-dlg h2{margin:0;font-size:18px}.rc-dlg h3{margin:14px 0 8px;font-size:15px}
.rc-cap{display:flex;align-items:center;justify-content:space-between;gap:10px}
.rc-x{border:0;background:#eef1f6;border-radius:50%;width:32px;height:32px;font-size:20px;line-height:1;cursor:pointer;color:inherit;flex:none}
.rc-mic{font-size:12.5px;opacity:.75;margin:4px 0}
.rc-cifre{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}
.rc-cifre div{background:#f4f6fb;border-radius:10px;padding:6px;text-align:center;font-size:11.5px;line-height:1.25}.rc-cifre b{display:block;font-size:20px}
.rc-ins{display:grid;grid-template-columns:repeat(auto-fill,minmax(122px,1fr));gap:8px}
.rc-in{border:1px solid #e3e7f0;border-radius:12px;padding:8px 6px;text-align:center;font-size:11.5px;line-height:1.3}
.rc-in .ic{display:block;font-size:26px}.rc-in b{display:block;font-size:13px;margin:2px 0}
.rc-in.lk{opacity:.45;filter:grayscale(1)}
[data-theme=dark] .rc-chip{background:rgba(30,34,46,.9);color:#eef;border-color:rgba(255,255,255,.18)}
[data-theme=dark] .rc-dlg{background:#1e222e;color:#eef}
[data-theme=dark] .rc-x,[data-theme=dark] .rc-cifre div{background:#2a3040}
[data-theme=dark] .rc-in{border-color:#3a4152}
@media(max-width:600px){.rc-chip .rc-bar{display:none}.rc-chip{padding:3px 8px;font-size:12px}.rc-cifre{grid-template-columns:repeat(2,1fr)}
  .rc-chip.rc-jos{position:fixed;left:10px;bottom:14px;z-index:25;padding:6px 11px;font-size:13px;box-shadow:0 4px 14px rgba(0,0,0,.22)}.rc-toasts{bottom:64px}}
@media(prefers-reduced-motion:reduce){.rc-chip.rc-hop,.rc-plus.rc-sus,.rc-toast{animation:none}.rc-plus.rc-sus{opacity:1}}`;
    document.head.append(s);
  }

  window.Recompense = { v: 1, start, nou, curata, aplica, nivel, ziua, ieri, serieAcum, NIVELURI, NIVELURI_APP, INSIGNE };
})();
