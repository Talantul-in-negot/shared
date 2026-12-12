/* Robotelul — asistent comun pentru aplicațiile Talantul în negot.
   Răspunde din glosarul și întrebările frecvente pe care i le dă fiecare aplicație
   și duce elevul la locul unde e răspunsul. Nu e inteligență artificială.

   Folosire:
     <script src="https://talantul-in-negot.github.io/shared/robotel.v1.js"></script>
     <script>
       Robotel.init({
         glosar:   [[termen, tab, textDeCautatPePagina | null, definitie], ...],
         faq:      [[/regex pe text normalizat/, tab, raspuns], ...],
         sugestii: ['Întrebare 1', ...],
         deschide: tab => { ... },          // cum schimbă aplicația fila
         zona:     'main section.active',   // unde se caută textul după schimbarea filei
         placeholder: 'Scrie o întrebare…',
         negasit:  'Nu am găsit exact asta…',
       });
     </script>

   Aspectul folosește variabilele CSS --ink, --card, --muted, --navh și clasa .btn
   ale aplicației, dacă există; altfel are culori proprii.
   API: Robotel.ask(text), Robotel.react('happy' | 'worry' | null). */
(function () {
  'use strict';
  if (window.Robotel) return;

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
  .helper-note{margin:0;padding:4px 12px 8px;font-size:.72rem;color:var(--muted,#6b7394);text-align:center}
  :where(.helper-pop) :where(.btn){border:none;background:#2f6fd6;color:#fff;padding:9px 14px;border-radius:8px;font-size:.95rem;cursor:pointer;margin:4px 4px 4px 0}
  :where(.helper-pop) :where(.btn.sec){background:#e7ecf8;color:var(--ink,#1f2a5a)}
  .flash-found{animation:found 2s ease-out}
  @keyframes found{0%,30%{box-shadow:0 0 0 4px #ffd43b,0 0 20px 6px rgba(255,212,59,.7)}100%{box-shadow:none}}
  @media(prefers-reduced-motion:reduce){.mascot svg,.mascot .head,.mascot .eye,.mascot .tip,.mascot .shadow,.flash-found{animation:none!important}}
  @media(max-width:600px){.mascot{width:58px;height:64px}.helper-pop{right:6px;left:6px;width:auto;max-height:55vh}}`;

  const ROBOT = '<svg width="46" height="52" viewBox="0 0 64 72"><defs><radialGradient id="abBody" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#6fa8e6"/><stop offset=".55" stop-color="#2f6fb8"/><stop offset="1" stop-color="#173e70"/></radialGradient><radialGradient id="abFace" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d6e2f0"/></radialGradient><radialGradient id="abTip" cx="40%" cy="35%" r="65%"><stop offset="0" stop-color="#fff6c2"/><stop offset="1" stop-color="#f5b400"/></radialGradient><linearGradient id="abShine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><ellipse class="shadow" cx="32" cy="68" rx="17" ry="3.2" fill="#173e70"/><g class="head"><line x1="32" y1="6" x2="32" y2="15" stroke="#2f6fb8" stroke-width="3" stroke-linecap="round"/><circle class="tip" cx="32" cy="6" r="4.2" fill="url(#abTip)"/><rect x="8" y="26" width="5" height="14" rx="2.5" fill="#173e70"/><rect x="51" y="26" width="5" height="14" rx="2.5" fill="#173e70"/><rect x="10" y="14" width="44" height="40" rx="15" fill="url(#abBody)"/><rect x="15" y="21" width="34" height="25" rx="10" fill="url(#abFace)"/><ellipse cx="25" cy="18.5" rx="11" ry="3" fill="url(#abShine)"/><g class="eye"><ellipse cx="25" cy="32" rx="3.4" ry="4.2" fill="#173e70"/><circle cx="26.2" cy="30.6" r="1.2" fill="#fff"/></g><g class="eye"><ellipse cx="39" cy="32" rx="3.4" ry="4.2" fill="#173e70"/><circle cx="40.2" cy="30.6" r="1.2" fill="#fff"/></g><circle class="cheek" cx="20" cy="38" r="2.3" fill="#f7a1a1" opacity=".7"/><circle class="cheek" cx="44" cy="38" r="2.3" fill="#f7a1a1" opacity=".7"/><path class="mouth m-ok" d="M27 39.5 q5 3.5 10 0" stroke="#173e70" stroke-width="2" fill="none" stroke-linecap="round"/><path class="mouth m-happy" d="M26 38.5 q6 6 12 0 z" fill="#173e70"/><path class="mouth m-worry" d="M27 41.5 q5 -3 10 0" stroke="#173e70" stroke-width="2" fill="none" stroke-linecap="round"/></g><rect x="22" y="55" width="20" height="8" rx="4" fill="url(#abBody)"/></svg>';

  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ş/g,'s').replace(/ţ/g,'t').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in (attrs || {})) { if (k === 'class') e.className = attrs[k]; else if (k.startsWith('on')) e[k] = attrs[k]; else e.setAttribute(k, attrs[k]); }
    kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
    return e;
  };

  let started = false;
  const api = { ask: () => {}, react: () => {} };

  api.init = function (cfg) {
    if (started) return api;
    started = true;
    cfg = Object.assign({
      glosar: [], faq: [], sugestii: [],
      deschide: null,
      zona: 'main section.active',
      titlu: 'Întreabă robotelul',
      subtitlu: 'Te duc la răspuns în aplicație.',
      placeholder: 'Scrie o întrebare',
      negasit: 'Nu am găsit exact asta. Încearcă un singur termen.',
      nota: 'Răspunsurile vin din noțiunile aplicației, nu de la o inteligență artificială.',
      treiD: true,
    }, cfg || {});
    const G = cfg.glosar, FAQ = cfg.faq;

    const style = h('style', { id: 'robotel-css' }, CSS);
    document.head.prepend(style); // primul, ca aplicația să-l poată suprascrie

    function goTo(entry) {
      if (cfg.deschide) cfg.deschide(entry[1]);
      if (!entry[2]) return;
      setTimeout(() => {
        const needle = entry[2].replace(/<\/?h3>/g, '');
        const all = document.querySelectorAll(cfg.zona + ' *');
        for (const el of all) {
          if (el.children.length === 0 && el.textContent.includes(needle)) {
            const target = el.closest('h2,h3,.card') || el;
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.remove('flash-found'); void target.offsetWidth; target.classList.add('flash-found');
            break;
          }
        }
      }, 80);
    }

    const pop = h('div', { class: 'helper-pop', role: 'dialog', 'aria-label': cfg.titlu, hidden: '' });
    const head = h('div', { class: 'helper-head' });
    const face = h('div', { class: 'helper-face' });
    face.innerHTML = ROBOT;
    const chips = h('div', { class: 'helper-qs' });
    const out = h('div', { class: 'helper-out', 'aria-live': 'polite' });
    const input = h('input', { type: 'text', maxlength: '80', placeholder: cfg.placeholder });
    const form = h('form', { class: 'helper-form' }, input, h('button', { type: 'submit', class: 'btn' }, 'Întreabă'));
    head.append(face, h('div', { class: 'helper-title' }, h('strong', {}, cfg.titlu), h('span', {}, cfg.subtitlu)),
      h('button', { type: 'button', class: 'helper-x', 'aria-label': 'Închide', onclick: () => { pop.hidden = true; } }, '×'));
    pop.append(head, chips, form, out, h('p', { class: 'helper-note' }, cfg.nota));
    document.body.append(pop);

    chips.append(...cfg.sugestii.map(q => h('button', { type: 'button', class: 'askq', onclick: () => ask(q) }, q)));

    function card(def, entry) {
      return h('div', { class: 'helper-card' }, h('p', {}, def), entry[1] && cfg.deschide ? h('button', { type: 'button', class: 'btn sec', onclick: () => { goTo(entry); if (innerWidth < 700) pop.hidden = true; } }, '📍 Du-mă la răspuns') : null);
    }
    function ask(q) {
      q = String(q).trim(); if (!q) return;
      input.value = q;
      const n = norm(q);
      const faq = FAQ.find(f => f[0].test(n));
      const hit = G.filter(g => n.includes(norm(g[0]))).sort((a, b) => b[0].length - a[0].length)[0];
      const parts = [];
      if (hit) parts.push(card(hit[3], hit));
      else if (faq) parts.push(card(faq[2], ['', faq[1]]));
      if (!parts.length) parts.push(h('div', { class: 'helper-card' }, h('p', {}, cfg.negasit)));
      pop.classList.add('answered');
      out.replaceChildren(h('div', { class: 'helper-q' }, q), ...parts);
      mascot.classList.remove('hop'); void mascot.offsetWidth; mascot.classList.add('hop');
    }
    form.onsubmit = e => { e.preventDefault(); ask(input.value); };

    const mascot = h('button', { type: 'button', class: 'mascot', 'aria-label': cfg.titlu });
    mascot.innerHTML = ROBOT.replace(/width="46" height="52"/, 'width="60" height="68"');
    mascot.onclick = () => { pop.hidden = !pop.hidden; if (!pop.hidden) setTimeout(() => input.focus(), 50); };
    document.body.append(mascot);

    // ---------- robotul 3D (three.js); fără bibliotecă rămâne robotul SVG desenat ----------
    const BOTS = [];
    function makeBot(w, hh) {
      var T = window.THREE; if (!T) return null;
      var ren; try { ren = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return null; }
      ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); ren.setSize(w, hh);
      var scene = new T.Scene(), cam = new T.PerspectiveCamera(28, w / hh, 0.1, 50);
      cam.position.set(0, 0.35, 7.2); cam.lookAt(0, 0.15, 0);
      scene.add(new T.HemisphereLight(0xffffff, 0x5a6a85, 0.9));
      var key = new T.DirectionalLight(0xffffff, 0.9); key.position.set(-3, 4, 5); scene.add(key);
      var rim = new T.DirectionalLight(0x9cc8ff, 0.6); rim.position.set(3, 1, -3); scene.add(rim);
      var std = function (c, r, m) { return new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m || 0 }); };
      var g = new T.Group(); scene.add(g);
      var hd = new T.Group(); g.add(hd);
      var shell = new T.Mesh(new T.SphereGeometry(1, 48, 36), std(0x3f86d8, 0.32, 0.15)); shell.scale.set(1.08, 0.95, 0.92); hd.add(shell);
      var screen = new T.Mesh(new T.SphereGeometry(1, 48, 36), std(0x0f2440, 0.18, 0.3)); screen.scale.set(0.8, 0.6, 0.42); screen.position.set(0, 0.02, 0.6); hd.add(screen);
      var glow = new T.MeshStandardMaterial({ color: 0x8ff0ff, emissive: 0x4fdcff, emissiveIntensity: 1.1, roughness: 0.3 });
      var eyes = [-0.3, 0.3].map(function (x) { var e = new T.Mesh(new T.SphereGeometry(1, 24, 18), glow); e.scale.set(0.12, 0.17, 0.06); e.position.set(x, 0.08, 1.0); hd.add(e); return e; });
      var mouth = new T.Mesh(new T.TorusGeometry(0.15, 0.035, 10, 28, Math.PI), glow); mouth.position.set(0, -0.2, 1.0); mouth.rotation.z = Math.PI; hd.add(mouth);
      [-1, 1].forEach(function (s) { var ear = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.14, 24), std(0x1c4f8f, 0.35, 0.2)); ear.rotation.z = Math.PI / 2; ear.position.set(s * 1.07, 0.02, 0); hd.add(ear); });
      var stalk = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.42, 12), std(0x1c4f8f, 0.4)); stalk.position.y = 1.08; hd.add(stalk);
      var tipMat = new T.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffb300, emissiveIntensity: 0.8, roughness: 0.3 });
      var tip = new T.Mesh(new T.SphereGeometry(0.13, 24, 18), tipMat); tip.position.y = 1.34; hd.add(tip);
      var arms = [-1, 1].map(function (s) { var a = new T.Mesh(new T.SphereGeometry(1, 24, 18), std(0x2f6fb8, 0.35, 0.1)); a.scale.set(0.16, 0.24, 0.16); a.position.set(s * 1.0, -0.62, 0.15); g.add(a); return a; });
      var self = { el: ren.domElement, mood: 'ok', hopAt: -9, look: 0, lookY: 0, waveAt: -9 };
      self.wave = function (t) { self.waveAt = t; self.hopAt = t; };
      self.setMood = function (m) {
        self.mood = m;
        tipMat.color.set(m === 'worry' ? 0xff8a65 : 0xffd54f); tipMat.emissive.set(m === 'worry' ? 0xff5722 : 0xffb300);
        mouth.scale.set(m === 'happy' ? 1.7 : 1, m === 'happy' ? 1.7 : 1, 1); mouth.position.y = m === 'happy' ? -0.24 : -0.2;
      };
      self.hop = function (t) { self.hopAt = t; };
      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      self.tick = function (t) {
        var a = still ? 0 : 1, dt = t - self.hopAt, hop = dt < 0.6 ? Math.sin(dt / 0.6 * Math.PI) * 0.35 : 0;
        var cheer = self.mood === 'happy' && dt < 2.2 ? dt / 2.2 * Math.PI * 2 : 0;
        g.position.y = a * (Math.sin(t * 1.8) * 0.07 + hop);
        g.rotation.y = a * (Math.sin(t * 0.6) * 0.2 + self.look * 0.75) + cheer;
        hd.rotation.x = a * self.lookY * 0.5;
        hd.rotation.z = a * (self.mood === 'worry' ? Math.sin(t * 1.3) * 0.08 : Math.sin(t * 0.9) * 0.04);
        var wd = t - self.waveAt, waving = wd >= 0 && wd < 2.2, bd = wd - 0.1;
        var blink = ((t % 4.3) < 0.13 || (bd > 0 && bd < 0.14) || (bd > 0.35 && bd < 0.49)) ? 0.15 : 1;
        eyes.forEach(function (e) { e.scale.y = 0.17 * blink; e.position.x = Math.sign(e.position.x) * 0.3 + self.look * 0.1; e.position.y = 0.08 - self.lookY * 0.08; });
        arms.forEach(function (arm, i) { if (i && waving) { arm.position.set(1.18, -0.05, 0.2); arm.rotation.z = a * Math.sin(wd * 15) * 0.7; return; } arm.position.set((i ? 1 : -1) * 1.0, -0.62, 0.15); arm.rotation.z = a * (self.mood === 'happy' && dt < 2.2 ? (i ? -1 : 1) * Math.sin(t * 9) * 0.6 : Math.sin(t * 1.8 + i) * 0.15); });
        tipMat.emissiveIntensity = 0.6 + 0.4 * Math.sin(t * 3.5);
        ren.render(scene, cam);
      };
      BOTS.push(self); return self;
    }
    let mascotBot = null, faceBot = null;
    const T0 = performance.now(), clock = () => (performance.now() - T0) / 1000;
    const visible = el => el.isConnected && el.offsetWidth > 0;
    function init3D() {
      const W = innerWidth >= 900 ? 100 : 64;
      mascotBot = makeBot(W, Math.round(W * 1.11)); faceBot = makeBot(40, 46);
      if (!mascotBot) return;
      mascot.replaceChildren(mascotBot.el); mascot.classList.add('bot3d');
      if (faceBot) face.replaceChildren(faceBot.el);
      let mx = innerWidth / 2, my = innerHeight / 2;
      const aim = (x, px, py) => { const r = x.el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; x.look = Math.max(-1, Math.min(1, (px - cx) / 350)); x.lookY = Math.max(-1, Math.min(1, (py - cy) / 300)); };
      addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; BOTS.forEach(x => aim(x, mx, my)); });
      (function loop() { const t = clock(); BOTS.forEach(x => { if (visible(x.el)) x.tick(t); }); requestAnimationFrame(loop); })();
    }
    if (cfg.treiD) {
      if (window.THREE) init3D();
      else { const s = document.createElement('script'); s.async = true; s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'; s.onload = () => window.THREE && init3D(); s.onerror = () => {}; document.head.append(s); }
    }

    api.ask = q => { pop.hidden = false; ask(q); };
    api.react = mood => {
      BOTS.forEach(b => { b.setMood(mood || 'ok'); b.hop(clock()); });
      mascot.classList.remove('happy', 'worry'); if (mood) mascot.classList.add(mood);
      mascot.classList.remove('hop'); void mascot.offsetWidth; mascot.classList.add('hop');
      setTimeout(() => { mascot.classList.remove('happy', 'worry'); BOTS.forEach(b => b.setMood('ok')); }, 2200);
    };
    window.ROBOTEL = { react: api.react }; // nume vechi, păstrat pentru compatibilitate
    return api;
  };

  window.Robotel = api;
})();
