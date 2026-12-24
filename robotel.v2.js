/* Robotelul v2 — motorul comun al asistentului din aplicațiile Talantul în negot.
   Răspunsurile vin din conținutul fiecărei aplicații, nu de la o inteligență artificială. Excepție: butonul „Întreabă AI-ul”
   (pornit prin AI_URL), pentru întrebările la care aplicația nu are răspuns.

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
       // „Ce fac acum?”, indicii, texte proprii: pasi, exerseaza, indiciu, desen, pot, progres, sterge … (vezi README, „Robotul ca ghid”)
     });

   API: Robotel.open(), close(), toggle(), ask(q), say(q, noduri), react('happy'|'worry'|'sad'|'ok'), sarbatoreste({ icon, puncte, text, mare }) (sau document.dispatchEvent(new CustomEvent('robotel:bucurie', { detail }))): robotul sare, iar cu detalii apare și iconița 3D cu punctele,
        Robotel.h, norm, stem, cut (unelte), Robotel.svg. Alias vechi: window.HELPER, window.ROBOTEL. */
(function () {
  'use strict';
  // three.js stă lângă motor (shared/vendor), pe același site cu aplicațiile: nicio sursă din afară nu rulează în pagini.
  const THREE_URL = ((typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || 'https://talantul-in-negot.github.io/shared/robotel.v2.js').replace(/[^/]*$/, '') + 'vendor/three.r128.min.js';
  // adresa serverului „Întreabă AI-ul” (ai/worker.mjs), după publicarea lui; goală = robotul nu are butonul
  const AI_URL = 'https://talantul-ai.mail4sergiu.workers.dev';
  if (typeof window !== 'undefined' && window.Robotel && window.Robotel.v === 2) return;

  // ---------- sărbătoarea cu iconiță (realizări) ----------
  // O iconiță 3D sare lângă robot, cu numărul de puncte care crește și o frază scurtă. Fără canvas, fără particule:
  // cel mult 8 steluțe mici. Aplicația trimite document.dispatchEvent(new CustomEvent('robotel:bucurie', { detail }))
  // sau Robotel.sarbatoreste(detail), cu detail = { icon: 'star'|'trophy'|'flame'|'bible', puncte: n, text, mare }.
  // Fără detail robotul doar sare, ca înainte.
  const SARB_ICOANE = { star: 1, trophy: 1, flame: 1, bible: 1 };
  const SARB_CSS = `
  .rb-sarb{position:fixed;z-index:60;width:190px;pointer-events:none;display:flex;flex-direction:column;align-items:center;font-family:inherit}
  .rb-sarb .ic{position:relative;width:76px;height:76px;transform-origin:50% 100%;animation:rb-sare 1.9s cubic-bezier(.3,.7,.4,1) both}
  .rb-sarb.mare .ic{width:96px;height:96px}
  .rb-sarb .ic svg{width:100%;height:100%;overflow:visible;filter:drop-shadow(0 6px 5px rgba(120,70,0,.4)) drop-shadow(0 0 12px rgba(255,190,40,.8))}
  .rb-sarb .ic::before{content:"";position:absolute;inset:-14px;border-radius:50%;background:radial-gradient(circle,rgba(255,215,90,.75),rgba(255,215,90,0) 68%);animation:rb-halo 1.9s ease-out both}
  @keyframes rb-sare{0%{transform:translateY(60px) scale(.2);opacity:0}16%{transform:translateY(-34px) scale(1.12,.92);opacity:1}30%{opacity:1;transform:translateY(0) scale(1.12,.86)}40%{transform:translateY(-22px) scale(.97,1.05)}52%{transform:translateY(0) scale(1.06,.94)}62%{transform:translateY(-8px)}72%,88%{transform:translateY(0) scale(1);opacity:1}100%{transform:translateY(-14px) scale(.9);opacity:0}}
  @keyframes rb-halo{0%{transform:scale(.3);opacity:0}30%{opacity:1}100%{transform:scale(1.5);opacity:0}}
  .rb-sarb .nr{margin-top:6px;padding:3px 14px;border-radius:99px;background:linear-gradient(180deg,#fff7d6,#ffd75e);color:#7a4a00;font-weight:900;font-size:1.5rem;font-variant-numeric:tabular-nums;box-shadow:0 3px 8px rgba(160,100,0,.35),inset 0 1px 0 #fff;animation:rb-apare 1.9s ease both}
  .rb-sarb .tx{margin-top:6px;max-width:190px;text-align:center;background:#fff;color:#241f3a;border-radius:12px;padding:6px 10px;font-weight:700;font-size:.85rem;box-shadow:0 3px 10px rgba(60,40,120,.25);animation:rb-apare 1.9s ease both}
  @keyframes rb-apare{0%,12%{opacity:0;transform:translateY(8px) scale(.7)}26%{opacity:1;transform:none}88%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}
  .rb-sarb .sp{position:absolute;width:16px;height:16px;left:50%;top:30px;animation:rb-sp 1.4s ease-out both}
  .rb-sarb .sp svg{width:100%;height:100%}
  @keyframes rb-sp{0%{opacity:0;transform:translate(0,0) scale(.3)}20%{opacity:1}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(1) rotate(180deg)}}
  @media(prefers-reduced-motion:reduce){.rb-sarb .ic,.rb-sarb .ic::before,.rb-sarb .nr,.rb-sarb .tx{animation:rb-fade 1.9s ease both}.rb-sarb .sp{display:none}@keyframes rb-fade{0%{opacity:0}15%,85%{opacity:1}100%{opacity:0}}}`;
  const SARB_SPRITE = `<svg id="rb-sprite" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
<defs>
<linearGradient id="rbg-gold-h" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#b36400" /><stop offset="0.25" stop-color="#f4b61a" /><stop offset="0.45" stop-color="#fff0a0" />
<stop offset="0.7" stop-color="#efa616" /><stop offset="1" stop-color="#9e5800" />
</linearGradient>
<linearGradient id="rbg-gold-v" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#fff0a0" /><stop offset="0.5" stop-color="#ffc928" /><stop offset="1" stop-color="#d98200" />
</linearGradient>
<radialGradient id="rbg-fl-out" cx="0.45" cy="0.72" r="0.7">
<stop offset="0" stop-color="#ffd23f" /><stop offset="0.55" stop-color="#ff9a1f" /><stop offset="1" stop-color="#e0401a" />
</radialGradient>
<linearGradient id="rbg-fl-in" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#fffbe0" /><stop offset="1" stop-color="#ffc13a" />
</linearGradient>
<linearGradient id="rbg-fl-shade" x1="0" y1="0" x2="1" y2="0">
<stop offset="0.55" stop-color="#7a1500" stop-opacity="0" /><stop offset="1" stop-color="#7a1500" stop-opacity="0.45" />
</linearGradient>
<linearGradient id="rbg-page-l" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#fffbea" /><stop offset="1" stop-color="#e2d4a8" />
</linearGradient>
<linearGradient id="rbg-page-r" x1="1" y1="0" x2="0" y2="0">
<stop offset="0" stop-color="#fffbea" /><stop offset="1" stop-color="#e2d4a8" />
</linearGradient>
<linearGradient id="rbg-cover" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#9a3128" /><stop offset="1" stop-color="#4a110e" />
</linearGradient>
<linearGradient id="rbg-spine" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#000" stop-opacity="0" /><stop offset="0.5" stop-color="#000" stop-opacity="0.38" /><stop offset="1" stop-color="#000" stop-opacity="0" />
</linearGradient>
</defs>
<symbol id="rbi-star" viewBox="0 0 64 64">
<g stroke="#c97a00" stroke-width="2.4" stroke-linejoin="round">
<path fill="#ffe98a" d="M32 34 24.7 23.9 32 5Z M32 34 39.3 23.9 59.6 25Z M32 34 43.9 37.9 49 57.5Z M32 34 32 46.5 15 57.5Z M32 34 20.1 37.9 4.4 25Z" />
<path fill="#f0a419" d="M32 34 32 5 39.3 23.9Z M32 34 59.6 25 43.9 37.9Z M32 34 49 57.5 32 46.5Z M32 34 15 57.5 20.1 37.9Z M32 34 4.4 25 24.7 23.9Z" />
</g>
<path d="M25 22 31.5 9" stroke="#fffbe0" stroke-width="2.6" stroke-linecap="round" opacity="0.85" fill="none" />
</symbol>
<symbol id="rbi-flame" viewBox="0 0 64 64">
<g transform="translate(6.8 0.5) scale(0.42)">
<path fill="url(#rbg-fl-out)" d="M62 6C66 34 98 52 98 92c0 30-17 50-38 50S22 122 22 92c0-18 8-30 17-40 2 12 8 20 14 22C48 50 52 26 62 6Z" />
<path fill="url(#rbg-fl-shade)" d="M62 6C66 34 98 52 98 92c0 30-17 50-38 50S22 122 22 92c0-18 8-30 17-40 2 12 8 20 14 22C48 50 52 26 62 6Z" />
<path fill="url(#rbg-fl-in)" d="M60 78c3 14 20 24 20 44 0 14-9 22-20 22s-20-8-20-22c0-10 6-16 10-24 2 6 5 9 8 9 0-10 1-20 2-29Z" />
<path d="M43 60c-9 12-14 24-12 40" stroke="#fff" stroke-opacity="0.5" stroke-width="6" stroke-linecap="round" fill="none" />
</g>
</symbol>
<symbol id="rbi-trophy" viewBox="0 0 64 64">
<path d="M17 12H8c0 11 5 17 12 19M47 12h9c0 11-5 17-12 19" stroke="#c97a00" stroke-width="5.6" stroke-linecap="round" fill="none" />
<path d="M17 12H8c0 11 5 17 12 19M47 12h9c0 11-5 17-12 19" stroke="url(#rbg-gold-v)" stroke-width="3" stroke-linecap="round" fill="none" />
<path fill="url(#rbg-gold-h)" stroke="#a35c00" stroke-width="1.4" stroke-linejoin="round" d="M16 8h32v13c0 11-7 19-16 19S16 32 16 21Z" />
<ellipse cx="32" cy="8" rx="16" ry="3.6" fill="#fff0a0" stroke="#a35c00" stroke-width="1.4" />
<ellipse cx="32" cy="8.6" rx="12.6" ry="2.4" fill="#b8690a" />
<path d="M22 14c-1 8 1 14 5 18" stroke="#fffbe0" stroke-opacity="0.75" stroke-width="3" stroke-linecap="round" fill="none" />
<path fill="url(#rbg-gold-h)" stroke="#a35c00" stroke-width="1.2" stroke-linejoin="round" d="M28 39h8l1.4 9h-10.8Z" />
<path fill="url(#rbg-gold-h)" stroke="#a35c00" stroke-width="1.2" stroke-linejoin="round" d="M19 49.5h26l2 6.5H17Z" />
<ellipse cx="32" cy="49.5" rx="13" ry="2.2" fill="#fff0a0" stroke="#a35c00" stroke-width="1" />
</symbol>
<symbol id="rbi-bible" viewBox="0 0 64 64">
<path fill="url(#rbg-cover)" stroke="#3a0c0a" stroke-width="1.4" stroke-linejoin="round" d="M3 18 32 27 61 18V51L32 60 3 51Z" />
<path fill="#d6c796" stroke="#a89560" stroke-width="0.8" stroke-linejoin="round" d="M7 47Q20 45 32 54v4Q20 50 7 52ZM57 47Q44 45 32 54v4Q44 50 57 52Z" />
<path fill="url(#rbg-page-l)" stroke="#b8a46c" stroke-width="1" stroke-linejoin="round" d="M7 13Q20 11 32 19.5V54Q20 45 7 47Z" />
<path fill="url(#rbg-page-r)" stroke="#b8a46c" stroke-width="1" stroke-linejoin="round" d="M57 13Q44 11 32 19.5V54Q44 45 57 47Z" />
<path fill="url(#rbg-spine)" d="M26 17h12v38H26Z" />
<path d="M11 20Q20 19 28 25M11 26Q20 25 28 31M11 32Q20 31 28 37M53 20Q44 19 36 25M53 26Q44 25 36 31M53 32Q44 31 36 37" stroke="#b8a46c" stroke-width="1.2" stroke-linecap="round" fill="none" opacity="0.8" />
</symbol>
</svg>`;
  const sarbSvg = (nume, clasa) => '<svg class="' + (clasa || '') + '" viewBox="0 0 64 64" aria-hidden="true"><use href="#rbi-' + nume + '"/></svg>';
  function arataSarbatoare(o, ancora) {
    if (typeof document === 'undefined' || !o || typeof o !== 'object') return;
    const icon = SARB_ICOANE[o.icon] ? o.icon : 'star', puncte = Math.max(0, Math.floor(+o.puncte) || 0), text = typeof o.text === 'string' ? o.text.slice(0, 60) : '';
    if (!o.icon && !puncte && !text) return;
    if (!document.getElementById('rb-sarb-css')) { const st = document.createElement('style'); st.id = 'rb-sarb-css'; st.textContent = SARB_CSS; document.head.append(st); }
    if (!document.getElementById('rb-sprite')) document.body.insertAdjacentHTML('beforeend', SARB_SPRITE);
    document.querySelectorAll('.rb-sarb').forEach(e => e.remove());
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const w = document.createElement('div'); w.className = 'rb-sarb' + (o.mare ? ' mare' : ''); w.setAttribute('role', 'status');
    const ic = document.createElement('div'); ic.className = 'ic'; ic.innerHTML = sarbSvg(icon); w.append(ic);
    let nr = null;
    if (puncte) { nr = document.createElement('div'); nr.className = 'nr'; nr.textContent = '+0'; w.append(nr); }
    if (text) { const t = document.createElement('div'); t.className = 'tx'; t.textContent = text; w.append(t); }
    if (!reduce) for (let i = 0; i < (o.mare ? 8 : 5); i++) {
      const s = document.createElement('span'); s.className = 'sp'; s.innerHTML = sarbSvg('star');
      s.style.setProperty('--dx', (Math.random() * 150 - 75) + 'px'); s.style.setProperty('--dy', -(70 + Math.random() * 90) + 'px'); s.style.animationDelay = (.25 + i * .09) + 's'; w.append(s);
    }
    // stă deasupra robotului, oriunde l-ar pune aplicația; fără robot, în colțul din dreapta-jos
    const r = ancora && ancora.getBoundingClientRect && ancora.getBoundingClientRect();
    const cx = r && r.width ? r.left + r.width / 2 : innerWidth - 49, sus = r && r.width ? r.top : innerHeight - 90;
    w.style.left = Math.max(8, Math.min(innerWidth - 198, cx - 95)) + 'px'; w.style.bottom = Math.max(8, innerHeight - sus + 6) + 'px';
    document.body.append(w);
    if (nr) {
      if (reduce) nr.textContent = '+' + puncte;
      else { const t0 = performance.now() + 300, dur = 900; (function f(t) { const k = Math.min(1, Math.max(0, (t - t0) / dur)); nr.textContent = '+' + Math.round(puncte * (1 - Math.pow(1 - k, 3))); if (k < 1 && w.isConnected) requestAnimationFrame(f); })(performance.now()); }
    }
    setTimeout(() => w.remove(), 2000);
  }

  const CSS = `
  .mascot{position:fixed;right:14px;bottom:calc(var(--navh,0px) + 10px);z-index:40;width:70px;height:78px;border:0;background:transparent;
    padding:0;cursor:pointer;display:grid;place-items:center;filter:drop-shadow(0 6px 6px rgba(20,40,80,.35))}
  .mascot svg{overflow:visible;animation:bot-float 3.2s ease-in-out infinite}
  .mascot.bot3d{width:auto;height:auto}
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
  .helper-pop{position:fixed;right:14px;bottom:calc(var(--navh,0px) + 94px);z-index:41;width:min(380px,calc(100vw - 20px));max-height:min(66vh,560px,calc(100vh - var(--navh,0px) - 104px));
    display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#1f2a5a);border:3px solid var(--ink,#1f2a5a);border-radius:20px;
    box-shadow:0 14px 36px rgba(0,0,0,.35);overflow:hidden;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  .helper-pop[hidden]{display:none}
  .helper-head{display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--ink,#1f2a5a);color:var(--card,#fff)}
  .helper-face{flex:none;width:46px;height:52px;display:grid;place-items:center}
  .helper-face svg{width:34px;height:38px}
  .helper-title{flex:1;line-height:1.25;font-size:.95rem}
  .helper-title span{display:block;font-size:.75rem;opacity:.85;font-weight:400}
  .helper-x{border:0;background:rgba(127,127,127,.35);color:inherit;border-radius:50%;width:26px;height:26px;font-size:17px;cursor:pointer}
  .helper-qs{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px 0}
  /* fundalurile se fac din --card și --ink, deci se citesc și pe tema întunecată a aplicației */
  .askq{border:1px solid #c5cfe8;background:color-mix(in srgb,var(--ink,#1f2a5a) 5%,var(--card,#fff));color:var(--ink,#1f2a5a);border-radius:99px;padding:5px 10px;font-size:.8rem;cursor:pointer}
  .helper-form{display:flex;gap:6px;padding:10px 12px}
  .helper-form input{flex:1;min-width:0;border:2px solid #c5cfe8;border-radius:99px;padding:7px 12px;font:inherit;font-size:.9rem}
  .helper-out{overflow:auto;padding:0 12px 8px;flex:1;min-height:0}
  .helper-q{background:color-mix(in srgb,var(--ink,#1f2a5a) 10%,var(--card,#fff));border-radius:14px 14px 3px 14px;padding:5px 11px;margin:2px 0 8px auto;width:fit-content;max-width:90%;font-weight:700;font-size:.85rem}
  .helper-q:empty{display:none}
  .helper-card{background:color-mix(in srgb,var(--ink,#1f2a5a) 5%,var(--card,#fff));border-radius:14px;padding:9px 11px;margin:6px 0}
  .helper-card p{margin:.3em 0 .5em;font-size:.9rem}
  .helper-kind{font-size:.72rem;color:var(--muted,#6b7394);margin:2px 0}
  .helper-card b{display:block}.helper-card p b,.helper-card li b,.helper-card td b{display:inline}
  .helper-note{margin:0;padding:4px 12px 8px;font-size:.72rem;color:var(--muted,#6b7394);text-align:center}
  :where(.helper-pop) :where(.btn){border:none;background:#2f6fd6;color:#fff;padding:9px 14px;border-radius:8px;font-size:.95rem;cursor:pointer;margin:4px 4px 4px 0}
  :where(.helper-pop) :where(.btn.sec){background:color-mix(in srgb,var(--ink,#1f2a5a) 12%,var(--card,#fff));color:var(--ink,#1f2a5a)}
  .flash-found{animation:found 2s ease-out}
  @keyframes found{0%,30%{box-shadow:0 0 0 4px #ffd43b,0 0 20px 6px rgba(255,212,59,.7)}100%{box-shadow:none}}
  @media(prefers-reduced-motion:reduce){.mascot svg,.mascot .head,.mascot .eye,.mascot .tip,.mascot .shadow,.flash-found{animation:none!important}}
  @media(min-width:900px) and (min-height:620px){.helper-pop{bottom:calc(var(--navh,0px) + 127px)}}
  @media(max-height:520px){.helper-pop{overflow-y:auto}.helper-pop>*{flex-shrink:0}}
  @media(max-width:600px){.mascot{width:58px;height:64px}.helper-pop{right:6px;left:6px;width:auto;max-height:55vh}
    /* după un răspuns, loc pentru el: sugestiile pe un singur rând, fără subtitlu și notă; :where() lasă aplicația să-și impună înălțimea */
    :where(.helper-pop).answered{max-height:min(70vh,calc(100vh - var(--navh,0px) - 104px))}
    .helper-pop.answered .helper-qs{flex:none;flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}.helper-pop.answered .helper-qs>*{flex:none}
    .helper-pop.answered .helper-title span,.helper-pop.answered .helper-note{display:none}}`;

  const ROBOT = '<svg width="46" height="52" viewBox="0 0 64 72"><defs><radialGradient id="abBody" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#6fa8e6"/><stop offset=".55" stop-color="#2f6fb8"/><stop offset="1" stop-color="#173e70"/></radialGradient><radialGradient id="abFace" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d6e2f0"/></radialGradient><radialGradient id="abTip" cx="40%" cy="35%" r="65%"><stop offset="0" stop-color="#fff6c2"/><stop offset="1" stop-color="#f5b400"/></radialGradient><linearGradient id="abShine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><ellipse class="shadow" cx="32" cy="68" rx="17" ry="3.2" fill="#173e70"/><g class="head"><line x1="32" y1="6" x2="32" y2="15" stroke="#2f6fb8" stroke-width="3" stroke-linecap="round"/><circle class="tip" cx="32" cy="6" r="4.2" fill="url(#abTip)"/><rect x="8" y="26" width="5" height="14" rx="2.5" fill="#173e70"/><rect x="51" y="26" width="5" height="14" rx="2.5" fill="#173e70"/><rect x="10" y="14" width="44" height="40" rx="15" fill="url(#abBody)"/><rect x="15" y="21" width="34" height="25" rx="10" fill="url(#abFace)"/><ellipse cx="25" cy="18.5" rx="11" ry="3" fill="url(#abShine)"/><g class="eye"><ellipse cx="25" cy="32" rx="3.4" ry="4.2" fill="#173e70"/><circle cx="26.2" cy="30.6" r="1.2" fill="#fff"/></g><g class="eye"><ellipse cx="39" cy="32" rx="3.4" ry="4.2" fill="#173e70"/><circle cx="40.2" cy="30.6" r="1.2" fill="#fff"/></g><circle class="cheek" cx="20" cy="38" r="2.3" fill="#f7a1a1" opacity=".7"/><circle class="cheek" cx="44" cy="38" r="2.3" fill="#f7a1a1" opacity=".7"/><path class="mouth m-ok" d="M27 39.5 q5 3.5 10 0" stroke="#173e70" stroke-width="2" fill="none" stroke-linecap="round"/><path class="mouth m-happy" d="M26 38.5 q6 6 12 0 z" fill="#173e70"/><path class="mouth m-worry" d="M27 41.5 q5 -3 10 0" stroke="#173e70" stroke-width="2" fill="none" stroke-linecap="round"/></g><rect x="22" y="55" width="20" height="8" rx="4" fill="url(#abBody)"/></svg>';

  // fiecare copie a desenului primește id-urile ei: cu id-uri repetate, culorile s-ar lua din prima copie, iar cea din
  // fereastra închisă (display:none) nu se desenează și robotul rămâne fără corp și față
  let nrSvg = 0;
  function svgUnic(svg) {
    const n = '-' + (++nrSvg), ids = new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
    return svg.replace(/(\bid="|url\(#|href="#)([^")]+)/g, (m, a, id) => ids.has(id) ? a + id + n : m);
  }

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
     Întoarce { toks, hits } cu hits sortate (cel mai bun primul); fiecare hit e o copie a noțiunii + sc, idx,
     inTitlu (cuvintele întrebării sunt în titlu, nu doar undeva în text). */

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
  const schimbate = (a, b) => a.length === b.length && [...a].sort().join('') === [...b].sort().join(''); // aceleași litere, altă ordine
  // un cuvânt care nu începe nicăieri un cuvânt din conținut e înlocuit cu cel mai apropiat cuvânt din conținut, dar numai
  // când e aproape sigur o greșeală: aceeași primă literă și fie litere inversate, fie rădăcina de cel puțin 7 litere.
  // La cuvintele scurte o literă schimbată dă des alt cuvânt corect („lapte” → „fapte”, „planeta” → „planta”): acolo rămâne „Voiai să întrebi…?”
  function corecteaza(k, items, o, f) {
    if (k.length < 4) return k;
    const v = vocabular(items, f);
    if (v.words.some(w => w.startsWith(k))) return k;
    const maxd = k.length >= 12 ? 2 : 1; // o greșeală; două doar la cuvinte foarte lungi (altfel „interjecția” ar deveni „interdicție”)
    let best = null, bd = 9, bc = 0;
    for (const w of v.words) {
      const s = o.stem(w), ds = dist(k, s), dw = dist(k, w), d = Math.min(ds, dw), c = v.cnt.get(w);
      if (d <= maxd && w[0] === k[0] && (k.length >= 7 || schimbate(k, s)) && (d < bd || (d === bd && c > bc))) { best = ds <= dw ? s : w; bd = d; bc = c; }
    }
    return best || k;
  }
  function ruleaza(items, query, o, f) {
    const toks = o.norm(query).split(' ').filter(w => w.length > o.minLen && !o.stop.has(w)).map(o.stem).map(k => corecteaza(k, items, o, f));
    if (!toks.length) return { toks, hits: [] };
    const at = (txt, k) => (' ' + (txt || '')).includes(' ' + k);
    const hits = [];
    const pass = relaxed => items.forEach((x, idx) => {
      let matched = 0, sc = 0, titlu = 0;
      toks.forEach(k => {
        const a = at(x[f.t], k), b = at(x[f.l], k), c = at(x[f.x], k);
        if (a || b || c) matched++;
        if (a) titlu++;
        sc += (a ? 4 : 0) + (b ? 2 : 0) + (c ? 1 : 0);
      });
      if (relaxed ? !toks.some(k => at(x[f.t], k) || at(x[f.l], k)) : matched < (toks.length <= 2 ? toks.length : Math.ceil(toks.length * 2 / 3)) || !sc) return;
      if (matched === toks.length) sc += 3;
      if (o.bonus) sc += o.bonus(x, toks, at) || 0;
      hits.push(Object.assign({}, x, { sc, idx, inTitlu: titlu >= (toks.length <= 2 ? toks.length : Math.ceil(toks.length * 2 / 3)) }));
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

  // ---------- întrebările de fiecare zi, la fel în toate aplicațiile ----------
  /* Se potrivesc doar când întrebarea întreagă e asta („mulțumesc”, „ce fac acum?”), nu și când cuvântul apare într-o
     întrebare despre lecție. Întrebarea vine normalizată (fără diacritice și semne). Ordinea contează. */
  const POLITE = '(?: (?:te rog|robotel\\w*|robo|acum))*$';
  const VREAU = '(?:(?:te rog |acum |imi |mai )*(?:vreau|da mi|dai|poti sa mi dai|as vrea|arata mi|fa mi|pune mi|spune mi|zi mi|hai cu)(?: si| mai| te rog| sa fac| sa vad)* )?';
  const DESPRE = '(?: (?:cu|despre|la|din|de|pentru) (.+?))?';
  const CAND = '(?: (?:maine|poimaine|azi|astazi|luni|marti|miercuri|joi|vineri|sambata|duminica|saptamana viitoare|(?:pe|in) \\d+(?: \\w+)?))?';
  const INTENTII = [
    ['pericol', /\b(vreau|as vrea|imi vine) sa mor\b(?! de)|\bsa ma omor\b|\bsinucid|\bimi fac (singura? )?rau\b|\bma (bate|bat|loveste|lovesc|ameninta) (cineva|un|o|colegi\w*|parinti\w*|tata|mama|acasa|la scoala)\b|\b(rad|rade|isi bat joc) de mine\b/],
    ['trist', /^(?!.*\b(verb\w*|predicat\w*|adjectiv\w*|subiect\w*|propoziti\w*|cuvant\w*|mod|timp|tradu\w*|analiz\w*|conjug\w*|se scrie|se spune)\b).*(\b(sunt|ma simt) (foarte |asa de |asa |prea |cam |tare )?(trist|suparat|deprimat|disperat|speriat|descurajat|singur|prost|proast)a?\b|\bam luat (o )?(nota )?(foarte )?(mica|proasta|rea|slaba)\b|^am luat (un |nota )?[1-4]( la \w+)?$|\bnu sunt bun(a)? de nimic\b|\bimi vine sa plang\b)/],
    ['salut', new RegExp('^(buna|buna ziua|buna dimineata|buna seara|salut|salutare|hei|hey|hello|hi|ceau|ciao|servus|noroc)( ce (mai )?faci)?' + POLITE)],
    ['multumesc', new RegExp('^(ok |bine |super )?(multumesc|multumim|mersi|merci|ms|thanks|thank you|danke)( (mult|frumos|foarte mult|pentru ajutor))*' + POLITE)],
    ['cine', new RegExp('^((cine|ce) esti( tu)?|(tu )?esti (tu )?(un |o )?(robot|om|real|persoana|program|viu|ai|inteligenta artificiala|chatgpt)( adevarat| real)?|cum te (cheama|numesti)|cine te a (facut|creat))' + POLITE)],
    ['poti', new RegExp('^(ce (mai )?(poti|stii)( tu)?( sa)?( faci| face)?|cu ce (ma|ne) (poti ajuta|ajuti)|cum (ma|ne) (poti ajuta|ajuti)|la ce (esti bun|folosesti)|ce (pot|sa) te intreb|ce pot sa te intreb)' + POLITE)],
    ['ajutor', new RegExp('^(ajutor|help|ajuta ma|ma (poti ajuta|ajuti)|am nevoie de ajutor|vreau ajutor)' + POLITE)],
    // continuarea discuției: „dă-mi un exercițiu (despre verb)”, „încă un exemplu”, „explică mai simplu”; ultimul grup = despre ce
    ['exercitiu', new RegExp('^' + VREAU + '(?:inca |alt |alta |un |o |niste |cateva |mai multe )*(?:exercitii|exercitiu|probleme|problema)' + DESPRE + POLITE)],
    ['exercitiu', new RegExp('^(?:(?:vreau|hai|as vrea) )?(?:sa )?(?:exersez|exersam|ma antrenez)(?: ceva)?' + DESPRE + POLITE)],
    // „întreabă-mă tu”, „ascultă-mă la verb”: robotelul pune întrebări în fereastra lui (antrenor.v1.js); fără antrenor, ca „vreau să exersez”
    ['intreaba', new RegExp('^(?:mai |hai |te rog )*(?:(?:intreaba|testeaza|verifica|asculta|examineaza) ma(?: tu| si| ceva| iar)*|(?:pune mi|da mi|vreau|inca|alte)(?: inca| alte)?(?: \\d+| cinci| zece| cateva| niste| o)? intrebar(?:i|e)|continua intrebarile)' + DESPRE + POLITE)],
    // „Găsește greșeala”, „hai să căutăm greșeala la fracții”; „fișă de tipărit”, „fă-mi o fișă la verb” (antrenor.v1.js)
    ['gaseste', new RegExp('^' + VREAU + '(?:hai )?(?:sa )?(?:gasesc|gaseste|gasim|gasi|caut|cauta|cautam) (?:o )?(?:greseala|greselile|greseli)' + DESPRE + POLITE)],
    ['litere', new RegExp('^' + VREAU + '(?:(?:mareste|micsoreaza|schimba|fa)(?: mi)? )?(?:(?:cu |la )?(?:litere|literele|scris|scrisul|text|textul)(?: sa fie)?(?: mai)? (?:mari|mic[ai]?|mare|aerisit\\w*|rare?)|(?:marimea |spatierea )(?:literelor|scrisului|textului)|(?:mareste|micsoreaza) (?:literele|scrisul|textul)|nu vad (?:bine )?(?:literele|scrisul|textul|bine)|literele sunt prea mici)' + POLITE)],
    ['fisa', new RegExp('^' + VREAU + '(?:(?:hai )?(?:sa )?(?:tiparesc|tipareste|printez|printeaza|fac)(?: mi)? )?(?:un |o |niste |alta )?(?:fisa|fise|exercitii pe hartie|intrebari pe hartie)(?: noua)?(?! (?:de|cu) (?:lectura|personaj\\w*|observ\\w*))(?: de (?:lucru|tiparit|printat|exercitii|intrebari))?(?: cu \\d+ (?:de )?(?:intrebari|exercitii))?' + DESPRE + POLITE)],
    ['greseala', /^(dar |si |explica mi |arata mi |nu inteleg |spune mi )?((de ce|unde|cu ce|ce|cum) (e|este|am|era|a fost) (asta |aici |raspunsul (meu )?)?gresit[ao]?( (eu|aici|asta|la (asta|aceasta|intrebarea asta|exercitiul asta)))*|de ce nu (e|este|era) (asta |raspunsul (meu )?)?(bine|bun|corect)( (asta|aici|raspunsul( meu)?|cum am scris|ce am scris))*|(care (e|este) |ce )?greseala (mea|asta|am facut))( robotel\w*)?$/],
    // „Evaluarea Națională”, „când e evaluarea națională”, „fă-mi o simulare” (antrenor.v1.js, în aplicațiile cu cfg.evaluare)
    ['evaluare', new RegExp('\\bevaluar(?:e|ea|ii) nationala\\b|^' + VREAU + '(?:(?:hai )?(?:sa )?(?:fac|facem|incep|dau) )?(?:o )?simulare(?: scurta| de \\d+ (?:de )?minute)?' + POLITE)],
    // „am test vineri la fracții”, „fă-mi un plan pentru test”, „planul meu” (antrenor.v1.js)
    ['plan', new RegExp('^(?!.*\\b(?:ce (?:e|este|inseamna)|cum (?:e|este|fac|incep|dau)|unde|cate|cat)\\b)(?!.*\\b(?:nota|terminat|picat) )(?:.*\\b(?:am|avem|voi avea|vom avea|o sa (?:am|avem)|urmeaza|vine)' + CAND + '(?: un| o| si| iar| mare| importanta?)*' + CAND + ' (?:test|testul|lucrare|lucrarea|evaluare|evaluarea|teza|extemporal|examen|verificare|interviu|interviul)\\b|(?=.*\\b' + CAND.slice(4, -2) + ')(?:.*\\b)?(?:dau|dam|dam un) (?:un |o )?(?:test|lucrare|teza|extemporal|examen)\\b)')],
    ['plan', /^(arata |vezi |care (e |este )|fa |vreau |sterge |anuleaza |opreste )?(mi )?(un )?planul?( meu| de (invatare|invatat|studiu)| pentru (un |o )?(test\w*|lucrare|teza))?$|^(fa mi|vreau|ajuta ma|cum)\b.*\b(plan|invat|pregatesc|pregatire)\b.*\b(pentru|la) (un |o )?(test\w*|lucrare\w*|teza|evaluare\w*|extemporal\w*|interviu\w*)\b|^(nu mai am (test|lucrare|teza)|renunt la plan|cand (am|e|este|dau) test(ul)?)$/],
    // „fă-mi un rezumat la fracții”, „fracții pe scurt”; „ce e rezumatul” și „cum fac un rezumat” rămân întrebări despre lecție
    ['rezumat', new RegExp('^' + VREAU + '(?:un |o |inca un )?(?:scurt |scurta |mic |mica )?(?:rezumat|recapitulare|sinteza)(?: scurta?)? (?:la|despre|din|pentru|cu) (?!(?:un|o|text|textul|poveste\\w*|carte\\w*|roman\\w*)\\b)(.+?)' + POLITE)],
    ['rezumat', new RegExp('^(?!explica|mai )(?:spune mi |zi mi )?(.+?) pe scurt' + POLITE)],
    ['plictisit', new RegExp('^(?:(?:eu |cam |asa )*(?:m am (?:cam )?plictisit|ma (?:cam )?plictisesc|(?:e|este) (?:asa |prea |foarte )*plictisitor|ce plictiseala|n am chef|nu (?:mai )?am chef|nu (?:mai )?vreau sa (?:mai )?(?:invat|fac lectii|exersez)|(?:sunt|am) (?:asa |prea |cam |foarte |tare )*obosita?|(?:vreau|fac|facem|pot sa fac|pot face) (?:o )?pauza|(?:vreau|hai) sa (?:ma joc|ne jucam))(?: (?:de|sa) (?:nimic|invat\\w*|lectii|exersez|scoala|ceva)| azi| deloc| deja)*)' + POLITE)],
    ['exemplu', new RegExp('^' + VREAU + '(?:inca |alt |un |niste |cateva |mai multe |de )*(?:exemple|exemplu)' + DESPRE + POLITE)],
    ['simplu', new RegExp('^(?:poti sa )?(?:imi )?explic[ai]?(?: mi)? mai (?:simplu|clar|usor|pe scurt) (?:ce (?:e|este|inseamna) )?(?!te rog|robo)(.+?)' + POLITE)],
    ['indiciu', new RegExp('^(vreau |da mi |imi dai |as vrea )?(si )?(un |inca un |alt |mai vreau un )?(indiciu|indicii|pont|hint)( la (intrebarea )?(asta|aceasta))?' + POLITE)],
    ['raspuns', new RegExp('^((care (e|este)|spune mi|da mi|zi mi) raspunsul( corect)?( la (asta|intrebarea asta|intrebare))?)' + POLITE)],
    ['neinteles', new RegExp('^((tot |eu )?nu (am )?(inteleg|inteles|pricep)( (nimic|deloc|asta|intrebarea|exercitiul|lectia|lectia asta|lectia aceasta))?|(explica( mi)? )?(mai )?(simplu|clar|usor)|explica mi (altfel|din nou|asta)|nu stiu( (cum|ce sa fac|sa fac asta|asta))?|e (prea )?greu|m am blocat)' + POLITE)],
    ['acum', /^(ce|cu ce) (sa |ar trebui sa |imi recomanzi sa |pot sa )?(fac|invat|incep|exersez|repet|lucrez|continui|recomanzi|imi recomanzi|urmeaza)( eu)?( (acum|azi|astazi|mai departe|in continuare|prima data|intai|mai intai))*( robotel\w*)?$|^de unde (sa )?(incep|continui)$/],
    ['mut', /\b(mut|muta|transfer\w*|salvez|salveaza|copiez|pastrez)\b.*\b(progres\w*|statistici\w*|datele)\b|\bprogres\w*\b.*\b(alt|noul|nou) (telefon|calculator|laptop|dispozitiv|browser)/],
    ['sterg', /\b(sterg|resetez|anulez)\b.*\b(progres\w*|statistici\w*|datele)\b/],
    ['fara', /^(arata( mi)? |vezi )?(intrebari(le)?) (fara raspuns|la care nu (stii|ai stiut|ai raspuns)( sa raspunzi)?)$/],
  ];
  function intentie(q) { const n = norm(q), x = n && !/[„”"«»]/.test(q) && INTENTII.find(i => i[1].test(n)); return x ? x[0] : null; }

  // „diferența dintre X și Y”, „prin ce se deosebește X de Y” → felurile în care se poate despărți în două; altfel null
  function douaNotiuni(q) {
    const t = String(q).trim().replace(/[?!.]+$/, '').replace(/[„”"«»]/g, '').replace(/( te rog| robotel\p{L}*)+$/iu, '');
    let m = /(?:diferen[țţt]a|diferen[țţt]ele|diferen[țţt][ăa]|deosebirea|deosebirile|deosebire)(?:\s+(?:e|este|sunt|exist[ăa]))?\s+(?:dintre|[îi]ntre)\s+(.+)$/iu.exec(t), sep = / [șşs]i /giu;
    if (!m) { m = /(?:(?:prin|cu) ce|cum) (?:se )?(?:deosebe[șşs][țţt]?[ce]?|deosebesc|difer[ăa])\s+(.+)$/iu.exec(t) || /^compar[ăa](?:-mi)?\s+(.+)$/iu.exec(t); sep = / (?:de|cu|fa[țţt][ăa] de|[șşs]i) /giu; }
    if (!m) return null;
    const out = []; let x; while ((x = sep.exec(m[1]))) out.push([m[1].slice(0, x.index).trim(), m[1].slice(x.index + x[0].length).trim()]);
    return out.length ? out.filter(p => p[0] && p[1]) : null;
  }
  /* Cereri de limba română pe care un program cu răspunsuri pregătite nu le poate face: să verifice sau să analizeze un cuvânt
     ori o propoziție. Căutarea ar găsi „scrie” în „Rezumatul scris” și ar da-o drept răspuns. { ce: despre ce a întrebat, poate, reguli } */
  const LIMITE = [
    { re: /^cum (?:se |sa |as )?(?:scriu|scrie|scrii)(?: corect)? (?:cuvantul |cuvintele |corect )?(?!un |o |niste )(.+)$|^(?:e|este|se scrie|se spune|care e|care este|cum e|cum este)(?: mai)?(?: forma)?(?: corecta?| bine)?:? (.+ sau .+)$/, poate: 'Nu pot verifica eu cum se scrie un cuvânt. Caută-l în DOOM, dicționarul ortografic, sau pe dexonline.ro.', reguli: ['Cratima', 'Ortograma', 'Apostroful'] },
    { re: /^ce parte (?:de|a) vorb\w* (?:e|este|sunt)(?: cuvantul)? (.+)$/, reguli: ['Substantivul', 'Adjectivul', 'Verbul', 'Adverbul', 'Pronumele'] },
    { re: /^ce (?:functie|functia|rol)(?: sintactica)? (?:are|e|este)(?: cuvantul)? (.+)$|^ce parte de propozitie (?:e|este)(?: cuvantul)? (.+)$/, reguli: ['Subiectul', 'Predicatul', 'Atributul', 'Complementul direct'] },
    { re: /^(?:in )?ce caz (?:are|e|este|sta)(?: cuvantul)? (.+)$/, reguli: ['Cazul nominativ', 'Cazul acuzativ', 'Cazul dativ', 'Cazul genitiv'] },
    { re: /^(?:la )?ce (?:mod|timp)(?: si timp)? (?:e|este|are|sta)(?: verbul)? (.+)$|^(?:conjuga|conjugati)(?: mi)?(?: verbul)? (.+)$/, reguli: ['Verbul', 'Modul indicativ', 'Modul conjunctiv'] },
    { re: /^(?:analizeaza|analizati|fa analiza|analiza)(?: mi)?(?: sintactic| morfologic| la| propozitia| fraza| cuvantul| cuvintele| textul)* (.+)$/, reguli: ['Subiectul', 'Predicatul', 'Atributul'] },
    { re: /^(?:cum se )?(?:desparte|despart|imparte)(?: mi)? in silabe(?: cuvantul)? (.+)$|^cate silabe (?:are|sunt in)(?: cuvantul)? (.+)$/, reguli: ['Despărțirea în silabe', 'Diftongul', 'Hiatul'] },
    { re: /^(?:da mi |spune mi |care (?:e|este) )?(?:un |o )?(?:sinonim|sinonimul|sinonime|antonim|antonimul|antonime|opusul)(?: (?:pentru|la|lui|al|de la|cuvantului))+ (.+)$/, poate: 'Nu am o listă de sinonime și antonime. Le găsești pe dexonline.ro.', reguli: ['Sinonimele', 'Antonimele'] },
    { re: /^(?:care (?:e|este) )?plural\w*(?: (?:la|lui|de la|pentru|cuvantului))+ (.+)$/, reguli: ['Substantivul', 'Numărul substantivului'] },
    { re: /^ce inseamna cuvant\w* (.+)$/, poate: 'Nu am un dicționar. Caută cuvântul pe dexonline.ro.', reguli: [] },
  ];
  function limita(q) {
    const n = norm(q); for (const l of LIMITE) { const m = l.re.exec(n); if (m) return { ce: m.slice(1).find(Boolean).replace(/ (te rog|robotel\w*)$/, ''), poate: l.poate, reguli: l.reguli }; }
    return null;
  }

  // ce se învață în fiecare aplicație: când robotul nu știe, trimite la cea potrivită („Asta e la Matematică”)
  const SITE = 'https://talantul-in-negot.github.io/';
  const MATERII = [
    { app: 'romana', nume: 'Limba română', zis: 'romana|limba romana|gramatica', re: /\b(substantiv|adjectiv|pronume|adverb|prepoziti|conjuncti|predicat|complement|atribut|diftong|triftong|hiat|silab|desinent|gerunzi|participi|genitiv|dativ|acuzativ|vocativ|narati|narator|personaj|metafor|epitet|sinonim|antonim|omonim|gramatic|basm)\w*/g },
    { app: 'matematica', nume: 'Matematică', zis: 'matematica|mate', re: /\b(fracti|procent|ecuati|divizor|divizibil|multiplu|cmmdc|cmmmc|unghi|triunghi|bisectoare|mediatoare|perpendicular|perimetr|multimi|multimea|proporti|geometri|pitagora|inmultir|impartir)\w*|\bnumar(ul)? prim\b|\bnumere (prime|intregi|rationale)\b|\b(raza|aria|diametrul|lungimea) cercului\b/g },
    { app: 'fizica', nume: 'Fizică', zis: 'fizica', re: /\b(vitez|densitat|traiectori|mobilul|cronometr|fizicii|fizician|inert|newton)\w*|\bmarim\w+ fizic\w+|\bmiscare\w* (rectilini|uniform)\w*/g },
    { app: 'engleza', nume: 'Engleză', zis: 'engleza|limba engleza', re: /\b(engleza|englezeste|past simple|did not|didn t|verbe neregulate|irregular)\b/g },
    { app: 'germana', nume: 'Germană', zis: 'germana|limba germana', re: /\b(germana|nemteste|deutsch|der die das)\b/g },
    { app: 'pian', nume: 'Pian', zis: 'pian|pianul', re: /\b(pian|pianul|orga|partitura|clape|clapele|portativ\w*|note muzicale)\b/g },
    { app: 'citim-impreuna', nume: 'Citim împreună', zis: 'citim impreuna|biblia', re: /\b(biblia|biblie|verset\w*|goliat|samuel|evanghel\w*|epistol\w*)\b/g },
    { app: 'interviu', nume: 'Interviu', zis: 'interviu', re: /\b(interviu|java|javascript|sql|spring|programare|programator)\b/g },
  ];
  // „cât face 12 x 7”, „3/4 + 1/2”: un calcul, nu o dată sau un scor (semnele se pierd în norm())
  const CALCUL = /^(?:c[âa]t (?:face|fac|e|este)|calculeaz[ăa]|rezolv[ăa]) [\d(-][\d\s.,()+*x×·:/^%–−-]*(?:[-+*x×·:/^%–−]|ori|plus|minus|din|[îi]mp[ăa]r[țţt]it la|[îi]nmul[țţt]it cu)\s*[\d(]|^\d[\d.,/]*\s*[+*x×·]\s*\d[\d\s.,()+*x×·:/-]*$/i;
  /* Aplicația de care ține întrebarea, sau null dacă nu e clar ori e chiar cea deschisă. */
  function altaMaterie(q, acum) {
    const n = norm(q), scor = MATERII.map(m => ({ m, k: (n.match(m.re) || []).length + (m.app === 'matematica' && CALCUL.test(String(q).trim()) ? 2 : 0) })).filter(x => x.k).sort((a, b) => b.k - a.k);
    return !scor.length || scor[0].m.app === acum || (scor[1] && scor[1].k === scor[0].k) ? null : scor[0].m;
  }
  const CERUT = '^(?:(?:unde (?:e|este|gasesc)|vreau(?: sa invat)?|deschide|du ma la|mergi la|arata mi|aplicatia)(?: la)?(?: aplicatia)?(?: de| la)? )?(?:';
  const cerut = (q, acum) => MATERII.find(m => m.app !== acum && new RegExp(CERUT + m.zis + ')$').test(norm(q))) || null;

  /* Răspunsul corect nu are ce căuta într-un indiciu: unde apare în regulă, se acoperă cu „…”.
     Întoarce null dacă nu se poate acoperi (de ex. e scris cu alte diacritice): atunci regula nu se arată deloc. */
  function ascunde(text, raspunsuri) {
    let t = String(text == null ? '' : text);
    const lista = raspunsuri.map(r => String(r == null ? '' : r).replace(/<[^>]+>|\*\*|\[\[|\]\]/g, '').trim().replace(/[.!?]+$/, '')).filter(r => /\p{L}{3}/u.test(r));
    for (const r of lista) {
      const tipar = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      t = t.replace(new RegExp('(^|[^\\p{L}\\d])' + tipar + '(?![\\p{L}\\d])', 'giu'), '$1…');
      // răspuns de un cuvânt: și formele lui („antonime” → „Antonimele”)
      const rad = /^[\p{L}-]+$/u.test(r) ? norm(r).replace(/[aeiu]+$/, '') : '';
      if (rad.length >= 4) t = t.replace(/\p{L}+/gu, c => { const k = norm(c); return k.startsWith(rad) && k.length - rad.length <= 5 ? '…' : c; });
    }
    const n = ' ' + norm(t.replace(/\*\*|\[\[|\]\]|\{\{|\}\}/g, '')) + ' '; // marcajele pot tăia cuvântul: „scr{{ii}}”
    return lista.some(r => n.includes(' ' + norm(r) + ' ')) ? null : t;
  }
  /* Textul pentru citit cu voce tare: fără emoji, cu semnele spuse în cuvinte, tăiat în propoziții (vocile unor browsere se opresc după
     vreo 15 secunde de text). */
  function rostit(text) {
    let t = String(text).replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').replace(/[„”"«»*_`]/g, '');
    t = t.replace(/(\d) ?km\/h\b/g, '$1 kilometri pe oră').replace(/(\d) ?m\/s\b/g, '$1 metri pe secundă').replace(/ ?≈ ?/g, ' aproximativ ').replace(/ ?= ?/g, ' egal ').replace(/ ?[·×] ?/g, ' ori ').replace(/(\d) ?: ?(?=\d)/g, '$1 împărțit la ').replace(/(\d|\)) ?\+ ?/g, '$1 plus ').replace(/(\d|\)) [-−–] /g, '$1 minus ').replace(/(^|[\s(])[-−](?=\d)/g, '$1minus ').replace(/(\d)\/(?=\d)/g, '$1 supra ').replace(/²/g, ' la pătrat').replace(/³/g, ' la a treia').replace(/ ?→ ?/g, ', ');
    return t.split(/\n+|(?<=[.!?;]) +/).map(x => x.replace(/\s+/g, ' ').trim()).filter(x => /[\p{L}\d]/u.test(x));
  }
  // prima propoziție a unei explicații mai lungi („pe scurt”); null dacă explicația e deja scurtă
  function peScurt(text) {
    const t = String(text || '').trim(), re = /[.!?](?=\s+[„"]?\p{Lu})/gu; let m;
    while ((m = re.exec(t))) {
      const p = t.slice(0, m.index + 1);
      if (p.length < 25 || /(^|[\s(])(pers|nr|ex|aux|etc|pag|cap|fig|lat|\p{L})\.$/iu.test(p) || (p.split('{{').length !== p.split('}}').length)) continue;
      return p.length <= 220 && p.length < t.length * .75 ? p : null;
    }
    return null;
  }
  /* Setul de exerciții care ține cel mai mult de o noțiune: numele setului sau întrebările lui conțin toate cuvintele ei.
     seturi: [{ nume, intrebari: () => […], mergi }]; întoarce { set, intrebari (cele despre noțiune), numele: true dacă setul o are în nume } sau null. */
  function alegeSet(nume, seturi) {
    // „c.m.m.d.c.” = cmmdc, „30%” = 30 procente
    const chei = s => norm(String(s).replace(/(?:\p{L}\.){3,}/gu, x => ' ' + x.replace(/\./g, '') + ' ').replace(/%/g, ' procent ')).split(' ').filter(w => w && (w.length > 2 || /^\d+$/.test(w)) && !STOP.has(w)).map(w => stem(w));
    const curat = s => String(s).replace(/<[^>]+>/g, ' ');
    let best = null;
    for (const v of variante(nume)) {
      const k = chei(v); if (!k.length) continue;
      const are = t => { const c = ' ' + chei(t).join(' '); return k.every(x => c.includes(' ' + x)); };
      for (const set of seturi) {
        const q = set.intrebari(), ale = q.filter(x => are(curat([x.q].concat(x.options || [], x.answers || [], x.why || []).join(' '))));
        // exemplele trebuie să fie chiar despre noțiune: în enunț sau în răspunsul corect, nu într-o variantă greșită
        const exacte = q.filter(x => are(curat(x.q)) || raspunsuriBune(x).some(r => are(curat(r))));
        const sc = (are(set.nume) ? 100 : 0) + (q.length ? 50 * ale.length / q.length : 0) + Math.min(ale.length, 10);
        if (sc > 0 && (!best || sc > best.sc)) best = { sc, set, intrebari: exacte.length ? exacte : are(set.nume) ? q : [], numele: are(set.nume) };
      }
    }
    return best;
  }
  const raspunsuriBune = q => q.type === 'mcq' || (!q.type && q.options) ? [q.options[q.answer]] : q.type === 'fill' ? [].concat(q.answers || q.answer || [], q.show || []) : [];

  // ---------- întrebarea la care lucrează elevul ----------
  /* Playerul comun anunță fiecare întrebare arătată (`exercitii:intrebare`: { q, mod, nod }) și fiecare răspuns
     (`exercitii:raspuns`). O aplicație cu exercițiile ei cheamă direct Robotel.intrebare(…) și Robotel.raspuns(…). */
  let ARATATE = [], laRaspunsNou = null, CEAS = 0; // CEAS: ce a fost mai aproape de „acum”, noțiunea sau întrebarea
  const vazut = el => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) if (e.hidden || getComputedStyle(e).display === 'none') return false; return !!el && el.isConnected; };
  const peEcran = el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
  function intrebareNoua(d) { if (d && d.q) ARATATE = ARATATE.slice(-39).concat({ q: d.q, mod: d.mod || 'exersare', nod: d.nod || null, gata: false, nivel: 0, la: ++CEAS }); }
  function raspunsNou(d) {
    if (!d || !d.q) return;
    let x = null; for (const y of ARATATE) if (y.q === d.q) x = y;
    if (!x) x = { q: d.q, mod: d.mod, nod: null };
    x.gata = true; x.ok = !!d.ok; x.la = ++CEAS;
    x.dat = d.dat; x.val = d.val; // ce a răspuns elevul (text și valoare), pentru „Unde am greșit?”
    if (laRaspunsNou && d.mod !== 'test') laRaspunsNou(x);
  }
  const ultimaGresita = () => ARATATE.filter(x => x.gata && x.ok === false).sort((a, b) => b.la - a.la)[0] || null;
  // { test: true } = se dă un test cu notă; altfel întrebarea deschisă (nerăspunsă, dacă există) sau null
  function curenta() {
    const v = ARATATE.filter(x => x.nod && vazut(x.nod));
    if (v.some(x => x.mod === 'test' && !x.gata)) return { test: true };
    const libere = v.filter(x => !x.gata && x.mod !== 'test');
    return libere.find(x => peEcran(x.nod)) || libere[0] || v.filter(x => x.gata && x.mod !== 'test').pop() || null;
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('exercitii:intrebare', e => intrebareNoua(e.detail));
    document.addEventListener('exercitii:raspuns', e => raspunsNou(e.detail));
  }

  // ---------- întrebările fără răspuns ----------
  // rămân doar în browserul acesta (nu intră nici în fișierul „Salvează progresul”); nimic nu pleacă în rețea
  const CHEIE_FARA = 'robotel:fara-raspuns', MAX_FARA = 100;
  function faraRaspuns() { try { const x = JSON.parse(localStorage.getItem(CHEIE_FARA)); return Array.isArray(x) ? x.filter(i => i && typeof i.q === 'string' && typeof i.a === 'string') : []; } catch (e) { return []; } }
  function noteazaFara(q, app) {
    q = cut(String(q).trim(), 80);
    if (norm(q).length < 3 || /@|\d[\d .-]{5,}\d/.test(q)) return; // adrese de mail și numere de telefon nu se păstrează
    const l = faraRaspuns(), i = l.findIndex(x => x.a === app && norm(x.q) === norm(q)), x = i >= 0 ? l.splice(i, 1)[0] : { a: app, q, n: 0 };
    x.n = (+x.n || 0) + 1; x.t = Date.now(); l.unshift(x);
    try { localStorage.setItem(CHEIE_FARA, JSON.stringify(l.slice(0, MAX_FARA))); } catch (e) { /* fără stocare */ }
  }

  // cu :where(), orice stil al aplicației are întâietate
  const GHID_CSS = `
  :where(.rb-sug,.rb-act){font:inherit;font-size:.9rem;cursor:pointer;border-radius:99px;padding:6px 12px;margin:3px 6px 3px 0;border:1.5px solid color-mix(in srgb,currentColor 35%,transparent);background:transparent;color:inherit;text-align:left;text-decoration:none;display:inline-block}
  :where(.rb-act){font-weight:700}
  :where(.rb-doua){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:8px;align-items:stretch}
  :where(.rb-doua)>*{margin:0 0 8px}
  :where(.rb-pasi){margin:.3em 0 .5em 1.3em;padding:0}
  :where(.rb-pasi) li{margin:3px 0}
  .rb-oferta{position:fixed;z-index:42;width:min(250px,calc(100vw - 16px));box-sizing:border-box;background:#fff;color:#1f2a5a;border:2px solid #2f6fd6;border-radius:14px;padding:10px 12px;box-shadow:0 6px 20px rgba(20,30,70,.25);font-size:.92rem;line-height:1.35}
  .rb-oferta p{margin:0 0 8px}
  .rb-oferta button{border:2px solid #2f6fd6;background:#fff;color:#2458ad;border-radius:99px;padding:7px 13px;margin:0 6px 0 0;font:inherit;font-weight:700;cursor:pointer}
  .rb-oferta .da{background:#2f6fd6;color:#fff}
  @media print{.rb-oferta{display:none}}`;

  // ---------- mărimea literelor și spațierea, la fel în toate aplicațiile de pe acest aparat ----------
  /* { m: 0 | 1 | 2, s: 0 | 1 } în „talantul-litere”; pagina primește data-litere și data-spatiu. Se mărește conținutul (main; unde nu
     există main, literele în rem), nu și robotul sau meniurile fixe. La tipărit nu se schimbă nimic. */
  const LITERE = 'talantul-litere', MARIMI = [['Normale', 1], ['Mari', 1.15], ['Foarte mari', 1.3]];
  const CSS_LITERE = '@media screen{' + [1, 2].map(i => { const z = MARIMI[i][1], a = 'html[data-litere="' + i + '"]';
    return a + ' :is(main,[data-rb="raspuns"],.st-corp,.rb-sim>:not(.rb-sim-cap)){zoom:' + z + '}' + a + ' main main{zoom:1}' + a + ':not(:has(main)){font-size:' + z * 100 + '%}'; }).join('') +
    'html[data-spatiu] :is(main,[data-rb="raspuns"],.st-corp,.rb-sim),html[data-spatiu]:not(:has(main)) body{letter-spacing:.05em;word-spacing:.16em}' +
    'html[data-spatiu] :is(p,li,dd,td,.q,.opt,.fb,small){line-height:1.8}}';
  function litere(nou) {
    let o = { m: 0, s: 0 }; try { const x = JSON.parse(localStorage.getItem(LITERE)); if (x) o = { m: MARIMI[x.m] ? +x.m : 0, s: x.s ? 1 : 0 }; } catch (e) { /* rămân cele normale */ }
    if (nou) { Object.assign(o, nou); try { localStorage.setItem(LITERE, JSON.stringify(o)); } catch (e) { /* doar acum */ } }
    const r = document.documentElement; if (o.m) r.dataset.litere = o.m; else delete r.dataset.litere; if (o.s) r.dataset.spatiu = 1; else delete r.dataset.spatiu;
    if ((o.m || o.s) && !document.getElementById('rb-litere')) document.head.append(h('style', { id: 'rb-litere' }, CSS_LITERE));
    return o;
  }

  const R = { v: 2, litere, intentie, douaNotiuni, limita, altaMaterie, ascunde, raspunsuriBune, rostit, peScurt, alegeSet, materii: MATERII, faraRaspuns, intrebare: intrebareNoua, raspuns: raspunsNou, h, norm, stem, cut, cauta, variante, apropiate, vezisi, sin: [], stop: STOP, svg: ROBOT, open() {}, close() {}, toggle() {}, sarbatoreste() {}, titlu() {}, ask() {}, say() {}, react() {} };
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
    // unde pagina nu lasă legături spre server (CSP, ca în citim-impreuna), butonul nu apare
    const adresaAI = () => { const u = cfg.ai === false ? '' : cfg.ai || AI_URL, csp = document.querySelector('meta[http-equiv="Content-Security-Policy" i]'); return csp && !csp.content.includes(u) ? '' : u; };
    if (adresaAI()) cfg.nota = 'Răspunsurile vin din aplicație. Doar cele de la „Întreabă AI-ul” sunt scrise de o inteligență artificială.';
    if (cfg.svg !== ROBOT) R.svg = cfg.svg;
    if (cfg.sinonime) R.sin = cfg.sinonime;
    R.clasaSug = cfg.clasaSugestie;

    litere(); addEventListener('storage', e => { if (e.key === LITERE) litere(); });
    if (cfg.stil) document.head.prepend(h('style', { id: 'robotel-css' }, CSS)); // primul, ca aplicația să-l poată suprascrie

    // ---------- fereastra ----------
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const tpl = document.createElement('template');
    tpl.innerHTML = (cfg.panou || PANOU).trim()
      .replace(/\{svg\}/g, () => svgUnic(cfg.svg)).replace(/\{(titlu|subtitlu|placeholder|nota)\}/g, (m, k) => esc(cfg[k]));
    const pop = tpl.content.firstElementChild;
    pop.hidden = true;
    // ferestrele proprii (cfg.panou) au nota scrisă în ele („nu e inteligență artificială”): cu AI-ul pornit nu mai e adevărată
    if (adresaAI()) pop.querySelectorAll('.helper-note, .hnote, .anote').forEach(n => { n.textContent = cfg.nota; n.removeAttribute('title'); });
    const part = n => pop.querySelector(`[data-rb="${n}"]`);
    const face = part('fata'), chips = part('sugestii'), form = part('form'), input = part('intrebare'), out = part('raspuns'), xbtn = part('inchide');
    document.body.append(pop);
    // „Aa”: mărimea literelor, lângă butonul de închidere
    if (xbtn) xbtn.before(h('button', { type: 'button', class: xbtn.className, 'data-rb': 'litere', 'aria-label': 'Mărimea literelor', title: 'Mărimea literelor', style: 'font-size:12px;font-weight:700;padding:0', onclick: () => say(null, cardLitere()) }, 'Aa'));
    function cardLitere() {
      const o = litere(), corp = h('div', { class: 'helper-card rb-litere' });
      const b = (text, ales, nou) => h('button', { type: 'button', class: 'btn' + (ales ? '' : ' sec ghost'), 'aria-pressed': String(ales), onclick: () => { litere(nou); const k = [...corp.querySelectorAll('button')].indexOf(document.activeElement); corp.replaceWith(cardLitere()[0]); const n = out.querySelectorAll('.rb-litere button')[k]; if (n) n.focus({ preventScroll: true }); } }, (ales ? '✓ ' : '') + text);
      corp.append(h('p', {}, h('b', {}, 'Literele')), h('div', {}, ...MARIMI.map(([t], i) => b(t, o.m === i, { m: i }))), h('p', {}, h('b', {}, 'Spațiul dintre litere și rânduri')), h('div', {}, b('Obișnuit', !o.s, { s: 0 }), b('Mai aerisit', !!o.s, { s: 1 })), h('p', {}, h('small', {}, 'Rămâne așa în toate aplicațiile de pe acest aparat.')));
      return [corp];
    }

    // ---------- mascota ----------
    let laPrimaDeschidere = null; // robotul 3D, cu economizorul de date
    let mascot = typeof cfg.mascota === 'string' ? document.querySelector(cfg.mascota) : cfg.mascota;
    const ownMascot = !mascot; // clasele de stare (happy/worry/hop) le pune doar pe mascota lui
    if (!mascot) {
      mascot = h('button', { type: 'button', class: 'mascot', 'aria-label': cfg.titlu });
      mascot.innerHTML = svgUnic(cfg.svg).replace(/width="46" height="52"/, 'width="60" height="68"');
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
            target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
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
      return h('div', { class: 'helper-card' }, h('p', {}, lab0.length ? 'Voiai să întrebi:' : 'Poți încerca, de exemplu:'), ...lab.map(l => h('button', { type: 'button', class: (cfg.clasaSugestie + ' rb-sug').trim(), onclick: () => ask(l) }, l)));
    }
    R.voiaiSa = voiaiSa;
    /* Scheletul comun al unui răspuns de aplicație: întrebări frecvente → rezultatul căutării (doar dacă e destul de bun)
       → „Vezi și” → „nu am găsit” cu „Voiai să întrebi…?”. Aplicația dă datele și felul de a desena cardurile.
       o: { q, faq: [{k: regex, …}], hits (cel mai bun primul, cu .sc), pre: [noduri puse primele], post: [noduri după rezultate],
            nesigur: true (potrivirile doar din text nu sunt date drept răspuns; fără el, textul e chiar răspunsul, ca regulile din engleza),
            prag (scorul sub care căutarea cedează în fața întrebării frecvente, 7), nVezi (3), same(a, b) (rezultate de același fel),
            carduri: { faq(f), hit(x, mare), eticheta(text, fel: 'gasit'|'vezi'), nimic() → noduri }, cand: [{label, n}] pentru „Voiai să întrebi…?” }
       Întoarce { noduri, gasit } (gasit: null = potrivire nesigură); reacția robotului o face ask() singur, după gasit. */
    const NESIGUR = 'Nu am un răspuns exact, dar cuvintele apar aici:';
    function compune(o) {
      const n = o.n != null ? o.n : norm(o.q || ''), C = o.carduri || {}; // o.n: întrebarea deja normalizată de aplicație (dacă are normalizarea ei)
      const et = C.eticheta || (x => h('p', { class: 'helper-kind' }, x));
      const faq = (o.faq || []).find(f => f.k.test(n)) || null;
      let hits = o.hits || [];
      const pre = (o.pre || []).filter(Boolean), out = [...pre];
      if (faq) out.push(C.faq(faq));
      if (faq && hits.length && hits[0].sc < (o.prag == null ? 7 : o.prag)) hits = [];
      // cuvintele apar doar în textul unei lecții (cauta() pune inTitlu: false): o arătăm pe scurt, dar nu ca răspuns
      const slab = !!o.nesigur && !faq && !pre.length && hits.length > 0 && hits[0].inTitlu === false;
      if (hits.length) {
        if (!faq) out.push(et(slab ? NESIGUR : 'Am găsit asta:', 'gasit'));
        out.push(C.hit(hits[0], !faq && !slab));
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
      const tema = hits.length && !faq && !slab && o.tema ? o.tema(hits[0]) : null; // noțiunea despre care se vorbește, pentru „dă-mi un exemplu”
      return { noduri: out, gasit: slab ? null : gasit, tema }; // null: robotul nu se bucură și nici nu se întristează
    }
    R.compune = compune;
    function card(def, entry) {
      return h('div', { class: 'helper-card' }, h('p', {}, def), entry[1] && cfg.deschide ? h('button', { type: 'button', class: 'btn sec', onclick: () => { goTo(entry); if (innerWidth < 700) close(); } }, '📍 Du-mă la răspuns') : null);
    }
    // termenul din glosar se potrivește dacă toate cuvintele lui apar în întrebare (după rădăcină:
    // „subiectul inclus” → subiect inclus); la egalitate câștigă termenul cu mai multe cuvinte
    const words = s => norm(s).split(' ').filter(Boolean);
    // cuvânt întreg, nu bucată de cuvânt: „adverb” nu e „verb”, „gazon” nu e „gaz”; la termenii scurți, pe care stem()
    // nu îi scurtează, se acceptă și o terminație românească („gazele”, „modului”)
    const TERMINATIE = /^(l|lui|ul|ului|uri|urile|urilor|ele|elor|le|lor|a|e|i|ii|ei|ea)$/;
    const baza = w => stem(w).replace(/^(.{3,})[ae]$/, '$1').replace(/^(..+i)i$/, '$1'); // și la cuvintele scurte: „aria”, „arii” = „arie”
    // cuvintele de legătură („are”, „ale”) se potrivesc doar cu ele însele: „câte ore are o zi” nu întreabă de „ar”
    const acelasi = (w, t) => w === t || (!STOP.has(w) && (baza(w) === baza(t) || (w.startsWith(t) && TERMINATIE.test(w.slice(t.length)) && !(t.length < 3 && /^(ii|ea|ei|a|e)$/.test(w.slice(t.length))))));
    function glosarHit1(q) {
      const qs = words(q);
      const ok = g => { const t = words(g[0]); return t.length > 0 && t.every(x => qs.some(w => acelasi(w, x))); };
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
    function kbCard(x, big, sigur = big) {
      const r = x.raw;
      return h('div', { class: 'helper-card' }, r.kind ? h('div', { class: 'helper-kind' }, r.kind) : null, h('b', {}, r.term),
        h('p', {}, big ? cut(r.text, 320) : cut(r.text, 120)),
        r.buton === false ? null : h('button', { type: 'button', class: 'btn sec', onclick: () => arata(r) }, sigur ? '📍 Du-mă la răspuns' : 'Vezi în aplicație →')); // buton:false = conținut de citit aici, nu un loc din pagină
    }
    function raspunsImplicit(q) {
      const n = norm(q);
      const faq = cfg.faq.find(f => f[0].test(n));
      const hit = glosarHit(q);
      const noduri = [];
      let tema = null;
      let slab = false; // cuvintele apar doar în textul unei lecții: o arătăm, dar nu ca răspuns (la textele fără loc în pagină, de ex. versete, textul e chiar răspunsul)
      if (hit) { noduri.push(card(hit[3], hit)); tema = { nume: hit[0].charAt(0).toUpperCase() + hit[0].slice(1), text: hit[3] }; }
      else if (faq) noduri.push(card(faq[2], ['', faq[1]]));
      else {
        const r = cauta(kb(), q, { bonus: x => x.sub ? 1 : 0 }); // subsecțiunile (h3) sunt mai precise
        if (r.hits.length) {
          slab = !r.hits[0].inTitlu && r.hits[0].raw.buton !== false;
          if (slab) noduri.push(h('p', { class: 'helper-kind' }, NESIGUR));
          noduri.push(kbCard(r.hits[0], true, !slab));
          if (!slab) tema = { nume: r.hits[0].raw.term.replace(/^[\d.\s]+/, ''), text: '' }; // textul secțiunii e luat din pagină, cu tabele cu tot: nu se scurtează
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
      return { noduri, gasit: slab ? null : gasit, tema }; // null: robotul nu se bucură și nici nu se întristează
    }

    R.implicit = raspunsImplicit; // aplicația poate trata întâi cazurile ei și lăsa restul răspunsului implicit (glosar, întrebări frecvente, cunoștințe)
    // ---------- ce știe robotul în orice aplicație ----------
    document.head.prepend(h('style', { id: 'rb-ghid-css' }, GHID_CSS));
    const stat = () => (typeof window !== 'undefined' && window.Statistici) || null;
    const appStat = () => { const s = stat(); return s && s.curenta ? s.curenta() : null; };
    const locul = () => cfg.app || appStat() || (typeof location !== 'undefined' && location.pathname.split('/')[1]) || '';
    const cardul = (...k) => h('div', { class: 'helper-card' }, ...k);
    const intreaba = t => h('button', { type: 'button', class: (cfg.clasaSugestie + ' rb-sug').trim(), onclick: () => ask(t) }, t);
    const actiune = (t, f) => h('button', { type: 'button', class: 'btn sec rb-act', onclick: () => { close(); f(); } }, t);
    const sugestiile = () => (typeof cfg.sugestii === 'function' ? cfg.sugestii() : cfg.sugestii).slice();
    const deseneaza = t => cfg.desen ? cfg.desen(String(t)) : String(t);
    const cardMaterie = m => cardul(h('p', {}, 'Asta ține de aplicația „' + m.nume + '”.'), h('a', { class: 'btn sec rb-act', href: SITE + m.app + '/', target: '_blank', rel: 'noopener' }, m.nume + ' →'));
    const poateIndicii = () => !!cfg.indicii || !!window.Exercitii || ARATATE.length > 0;

    // indiciile: întâi regula, apoi se taie o variantă greșită; explicația, abia după ce elevul a răspuns
    const PONTURI = {
      mcq: 'Citește enunțul încă o dată și taie întâi variantele despre care știi sigur că nu sunt bune.',
      tf: 'Caută cuvântul care ar putea face propoziția falsă: „toate”, „numai”, „niciodată”, un număr sau un termen schimbat.',
      fill: 'Spune întâi răspunsul cu voce tare, apoi verifică dacă se potrivește în propoziție.',
      match: 'Începe cu perechea de care ești cel mai sigur; pentru celelalte rămân mai puține variante.',
      card: 'Spune întâi cu voce tare ce îți amintești, măcar o definiție și un exemplu, apoi compară cu răspunsul.',
      classify: 'Începe cu elementele de care ești sigur, apoi compară-le pe celelalte cu ele.',
    };
    function regula(q) { let r = null; try { r = cfg.indiciu ? cfg.indiciu(q) : null; } catch (e) { /* fără regulă */ } return r || (q.indiciu ? { text: q.indiciu } : null); }
    function cardRegula(loc, titlu, text) { return cardul(h('p', { class: 'helper-kind' }, loc || 'Regula'), titlu ? h('b', {}, deseneaza(titlu)) : null, h('p', {}, deseneaza(text))); }
    function explicatie(x) {
      const q = x.q, r = regula(q), out = antrenor ? antrenor.greseala(x) : []; // întâi locul greșelii, apoi de ce
      if (q.why) out.push(cardul(h('p', { class: 'helper-kind' }, 'Explicația'), h('p', {}, deseneaza(q.whyM || q.why))));
      if (r && r.text !== q.why) out.push(cardRegula(r.loc, r.titlu, r.text));
      return out;
    }
    function indiciu(x) {
      const q = x.q, out = [], r = regula(q), bune = raspunsuriBune(q);
      const curat = t => { const x = t && ascunde(t, bune); return x === t ? t : null; }; // titlul și numele lecției: ori întregi, ori deloc
      const text = r && (ascunde(r.text, bune) || (r.simplu ? ascunde(r.simplu, bune) : null)), titlu = r && curat(r.titlu), loc = r && curat(r.loc);
      const gresite = q.type === 'mcq' && q.options.length > 2 ? q.options.filter((o, i) => i !== q.answer) : [];
      const pasii = [text ? () => cardRegula(loc, titlu, text) : null, () => cardul(h('p', {}, PONTURI[q.type] || PONTURI.mcq)),
        gresite.length ? () => cardul(h('p', {}, 'Poți tăia o variantă. Sigur nu este: ', h('b', { style: 'display:inline' }, deseneaza(gresite[String(q.q).length % gresite.length])))) : null].filter(Boolean);
      const i = Math.min(x.nivel, pasii.length - 1); x.nivel++;
      out.push(pasii[i]());
      out.push(i < pasii.length - 1 ? cardul(h('p', {}, 'Încearcă acum. Dacă nu merge:'), intreaba('Mai vreau un indiciu')) : cardul(h('p', {}, 'Alege tu răspunsul, chiar dacă nu ești sigur. După aceea îți explic.')));
      return { noduri: out, gasit: true };
    }
    function laIntrebare() { // răspunsul la „dă-mi un indiciu”; null = nu e nicio întrebare deschisă
      const x = curenta(); if (!x) return null;
      if (x.test) return { noduri: [cardul(h('p', {}, 'Acum dai un test, așa că nu îți pot da indicii. După ce îl termini, vezi corectarea, iar eu te ajut cu fiecare greșeală.'))], gasit: null };
      x.la = ++CEAS;
      if (!x.gata) return indiciu(x);
      const e = explicatie(x);
      return e.length ? { noduri: e, gasit: true } : null;
    }

    /* Continuarea discuției. Noțiunea (tema) vine cu răspunsul aplicației: { nume, text, exemple: […], vazute: câte s-au arătat deja,
       exercitiu: { buton, mergi } }. Aplicațiile cu seturi de exerciții dau cfg.exersari; de acolo vin exercițiul și exemplele rezolvate. */
    const cuTeme = !!(cfg.exersari || cfg.teme);
    let TEMA = null, antrenor = null;
    function pregateste(t) {
      if (!t || !cuTeme) return null;
      t = Object.assign({ exemple: [], vazute: 0, rezolvate: [] }, t); t.la = ++CEAS;
      const s = cfg.exersari ? alegeSet(t.set || t.nume, cfg.exersari()) : null;
      if (s) {
        if (!t.exercitiu) t.exercitiu = { buton: '✏️ ' + s.set.nume.replace(/^🎲 /, ''), mergi: s.set.mergi };
        t.numele = s.numele;
        // întâi cele cu numere sau cu o propoziție de analizat, abia apoi definițiile
        const concret = q => /\d/.test(q.q) ? 0 : /„|<br>|___/.test(q.q) ? 1 : 2;
        t.rezolvate = s.intrebari.sort((a, b) => concret(a) - concret(b)).filter(q => (q.type === 'mcq' || q.type === 'fill') && raspunsuriBune(q)[0] != null);
      }
      return t;
    }
    const ghilimele = t => '„' + t.nume + '”';
    const areExemplu = t => t.exemple.length > t.vazute || (t.rezolvate.length > 0 && !(curenta() || {}).test);
    // ce mai poate cere elevul despre noțiune; doar ce există
    function maiDeparte(t, fara) {
      const b = [!t.simplu && t.text && peScurt(t.text) ? 'Explică mai simplu' : null,
        areExemplu(t) ? (t.date ? 'Încă un exemplu' : 'Dă-mi un exemplu') : null,
        t.exercitiu && fara !== 'exercitiu' ? 'Dă-mi un exercițiu' : null].filter(Boolean);
      return b.length ? h('div', { class: 'rb-mai' }, b.map(intreaba)) : null;
    }
    function cardExemplu(t) {
      if (t.exemple.length > t.vazute) { // un exemplu poate veni de la o noțiune vecină: { nume, text }
        const e = t.exemple[t.vazute++]; t.date = true;
        return cardul(h('p', { class: 'helper-kind' }, 'Exemplu · ' + (e.nume || t.nume)), h('p', {}, deseneaza(e.text || e)));
      }
      const x = curenta(); if (x && x.test) return null; // la test, exemplele rezolvate ar putea fi chiar întrebările lui
      const i = t.rezolvate.findIndex(q => !x || String(x.q.q) !== String(q.q)); if (i < 0) return null;
      const q = t.rezolvate.splice(i, 1)[0]; t.date = true;
      return cardul(h('p', { class: 'helper-kind' }, 'Exemplu rezolvat · ' + t.nume), h('p', {}, deseneaza(q.q)), h('p', {}, h('b', {}, 'Răspuns: '), deseneaza(raspunsuriBune(q)[0])), q.why ? h('p', {}, deseneaza(q.whyM || q.why)) : null);
    }
    // „… despre verb”: noțiunea o găsește aplicația, ca la o întrebare obișnuită; fără „despre”, e ultima noțiune
    function despreCe(ce, q) { // cuvintele elevului de după „despre”; null = „despre asta” sau nimic
      const n = norm(q), x = INTENTII.find(i => (i[0] === ce || (ce === 'exercitiu' && i[0] === 'intreaba')) && i[1].test(n)), m = x && x[1].exec(n), despre = m && m[1];
      if (despre && / pe scurt( te rog| robotel\w*)*$/.test(n)) { const t = q.trim().replace(/\s+pe scurt.*$/i, '').split(/\s+/); return t.slice(-despre.split(' ').length).join(' '); }
      if (!despre || /^(asta|aceasta|acesta|acestea|el|ea|ei|ele|acelasi lucru)$/.test(despre)) return null;
      return q.trim().replace(/[?!.]+$/, '').replace(/( te rog| acum)+$/i, '').split(/\s+/).slice(-despre.split(' ').length).join(' ');
    }
    // o noțiune găsită în lecții exact cu numele acesta: { nume, text } sau null (antrenorul pune două noțiuni încurcate una lângă alta)
    function definitie(ce) {
      let r = null; try { r = (cfg.raspunde || raspunsImplicit)(ce, R); } catch (e) { /* aplicația nu știe */ }
      const t = r && r.gasit === true && r.tema, rad = s => norm(s).split(' ').filter(w => w.length > 1).map(w => stem(w).replace(/[aeiu]+$/, ''));
      if (!t || !t.text) return null;
      const a = rad(ce), b = rad(t.nume), text = peScurt(t.text) || (t.text.length <= 320 ? t.text : null);
      return text && a.length && a.every(x => b.includes(x)) && b.length <= a.length + 1 ? { nume: t.nume, text } : null;
    }
    const stie = ce => { try { return (cfg.raspunde || raspunsImplicit)(ce, R).gasit === true; } catch (e) { return false; } };
    // ---------- diferența dintre două noțiuni ----------
    /* Explicația noțiunii care se numește chiar așa (în orice formă: „epitet” = „Epitetul”, „raport” = „Raportul a două numere”); null = nu e
       în lecții. „Raport procentual” sau „Momentele subiectului” nu sunt „raport” și „subiect”: mai bine nimic decât altă noțiune. */
    let NOTIUNI = null;
    const lipite = s => String(s).replace(/(?:\p{L}\.){3,}/gu, x => ' ' + x.replace(/\./g, '') + ' '); // c.m.m.d.c. = cmmdc
    const radacini = s => norm(lipite(s)).split(' ').filter(w => w.length > 2 && !STOP.has(w)).map(w => stem(w).replace(/[aeiu]+$/, '')).sort().join(' ');
    function notiune(ce) {
      if (!NOTIUNI) { NOTIUNI = (cfg.notiuni ? cfg.notiuni() : cfg.glosar.map(g => ({ nume: g[0].charAt(0).toUpperCase() + g[0].slice(1), text: g[3] }))).filter(x => x.text).map(x => { const scurt = /^(.+?) (?:unui|unei|a doua|a doi|ale?|al) /.exec(norm(x.nume)); return { x, r: radacini(x.nume), s: scurt ? radacini(scurt[1]) : null }; }); }
      const v = variante(lipite(ce)).map(radacini).filter(Boolean), g = NOTIUNI.find(y => v.includes(y.r)) || NOTIUNI.find(y => y.s && v.includes(y.s));
      if (!g) return null;
      let text = peScurt(g.x.text) || cut(g.x.text, 320); if (text.split('{{').length !== text.split('}}').length) text = text.slice(0, text.lastIndexOf('{{')).trim() + '…';
      return { nume: g.x.nume, text };
    }
    // „unghiuri complementare și suplementare”: al doilea nume e pe jumătate; se încearcă și cu începutul primului
    function pereche([a, b]) {
      const x = notiune(a), cap = a.split(' ').slice(0, -1).join(' '), coada = b.split(' ').slice(1).join(' ');
      const y = (cap && !coada ? notiune(cap + ' ' + b) : null) || notiune(b);
      return [x || (coada && !cap ? notiune(a + ' ' + coada) : null), y, a, b];
    }
    function diferentaDintre(q, aplicatia) { // null = nu e o astfel de întrebare sau aplicația răspunde mai bine
      const l = douaNotiuni(q); if (!l) return null;
      const p = l.map(pereche), doua = p.find(x => x[0] && x[1] && x[0].text !== x[1].text);
      const rad = s => norm(s).split(' ').filter(w => w.length > 2 && !STOP.has(w)).map(w => stem(w).slice(0, 7)), apar = (t, x) => rad(x).length > 0 && rad(x).every(w => (' ' + norm(t)).includes(' ' + w));
      // aplicația are chiar răspunsul despre amândouă (ro: predicat verbal și nominal, engleza: was / were)
      if (!cfg.notiuni) { const r = aplicatia(), t = r && r.gasit === true && r.noduri && r.noduri[0] ? r.noduri[0].textContent : ''; if (t && (!doua || t.length < 400) && l.some(([a, b]) => apar(t, a) && apar(t, b))) return null; }
      const cardN = d => cardul(h('b', {}, d.nume), h('p', {}, deseneaza(d.text)));
      if (doua) return { noduri: [h('p', { class: 'helper-kind' }, 'Una lângă alta:'), h('div', { class: 'rb-doua' }, cardN(doua[0]), cardN(doua[1])),
        h('div', { class: 'rb-mai' }, intreaba(doua[0].nume), intreaba(doua[1].nume))], gasit: true };
      const una = p.find(x => x[0] || x[1]); if (!una) return null;
      const d = una[0] || una[1], lipsa = una[0] ? una[3] : una[2];
      return { noduri: [cardul(h('p', {}, 'Am găsit doar una dintre ele. Pentru „' + lipsa + '” nu am o explicație separată, așa că nu le pot compara.')), cardN(d), h('div', { class: 'rb-mai' }, intreaba(d.nume))], gasit: null };
    }
    // cuvinte și propoziții de analizat (cfg.limba: aplicațiile de limba română): spune că nu poate și arată regulile din lecții
    function peste(q) {
      const l = (typeof cfg.limba === 'function' ? cfg.limba(q) : cfg.limba) && limita(q); if (!l) return null;
      if (notiune(l.ce) || cfg.faq.some(f => f[0].test(norm(q)))) return null; // „ce funcție sintactică are pronumele” e o întrebare despre lecție
      const reguli = l.reguli.filter(stie).slice(0, 4);
      return { noduri: [cardul(h('p', {}, l.poate || 'Asta nu pot face eu: răspund doar cu ce e scris în lecții, nu pot analiza un cuvânt sau o propoziție.'), reguli.length ? h('p', {}, 'Îți arăt însă regulile, ca să îți dai seama singur:') : null, ...reguli.map(intreaba))], gasit: null };
    }

    // ---------- calcule, cu pași (shared/calcul.v1.js, dacă aplicația îl încarcă) ----------
    function calculul(q) {
      const c = window.Calcul && window.Calcul.raspunde(q);
      // fără calculator, un calcul merge la Matematică, nu la un cuvânt care seamănă (germana: „3+4” nu e „drei”)
      if (!c) return !window.Calcul && CALCUL.test(String(q).trim()) && !/^(mate|matematica)$/.test(locul()) ? { noduri: [cardMaterie(MATERII.find(m => m.app === 'matematica'))], gasit: true } : null;
      const x = curenta(); if (x && x.test) return { noduri: [cardul(h('p', {}, 'Acum dai un test, așa că socotești singur. După ce îl termini, facem calculul împreună, pas cu pas.'))], gasit: null };
      if (x && !x.gata) { // calculul e chiar exercițiul deschis: indiciu, nu rezultat
        const plain = s => { const o = (typeof cfg.exercitii === 'function' ? cfg.exercitii() : cfg.exercitii) || {}; try { return o.plain ? o.plain(String(s)) : String(s); } catch (e) { return String(s); } };
        const nr = s => (String(s).replace(/<[^>]+>/g, ' ').replace(/(\d)[ .](?=\d{3}(\D|$))/g, '$1').match(/\d+/g) || []), enunt = nr(plain(x.q.q)), ale = c.numere.flatMap(nr);
        const curat = s => plain(s).replace(/\s+/g, '').replace(/[−–]/g, '-').replace('.', ','), bune = raspunsuriBune(x.q).map(curat);
        if ((ale.length > 1 && ale.every(n => enunt.includes(n))) || c.final.some(f => bune.includes(curat(f)))) {
          const r = laIntrebare(); if (r) { r.noduri.unshift(cardul(h('p', {}, 'Calculul ține de exercițiul deschis, deci rezultatul îl găsești tu. Te ajut să ajungi la el.'))); return r; }
        }
      }
      if (c.zero) return { noduri: [cardul(h('p', {}, 'Aici apare o împărțire la 0, iar ea nu are sens: niciun număr înmulțit cu 0 nu dă deîmpărțitul.'))], gasit: true };
      const tema = c.tema && cfg.exersari || c.tema && cfg.seturi ? { nume: c.tema, text: '' } : null;
      return { noduri: [cardul(h('p', { class: 'helper-kind' }, c.unitati ? 'Transformare' : 'Calcul, pas cu pas'), h('b', {}, c.cerere), c.pasi.length ? h('ol', { class: 'rb-pasi' }, c.pasi.map(p => h('li', {}, p))) : null, h('p', {}, 'Rezultat: ', h('b', { style: 'display:inline' }, c.rezultat)))], gasit: true, tema };
    }

    function temaCeruta(ce, q) {
      const cuv = despreCe(ce, q);
      if (cuv == null) return { tema: TEMA };
      const despre = norm(cuv);
      // „exerciții cu unghiuri” și un set numit „Unghiuri”: chiar acela, nu o noțiune mai îngustă
      const direct = cfg.exersari && ce !== 'simplu' ? pregateste({ nume: cuv.charAt(0).toUpperCase() + cuv.slice(1) }) : null;
      if (direct && direct.numele && (ce === 'exercitiu' || direct.rezolvate.length)) return { tema: direct, cerut: true };
      let r = null; try { r = (cfg.raspunde || raspunsImplicit)(despre, R); } catch (e) { /* aplicația nu știe */ }
      let t = r && r.gasit && r.tema ? pregateste(r.tema) : null;
      if (t) t.vazute = 0; // cardul cu primele exemple nu s-a arătat
      if (!t) t = direct;
      const bun = t && (ce === 'exercitiu' ? t.exercitiu : ce === 'exemplu' ? t.exemple.length || t.rezolvate.length : t.text || t.exemple.length);
      return { tema: bun ? t : null, cerut: true }; // fără ce s-a cerut, răspunde aplicația, ca înainte
    }
    function continua(ce, q) { // null = nu e o continuare: răspunde aplicația
      if (!cuTeme) return null;
      const { tema: t, cerut: explicit } = temaCeruta(ce, q || ''), da = (...n) => ({ noduri: n.filter(Boolean), gasit: true });
      if (!t) {
        if (explicit) return null;
        const p = ce === 'exercitiu' && !(curenta() || {}).test ? pasii() : [];
        return da(cardul(h('p', {}, ce === 'exercitiu' ? 'Despre ce? Scrie, de exemplu, „exercițiu despre” și noțiunea.' : 'Despre ce? Întreabă-mă întâi o noțiune, apoi îți dau un exemplu.'), ...incearca(2)), p[0] ? h('p', { class: 'helper-kind' }, 'Sau:') : null, p[0] ? cardPas(p[0]) : null);
      }
      TEMA = t; t.la = ++CEAS;
      if (ce === 'exercitiu') {
        if ((curenta() || {}).test) return da(cardul(h('p', {}, 'Ești în mijlocul unui test. Termină-l întâi, apoi exersăm ' + ghilimele(t) + '.')));
        if (t.exercitiu) return da(cardul(h('p', {}, 'Hai să exersăm: ' + ghilimele(t) + '.' + (poateIndicii() ? ' Dacă te blochezi, cere-mi un indiciu.' : '')), actiune(t.exercitiu.buton || '✏️ Începe exercițiile', t.exercitiu.mergi)), maiDeparte(t, ce));
        return da(cardul(h('p', {}, 'Nu am exerciții chiar despre ' + ghilimele(t) + '.')), pasii()[0] ? cardPas(pasii()[0]) : null, maiDeparte(t, ce));
      }
      const scurt = ce === 'simplu' ? peScurt(t.text) : null;
      if (scurt) t.simplu = true;
      const ex = cardExemplu(t);
      if (scurt) return da(cardul(h('p', { class: 'helper-kind' }, 'Pe scurt · ' + t.nume), h('p', {}, deseneaza(scurt))), ex, maiDeparte(t, ce));
      if (ex) return da(ce === 'simplu' ? cardul(h('p', {}, 'Poate te ajută un exemplu:')) : null, ex, maiDeparte(t, ce));
      return da(cardul(h('p', {}, ce === 'simplu' ? 'Nu am o explicație mai simplă pentru ' + ghilimele(t) + '. Citește-o pe bucăți sau roagă un profesor să ți-o arate altfel.' : (t.vazute || t.date ? 'Nu mai am alte exemple pentru ' : 'Nu am un exemplu pregătit pentru ') + ghilimele(t) + '.')), maiDeparte(t, ce));
    }

    // „Ce fac acum?”: un singur pas, din ce a făcut elevul până acum (1 test început, 2 greșeli de repetat, 3 secțiunea slabă, 4 ce propune aplicația)
    function pasii() {
      const s = stat(), app = appStat(); let p = [];
      try { p = (cfg.pasi ? cfg.pasi() : []).filter(Boolean); } catch (e) { /* aplicația nu are ce propune */ }
      if (antrenor) p = p.concat(antrenor.pasi());
      if (app && s.rezumat) {
        const r = s.rezumat(app), k = r.scadente.length;
        if (k) p.push({ rang: 2, text: 'Ai ' + s.plural(k, 'greșeală de repetat', 'greșeli de repetat') + ' azi. Durează puțin și te ajută să nu uiți.', buton: '🔁 Repetă greșelile', mergi: () => s.deschide({ app, reia: true }) });
        const slabe = r.sectiuni.filter(x => x.n >= 5 && x.pct < 80).sort((a, b) => a.pct - b.pct).map(x => ({ x, f: cfg.exerseaza ? cfg.exerseaza(x.s) : null }));
        const slab = slabe.find(y => y.f);
        if (slab) p.push({ rang: 3, text: 'Cel mai mult mai ai de exersat la „' + slab.x.s + '”: ' + slab.x.pct + '% corecte până acum.', buton: '✏️ Exersează', mergi: slab.f });
      }
      return p.sort((a, b) => (a.rang || 4) - (b.rang || 4));
    }
    const cardPas = p => cardul(h('p', {}, p.text), p.buton && p.mergi ? actiune(p.buton, p.mergi) : null);

    function listaFara() {
      const l = faraRaspuns();
      if (!l.length) return [cardul(h('p', {}, 'Nu e nicio întrebare fără răspuns pe acest dispozitiv.'))];
      const text = () => l.map(x => x.a + ': ' + x.q + (x.n > 1 ? ' (de ' + x.n + ' ori)' : '')).join('\n');
      const cp = h('button', { type: 'button', class: 'btn sec rb-act', onclick: () => { const gata = t => { cp.textContent = t; }; navigator.clipboard ? navigator.clipboard.writeText(text()).then(() => gata('Copiat ✓'), () => gata('Nu am putut copia')) : gata('Nu am putut copia'); } }, 'Copiază lista');
      return [cardul(h('p', {}, 'Întrebările la care nu am știut să răspund, din toate aplicațiile. Sunt doar pe acest dispozitiv.'),
        h('ul', { style: 'margin:.2em 0 .5em 1.1em;padding:0;font-size:.9rem' }, l.slice(0, 40).map(x => h('li', {}, x.q + ' · ' + x.a + (x.n > 1 ? ' · de ' + x.n + ' ori' : '')))),
        cp, h('button', { type: 'button', class: 'btn sec rb-act', onclick: () => { try { localStorage.removeItem(CHEIE_FARA); } catch (e) { /* nimic */ } ask('Întrebări fără răspuns'); } }, 'Șterge lista'))];
    }

    const LISTA_POT = () => [
      cfg.pot || 'îți explic o noțiune și te duc la locul ei din aplicație',
      poateIndicii() ? 'îți dau un indiciu când te blochezi la un exercițiu' : null,
      antrenor && antrenor.sugestii().length ? 'îți pun întrebări și îți arăt unde ai greșit' : null,
      antrenor && antrenor.sugestii().length ? 'îți fac un plan pe zile când ai ' + (cfg.testul || 'test') + ': scrie „am ' + (cfg.testul || 'test') + ' vineri la” și ce ai de învățat' : null,
      antrenor && antrenor.sugestii().length ? 'îți fac o fișă de tipărit: scrie „fișă la” și numele lecției' : null,
      appStat() || cfg.pasi ? 'îți spun ce ar fi bine să repeți' : null,
    ].filter(Boolean);
    const sunt = 'Sunt un program, nu o persoană, și nu îți fac tema în locul tău.';
    const deschideStat = () => stat() && stat().deschide ? actiune('📊 Deschide statisticile', () => stat().deschide(appStat() ? { app: appStat() } : {})) : null;
    const incearca = n => { const s = sugestiile().filter(x => !/^💡/.test(x)).slice(0, n); return s.length ? s.map(intreaba) : []; };
    // răspunsul la o întrebare de fiecare zi; null = las-o aplicației
    function zilnic(ce, q) {
      const da = (...noduri) => ({ noduri: noduri.filter(Boolean), gasit: true }), acumBtn = pasii().length ? intreaba('Ce fac acum?') : null;
      switch (ce) {
        case 'pericol': return { noduri: [cardul(h('p', {}, 'Îmi pare rău că treci prin asta. Nu e vina ta și nu trebuie să te descurci fără ajutor.'),
          h('p', {}, 'Spune-i chiar acum unui adult în care ai încredere: un părinte, un profesor, un bunic.'),
          h('p', {}, 'Eu sunt doar un program, dar un om de lângă tine te poate ajuta.'))], gasit: null, tacut: true };
        case 'trist': return { noduri: [cardul(h('p', {}, 'Îmi pare rău că ți-e greu. O notă sau o greșeală nu spune cât valorezi; arată doar ce mai ai de exersat.'),
          h('p', {}, 'Vorbește cu cineva în care ai încredere: un părinte, un profesor, un prieten.')),
          acumBtn ? cardul(h('p', {}, 'Când ești gata, facem împreună un pas mic:'), acumBtn) : null].filter(Boolean), gasit: null, tacut: true };
        case 'salut': return da(cardul(h('p', {}, 'Salut! Cu ce începem?'), acumBtn, ...incearca(2)));
        case 'multumesc': return da(cardul(h('p', {}, 'Cu drag! Spor la învățat.'), acumBtn));
        case 'cine': return da(cardul(h('p', {}, 'Sunt robotelul aplicației. ' + sunt), h('p', {}, 'Răspund din ce e scris în aplicație. Când nu știu, îți notez întrebarea doar pe acest dispozitiv, ca să se vadă ce lipsește.' + (adresaAI() ? ' La unele poți apăsa „Întreabă AI-ul”: atunci răspunde o inteligență artificială, care poate greși.' : '')), intreaba('Ce poți să faci?')));
        case 'poti': case 'ajutor': {
          const x = curenta();
          return da(cardul(h('p', {}, 'Te ajut să faci pasul următor:'), h('ul', { style: 'margin:.2em 0 .5em 1.1em;padding:0;font-size:.9rem' }, LISTA_POT().map(t => h('li', {}, t))), h('p', {}, sunt)),
            cardul(h('p', {}, 'Scrie un singur termen sau alege:'), x && !x.test && !x.gata ? intreaba('Dă-mi un indiciu') : null, acumBtn, ...incearca(6)));
        }
        case 'exercitiu': case 'exemplu': case 'simplu': return continua(ce, q);
        case 'litere': return da(...cardLitere());
        case 'rezumat': case 'gaseste': case 'fisa': return antrenor ? antrenor.raspunde(ce, q, despreCe(ce, q)) : null;
        case 'plictisit': {
          const obosit = /obosit|pauza/.test(norm(q)), joc = antrenor && antrenor.sugestii().includes('Întreabă-mă tu') && !(curenta() || {}).test;
          return { noduri: [cardul(h('p', {}, obosit ? 'Atunci fă o pauză adevărată: ridică-te, bea apă, mișcă-te vreo zece minute. După pauză se învață mai ușor.' : 'Se întâmplă. Hai să schimbăm ceva: puțin și repede, apoi gata.')),
            joc || acumBtn ? cardul(h('p', {}, obosit ? 'Când te întorci, începem cu ceva scurt:' : joc ? 'Cinci întrebări, cam două minute. Câte nimerești?' : 'Un singur pas mic:'), joc ? intreaba('Întreabă-mă tu') : null, acumBtn) : null].filter(Boolean), gasit: null };
        }
        case 'intreaba': return (antrenor && antrenor.raspunde(ce, q, despreCe(ce, q) || (/ (asta|aceasta)$/.test(norm(q)) && TEMA ? TEMA.nume : null))) || continua('exercitiu', q);
        case 'plan': case 'evaluare': return antrenor ? antrenor.raspunde(ce, q) : null;
        case 'greseala': {
          if ((curenta() || {}).test) return laIntrebare();
          const x = ultimaGresita(), e = x ? explicatie(x) : [], s = stat();
          if (e.length) return da(cardul(h('p', { class: 'helper-kind' }, 'Întrebarea'), h('p', {}, x.q.simplu ? x.q.q : deseneaza(x.q.qM || x.q.q))), ...e);
          if (s && s.raspunde && s.raspunde(q, R)) return null; // „ce am greșit?”: lista greșelilor, din statistici
          return antrenor ? antrenor.raspunde(ce, q) : null;
        }
        case 'indiciu': return laIntrebare() || da(cardul(h('p', {}, poateIndicii() ? 'Nu văd nicio întrebare deschisă. Începe un exercițiu, apoi cere-mi un indiciu: îți arăt regula de care ai nevoie.' : 'Aici nu văd exercițiul la care lucrezi. Scrie-mi cuvântul la care te-ai blocat și îl caut.')));
        case 'raspuns': { const r = laIntrebare(); if (r && r.gasit && !curenta().gata) r.noduri.unshift(cardul(h('p', {}, 'Răspunsul îl găsești tu, dar te ajut să ajungi la el.'))); return r; }
        case 'neinteles': {
          const x = curenta();
          // despre ce: noțiunea întrebată ultima dată sau întrebarea deschisă, care a fost mai aproape
          if (TEMA && !/^m am blocat|exercitiul|intrebarea/.test(norm(q)) && (!x || TEMA.la > x.la)) return continua('simplu', '');
          return laIntrebare() || da(cardul(h('p', {}, 'E în regulă, nu trebuie să iasă din prima. Scrie-mi doar cuvântul la care te-ai blocat și îți arăt explicația.'), ...incearca(3)));
        }
        case 'acum': {
          if ((curenta() || {}).test) return da(cardul(h('p', {}, 'Ești în mijlocul unui test. Termină-l întâi, apoi vedem împreună ce ai de repetat.')));
          const p = pasii(); if (!p.length) return null;
          return da(cardPas(p[0]), p[1] ? h('p', { class: 'helper-kind' }, 'Sau:') : null, p[1] ? cardPas(p[1]) : null);
        }
        case 'mut': return cfg.progres === false ? null : da(cardul(h('p', {}, cfg.progres || 'Progresul stă în browserul de pe acest dispozitiv. Ca să îl muți, deschide statisticile și apasă „Mută pe alt aparat”. Trimite-ți linkul și deschide-l acolo.'), deschideStat()));
        case 'sterg': return !cfg.sterge && !appStat() ? null : da(cardul(h('p', {}, cfg.sterge || 'În ecranul de statistici, butonul „Șterge statisticile” șterge răspunsurile și greșelile din această aplicație. Punctele și insignele rămân. Nu se poate anula.'), deschideStat()));
        case 'fara': return da(...listaFara());
      }
      return null;
    }
    R.pasii = pasii;

    // o propunere mică lângă robot, ușor de închis
    let laRand = 0, tace = 0, oferta = null;
    const inchideOferta = () => { if (oferta) { oferta.remove(); oferta = null; } };
    function propune(text, accepta, da, nu) {
      inchideOferta();
      oferta = h('div', { class: 'rb-oferta', role: 'status' }, h('p', {}, text),
        h('button', { type: 'button', class: 'da', onclick: () => { inchideOferta(); open(); da(); } }, accepta),
        h('button', { type: 'button', onclick: () => { inchideOferta(); if (nu) nu(); } }, 'Nu acum'));
      document.body.append(oferta);
      // deasupra robotului, pe partea lui
      const r = mascot.getBoundingClientRect(), st = r.left + r.width / 2 < innerWidth / 2;
      if (r.height) { oferta.style.bottom = Math.max(8, innerHeight - r.top + 8) + 'px'; oferta.style[st ? 'left' : 'right'] = Math.max(8, st ? r.left : innerWidth - r.right) + 'px'; } else { oferta.style.bottom = '90px'; oferta.style.right = '12px'; }
    }
    /* Regula, sub răspunsul greșit, fără să o ceară elevul: din cfg.dupaGresit(q) sau din cfg.indiciu(q). Nu apare dacă
       explicația întrebării o spune deja, la întrebările deschise și la test. */
    function regulaSubRaspuns(x) {
      if (x.ok || !x.nod || x.q.type === 'card' || cfg.dupaGresit === false) return;
      let r = null; try { r = cfg.dupaGresit ? cfg.dupaGresit(x.q) : regula(x.q); } catch (e) { /* fără regulă */ }
      if (!r || !r.text) return;
      const simpla = s => norm(String(s || '').replace(/<[^>]+>|[*{}^[\]]/g, ' ')).replace(/\s+/g, ' ').trim(), de = simpla(x.q.why), t = simpla(r.text);
      if (de && de.includes(t)) return;
      queueMicrotask(() => { // playerul scrie întâi verificarea lui
        const fb = x.nod.parentElement && [...x.nod.parentElement.children].find(e => e.classList.contains('fb') && e.classList.contains('bad'));
        if (!fb || fb.querySelector('.rb-regula')) return;
        const cap = h('b', {}, '📖 Regula' + (r.titlu ? ': ' : '')), titlu = r.titlu ? h('b', {}, deseneaza(r.titlu)) : null, scurt = t.length > 260 ? peScurt(r.text) : r.text;
        const tot = () => h('details', {}, h('summary', { style: 'cursor:pointer' }, scurt ? 'Toată regula' : 'Citește regula'), h('p', { style: 'margin:.3em 0' }, deseneaza(r.text)));
        fb.append(h('div', { class: 'rb-regula', style: 'margin-top:8px;padding-top:7px;border-top:1px dashed currentColor;font-weight:400;color:var(--ink,inherit)' }, cap, titlu, scurt ? h('p', { style: 'margin:.3em 0' }, deseneaza(scurt)) : null, scurt === r.text ? null : tot()));
      });
    }
    // după două greșeli la rând, în exersare; după „Nu acum” tace 10 răspunsuri
    laRaspunsNou = x => {
      inchideOferta(); regulaSubRaspuns(x);
      if (tace > 0) tace--;
      laRand = x.ok ? 0 : laRand + 1;
      if (laRand < 2 || tace > 0 || !pop.hidden || cfg.oferta === false) return;
      const ajuta = explicatie(x); if (!ajuta.length) return;
      laRand = 0;
      propune('Se întâmplă să nu iasă din prima. Ne uităm împreună unde e greșeala?', 'Da, arată-mi', () => say(null, ajuta), () => { tace = 10; });
    };

    // întrebările puse de robotel, locul greșelii și planul pentru test: shared/antrenor.v1.js, dacă aplicația îl încarcă
    antrenor = window.Antrenor ? window.Antrenor.leaga(R, { h, cfg, cardul, actiune, intreaba, deseneaza, curenta, indiciu, definitie, stie, cardMaterie, stat, appStat, locul, open, react, say, ask }) : null;
    if (antrenor) setTimeout(() => {
      if (!pop.hidden || oferta || (curenta() || {}).test) return;
      const a = antrenor.amintire(); if (a) { propune(a.text, a.buton, () => ask(a.intreaba || 'Planul meu')); return; }
      const st = window.Statistici, s = st && st.amintireSalvare && st.curenta() ? st.amintireSalvare() : null;
      if (s) propune(s.text, s.buton, () => { close(); st.deschide(); });
    }, 1500);

    // ---------- citit cu voce tare ----------
    /* Vocea din telefon sau calculator, nimic de descărcat. Butonul apare doar unde există o voce românească: alta ar citi româna
       cu accent străin. cfg.voce: false = fără buton (engleza și germana au pronunția lor, lângă fiecare cuvânt). */
    const vorbire = typeof window !== 'undefined' && window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
    const voceaRo = () => { try { return vorbire.getVoices().find(v => /^ro\b/i.test(v.lang.replace('_', '-'))) || null; } catch (e) { return null; } };
    let citeste = null; // butonul care citește acum
    function taci() { if (!citeste) return; const b = citeste; citeste = null; b.textContent = '🔊 Citește'; vorbire.cancel(); }
    function deCitit(noduri) { // propozițiile din răspuns, fără butoane, desene și cod
      let t = '';
      const umbla = n => {
        if (n.nodeType === 3) { t += n.textContent; return; }
        if (n.nodeType !== 1 || n.hidden || n.classList.contains('rb-parinti') || /^(select|input|svg|style|script|a|pre)$/i.test(n.tagName) || (n.tagName === 'BUTTON' && !n.classList.contains('opt'))) return;
        n.childNodes.forEach(umbla);
        if (/^(p|li|div|h[1-6]|tr|td|br|button)$/i.test(n.tagName)) t += '\n';
      };
      noduri.forEach(umbla);
      return rostit(t);
    }
    if (vorbire) { try { vorbire.getVoices(); } catch (e) { /* se încarcă la prima cerere */ } window.addEventListener('pagehide', taci); }
    function butonCitit(noduri) {
      if (!vorbire || cfg.voce === false || !voceaRo()) return null;
      const b = h('button', { type: 'button', class: 'btn sec rb-act rb-citit', onclick: () => {
        if (citeste === b) return taci();
        taci(); vorbire.cancel();
        const v = voceaRo(), l = deCitit(noduri); if (!v || !l.length) return;
        citeste = b; b.textContent = '⏹ Oprește';
        l.forEach((x, i) => { const u = new window.SpeechSynthesisUtterance(x); u.voice = v; u.lang = v.lang; u.rate = .95; if (i === l.length - 1) u.onend = u.onerror = () => { if (citeste === b) { citeste = null; b.textContent = '🔊 Citește'; } }; vorbire.speak(u); });
      } }, '🔊 Citește');
      return b;
    }

    // ---------- „Întreabă AI-ul” ----------
    /* Numai când aplicația nu știe răspunsul și numai dacă elevul apasă butonul. Întrebarea pleacă la serverul din ai/worker.mjs.
       Cât timp adresa e goală, butonul nu apare. cfg.ai: altă adresă, sau false = fără buton. */
    const aiAzi = () => { let x = null; try { x = JSON.parse(localStorage.getItem('talantul-ai-azi')); } catch (e) { /* stocare oprită */ } const zi = new Date().toDateString(); return x && x.zi === zi ? x : { zi, n: 0 }; };
    // la gramatică modelul greșește (probă din dec. 2026), iar datele personale nu pleacă de pe dispozitiv
    const FARA_AI = /\b(?:verb\w*|substantiv\w*|adjectiv\w*|pronum\w*|adverb\w*|numeral\w*|articol\w*|predicat\w*|subiect\w*|complement\w*|atribut\w*|propoziti\w*|fraz[ae]\w*|conjug\w*|declin\w*|gramatic\w*|ortograf\w*|cratim\w*|se scrie|scriu corect|corect)\b/;
    const poateAI = q => adresaAI() && q.length >= 8 && q.length <= 300 && /\s/.test(q) && !/@|\d[\d .-]{6,}\d/.test(q) && !FARA_AI.test(norm(q)) && !((x => x && !x.gata)(curenta()));
    const curat = t => String(t).replace(/[ţşŢŞ]/g, c => ({ ţ: 'ț', ş: 'ș', Ţ: 'Ț', Ş: 'Ș' }[c])).replace(/\\[()[\]]|\*\*|__|`|^#+\s*/gm, '').replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1/$2').replace(/\\(?:cdot|times)/g, '·').replace(/\\[a-z]+/gi, '').trim();
    function cardAI(q) {
      // se deschide pe loc: întrebarea și răspunsul rămân pe ecran
      const parinti = h('details', { class: 'rb-parinti' }, h('summary', { style: 'cursor:pointer;font-weight:600;padding:.4em 0' }, 'Pentru părinți'), listaAI());
      const jos = h('p', { class: 'helper-kind' }, 'Întrebarea pleacă de pe dispozitiv la un serviciu de inteligență artificială. Nu scrie nume sau alte date despre tine.');
      const b = h('button', { type: 'button', class: 'btn sec rb-act rb-ai', onclick: async () => {
        const azi = aiAzi();
        const spune = (...t) => card.replaceChildren(...t.map(x => typeof x === 'string' ? h('p', {}, x) : x), parinti);
        if (azi.n >= 20) return spune('Ai întrebat de 20 de ori azi. Mâine poți întreba din nou.');
        b.disabled = true; b.textContent = 'Mă gândesc…';
        try {
          const r = await fetch(adresaAI(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q }), signal: AbortSignal.timeout(30000) });
          const j = await r.json();
          if (!r.ok || !j.text) return spune(j.eroare === 'azi' ? 'AI-ul și-a terminat porția de azi. Încearcă mâine.' : j.eroare === 'des' ? 'Prea multe întrebări deodată. Așteaptă un minut și întreabă din nou.' : 'AI-ul nu a răspuns. Încearcă mai târziu.');
          try { localStorage.setItem('talantul-ai-azi', JSON.stringify({ zi: azi.zi, n: azi.n + 1 })); } catch (e) { /* stocare oprită */ }
          spune(h('p', { class: 'helper-kind' }, 'Răspuns de la AI · poate greși'), h('p', { style: 'white-space:pre-wrap' }, curat(j.text)), h('p', { class: 'helper-kind' }, 'Dacă e ceva important, verifică în manual sau întreabă un adult.'));
        } catch (e) { spune('Nu pot ajunge la AI. Verifică internetul și încearcă din nou.'); }
      } }, '✨ Întreabă AI-ul');
      const card = cardul(b, jos, parinti);
      return card;
    }

    // ce trebuie să știe un adult: cerut de politica Cloudflare pentru AI (să se spună că răspunde un AI și cu ce reguli)
    const listaAI = () => h('ul', { style: 'margin:.2em 0 .2em 1.1em;padding:0;font-size:.9rem' }, [
      'Când aplicația nu știe răspunsul, copilul poate apăsa „Întreabă AI-ul”. Răspunde un program de inteligență artificială (gpt-oss).',
      'Se trimite doar textul întrebării, la serviciul Cloudflare. Adresa de internet e folosită numai ca să limiteze numărul de întrebări.',
      'Nu cerem nume, cont sau e-mail și nu salvăm întrebările.',
      'Răspunsurile pot fi greșite: ce e important se verifică în manual sau cu un adult.',
      'Reguli: doar întrebări de învățat și de cultură generală; fără nume, adrese, telefoane sau alte date personale.',
      'Cel mult 20 de întrebări pe zi pe un dispozitiv. Nimic nu pleacă dacă butonul nu e apăsat.',
    ].map(t => h('li', {}, t)));
    const despreAI = () => cardul(h('p', { class: 'helper-kind' }, 'Pentru părinți: „Întreabă AI-ul”'), listaAI());

    // ---------- întrebări ----------
    const bubble = cfg.intrebare || (q => h('div', { class: 'helper-q' }, q));
    function say(q, noduri) {
      pop.classList.add('answered');
      taci();
      const b = butonCitit(noduri);
      out.replaceChildren(...(q != null ? [bubble(q)] : []), ...noduri, ...(b ? [b] : []));
      out.scrollTop = 0;
    }
    function ask(q) {
      q = String(q).trim(); if (!q) return;
      if (adresaAI() && /^(pentru parinti|despre ai)\b/.test(norm(q))) { if (input) input.value = q; return say(q, [despreAI()]); }
      // statisticile (shared/statistici.v1.js), dacă aplicația le încarcă: „Cum mă descurc?”, „Ce greșeli am făcut?”
      const st = typeof window !== 'undefined' && window.Statistici && window.Statistici.raspunde ? window.Statistici.raspunde(q, R) : null;
      const ce0 = intentie(q), asteptat = ce0 ? null : antrenor && antrenor.asteapta(q), ce = ce0 || asteptat, aplicatia = () => st || (cfg.raspunde || raspunsImplicit)(q, R);
      // întâi întrebările de fiecare zi, apoi aplicația; aplicatiaIntai (germana: „bună ziua” e și un cuvânt de tradus) le schimbă ordinea
      // („încă un exemplu” după un cuvânt ține tot de discuție; „exemplu” singur poate fi cuvântul de tradus)
      const continuare = cuTeme && !!TEMA && /^(exemplu|exercitiu|simplu|intreaba)$/.test(ce) && /\s/.test(q);
      // cererile de mai multe cuvinte pentru antrenor nu sunt cuvinte de tradus
      const alAntrenorului = !!antrenor && (!!asteptat || (/^(intreaba|plan|evaluare|gaseste|fisa|rezumat|plictisit)$/.test(ce) && /\s/.test(q)));
      let r = ce && (!cfg.aplicatiaIntai || ce === 'pericol' || ce === 'trist' || continuare || alAntrenorului) ? zilnic(ce, q) : null;
      if (!r && !ce && !st) { r = calculul(q); if (r) { const t = pregateste(r.tema); TEMA = t && (t.exercitiu || t.rezolvate.length) ? t : null; } else r = diferentaDintre(q, aplicatia) || peste(q); if (r && r.tema && TEMA) { const m = maiDeparte(TEMA); if (m) r.noduri.push(m); } if (r && r.gasit === null && !r.tema && !(curenta() || {}).test) noteazaFara(q, locul()); }
      let alta = r ? null : cerut(q, locul());
      if (!r && alta && !cfg.aplicatiaIntai) r = { noduri: [cardMaterie(alta)], gasit: true };
      if (!r) {
        r = aplicatia();
        if (r) TEMA = r.gasit === true ? pregateste(r.tema) : null;
        if (TEMA) { const m = maiDeparte(TEMA); if (m) r = Object.assign({}, r, { noduri: r.noduri.concat(m) }); }
        if (!r) return; // tratat de aplicație (de ex. un sfat), nu afișăm nimic
        if (r.gasit !== true) {
          const b = ce && cfg.aplicatiaIntai ? zilnic(ce, q) : null;
          alta = alta || altaMaterie(q, locul());
          if (b) r = b;
          else if (alta) r = r.gasit === false ? { noduri: [cardMaterie(alta)], gasit: null } : { noduri: (r.noduri || []).concat(cardMaterie(alta)), gasit: r.gasit };
          else {
            noteazaFara(q, locul());
            if (!ce && !st && poateAI(q)) r = Object.assign({}, r, { noduri: (r.noduri || []).concat(cardAI(q)) });
          }
        }
      }
      if (input) input.value = q;
      if (antrenor && antrenor.inJoc() && ce !== 'intreaba') r = Object.assign({}, r, { noduri: (r.noduri || []).concat(intreaba('Continuă întrebările')) });
      say(q, r.noduri || []);
      if (typeof r.gasit === 'boolean') react(r.gasit ? 'happy' : 'worry'); // reacția robotului, la fel în toate aplicațiile
      else if (r.gasit === null) react('ok'); // răspuns nesigur: nu rămâne bucuros de la întrebarea dinainte
      if (cfg.laRaspuns && !r.tacut) cfg.laRaspuns(!!r.gasit, q);
    }
    function drawChips() {
      if (!chips) return;
      const list = sugestiile(), x = curenta();
      if (antrenor) list.push(...antrenor.sugestii());
      if (x && !x.test && !x.gata) list.unshift('Dă-mi un indiciu');
      if (x && x.gata && x.ok === false) list.unshift('Unde am greșit?');
      if (pasii().length) list.push('Ce fac acum?');
      // cu statisticile încărcate (shared/statistici.v1.js), o sugestie fixă în toate aplicațiile
      if (typeof window !== 'undefined' && window.Statistici && window.Statistici.raspunde) list.push('Cum mă descurc?', 'Deschide statisticile');
      chips.replaceChildren(...list.map(q => h('button', { type: 'button', class: cfg.clasaSugestie, onclick: () => ask(q) }, q)));
    }
    function open() {
      inchideOferta();
      pop.hidden = false; pop.classList.remove('answered');
      if (laPrimaDeschidere) { laPrimaDeschidere(); laPrimaDeschidere = null; }
      trezeste(); BOTS.forEach(b => b.wave(clock()));
      drawChips();
      document.body.classList.add('helper-open');
      if (cfg.salut && !out.firstChild) out.replaceChildren(cfg.salutNod ? cfg.salutNod(cfg.salut) : h('div', { class: 'helper-card' }, h('p', {}, cfg.salut))); // fără clasa answered: sugestiile rămân la vedere
      if (cfg.laDeschidere) cfg.laDeschidere(R);
      if (input) setTimeout(() => input.focus({ preventScroll: true }), 50);
    }
    function close() {
      pop.hidden = true; document.body.classList.remove('helper-open'); taci();
      if (cfg.laInchidere) cfg.laInchidere(R);
    }
    const toggle = () => pop.hidden ? open() : close();
    if (form) form.onsubmit = e => { e.preventDefault(); ask(input.value); };
    // închisă de elev din tastatură, fereastra dă focusul înapoi robotului (nu și când „Du-mă la răspuns” îl duce în pagină)
    const inchide = () => { const era = pop.contains(document.activeElement); close(); if (era && mascot.focus) mascot.focus({ preventScroll: true }); };
    if (xbtn) xbtn.onclick = inchide;
    mascot.onclick = toggle;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && !pop.hidden) inchide(); });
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
      var self = { el: ren.domElement, mood: 'ok', hopAt: -9, look: 0, lookY: 0, vreaX: 0, vreaY: 0, waveAt: -9, partyAt: -9 };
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
        // privirea ajunge lin la țintă (cam 0,3 s), la fel de repede pe orice ecran; altfel capul sare la fiecare mișcare a mouse-ului
        var pas = 1 - Math.exp(-10 * Math.min(0.1, Math.max(0, t - (self.lastT || 0))));
        self.look += (self.vreaX - self.look) * pas; self.lookY += (self.vreaY - self.lookY) * pas;
        self.lastT = t;
        var a = still ? 0 : 1, dt = t - self.hopAt, hop = dt < 0.6 ? Math.sin(dt / 0.6 * Math.PI) * 0.35 : 0;
        var cheer = self.mood === 'happy' && dt < 2.2 ? dt / 2.2 * Math.PI * 2 : 0;
        // bucurie mare (realizare): trei sărituri, două rotiri complete, brațele sus
        var pd = t - self.partyAt, party = pd >= 0 && pd < 2.8, pk = party ? pd / 2.8 : 0;
        if (party) { hop = Math.abs(Math.sin(pk * Math.PI * 3)) * 0.6; cheer = (1 - Math.pow(1 - pk, 2)) * Math.PI * 4; }
        g.position.y = a * (Math.sin(t * 1.8) * 0.07 + hop);
        g.rotation.y = a * (Math.sin(t * 0.6) * 0.2 + self.look * 0.75 + cheer);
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
    const aim = (x, px, py) => { const r = x.el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; x.vreaX = Math.max(-1, Math.min(1, (px - cx) / 350)); x.vreaY = Math.max(-1, Math.min(1, (py - cy) / 300)); };
    // robotul se uită ~2,8 s la un element (de ex. la o întrebare nouă), apoi revine la mouse sau deget
    function lookAt(el) {
      if (!el || !BOTS.length) return;
      const r = el.getBoundingClientRect(), px = r.left + Math.min(r.width / 2, 160), py = r.top + r.height / 2;
      trezeste(); lockT = clock() + 2.8; BOTS.forEach(x => aim(x, px, py));
      setTimeout(() => { if (clock() >= lockT - 0.05) BOTS.forEach(x => aim(x, mx, my)); }, 2900);
    }
    let trezeste = () => {}; // pornește din nou desenarea; init3D o umple
    function init3D() {
      if (BOTS.length) return;
      const m = cfg.marime, W = innerWidth >= 900 ? m.mare : m.mic;
      const big = makeBot(W, Math.round(W * 1.11)), small = face ? makeBot(m.fata[0], m.fata[1]) : null;
      if (!big) return;
      mascot.replaceChildren(big.el); mascot.classList.add(cfg.clasa3D);
      if (small) face.replaceChildren(small.el);
      // la rotirea ecranului sau la îngustarea ferestrei, desenul ia mărimea potrivită, ca să nu acopere meniul de jos
      addEventListener('resize', () => { const W = innerWidth >= 900 ? m.mare : m.mic; big.el.style.width = W + 'px'; big.el.style.height = Math.round(W * 1.11) + 'px'; }, { passive: true });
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
      // desenează doar cât are ceva de arătat: se oprește după 20 s fără nicio mișcare și pornește la prima; pe telefon, cel mult 30 de cadre pe secundă
      const pas = matchMedia('(pointer: coarse)').matches ? 1 / 32 : 0;
      let merge = false, pana = 0, ultim = -1;
      const cadru = () => {
        const t = clock();
        if (document.hidden || (t > pana && t % 4.3 > 0.2)) { merge = false; return; } // nu se oprește cu ochii închiși
        if (t - ultim >= pas) { ultim = t; BOTS.forEach(x => { if (visible(x.el)) x.tick(t); }); }
        requestAnimationFrame(cadru);
      };
      trezeste = (s = 20) => { pana = Math.max(pana, clock() + s); if (!merge) { merge = true; requestAnimationFrame(cadru); } };
      ['pointermove', 'pointerdown', 'touchstart', 'touchmove', 'scroll', 'resize', 'keydown'].forEach(n => addEventListener(n, () => trezeste(), { passive: true, capture: true }));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) trezeste(); });
      trezeste();
    }
    if (cfg.treiD) {
      // robotul desenat e deja pe pagină; cel 3D (600 KB) vine după ce pagina s-a încărcat, iar cu economizorul de date, numai când elevul deschide robotul
      let cerut = false;
      const adu3D = () => {
        if (cerut) return; cerut = true;
        if (window.THREE) { init3D(); return; }
        const s = document.createElement('script'); s.async = true; s.src = cfg.three || THREE_URL; s.onload = () => window.THREE && init3D(); s.onerror = () => {}; document.head.append(s);
      };
      const linistit = () => window.requestIdleCallback ? requestIdleCallback(adu3D, { timeout: 3000 }) : setTimeout(adu3D, 600);
      if ((navigator.connection || {}).saveData) laPrimaDeschidere = adu3D;
      else if (window.THREE) adu3D();
      else if (document.readyState === 'complete') linistit();
      else addEventListener('load', linistit, { once: true });
    }

    // ---------- reacții: happy / worry (sad = worry) / ok ----------
    let moodTimer = 0;
    function react(mood) {
      mood = mood === 'sad' ? 'worry' : (mood || 'ok');
      trezeste(); BOTS.forEach(b => { b.setMood(mood); b.hop(clock()); });
      moodClass(mood);
      hop();
      clearTimeout(moodTimer);
      if (mood !== 'ok') moodTimer = setTimeout(() => { moodClass('ok'); BOTS.forEach(b => b.setMood('ok')); }, 2600);
    }

    // realizare în aplicație (insignă, nivel nou, pagină terminată, test trecut): robotul sare și se învârte de bucurie
    let partyTimer = 0;
    function sarbatoreste(detalii) {
      arataSarbatoare(detalii, mascot);
      trezeste(); BOTS.forEach(b => { b.setMood('happy'); b.party(clock()); });
      if (ownMascot) { moodClass('happy'); mascot.classList.remove('party'); void mascot.offsetWidth; mascot.classList.add('party'); }
      clearTimeout(partyTimer);
      partyTimer = setTimeout(() => { moodClass('ok'); BOTS.forEach(b => b.setMood('ok')); if (ownMascot) mascot.classList.remove('party'); }, 3000);
    }
    document.addEventListener('robotel:bucurie', e => sarbatoreste(e && e.detail));
    Object.assign(R, { open, close, toggle, ask, say, react, sarbatoreste, lookAt, el: { pop, mascot, out, input, chips } });
    window.HELPER = { open, close, toggle, ask, react, robot: R.svg }; // nume vechi, păstrate pentru compatibilitate
    window.ROBOTEL = { react };
    return R;
  };

  if (typeof window !== 'undefined') window.Robotel = R;
  if (typeof module === 'object' && module.exports) module.exports = R; // Node: testele căutării și folosirea din aplicații cu build (interviu)
})();
