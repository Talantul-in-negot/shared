/* Nucleul comun al aplicațiilor de lecții (Talantul-in-negot): lecții, teorie, flashcarduri, exerciții, teme, glosar,
   recapitulare, fișe printabile și progres. Fiecare materie îl pornește din app.js-ul ei cu Lectii.start({ … }).
   Date: window.DATA = {units:[{unit, lessons[]}]}, window.THEMES (opțional). Setările sunt descrise în README.md. */
(function () {
  'use strict';
  // Textele care diferă între materii; cfg.texte le suprascrie (de ex. „Capitolul” în loc de „Unitatea”).
  const TEXTE = {
    grupe: 'Unități de învățare', unit: 'Unitatea', abr: 'U', peGrupe: 'Pe unități',
    unitGata: '🎉 Ai acoperit toate noțiunile din această unitate!',
    printUnit: '🖨 Fișe printabile pentru toată unitatea', fiseDin: 'Toate fișele din unitate',
    temeIntro: 'Alege o temă și recapitulezi, într-un singur loc, lecțiile care o tratează din toate unitățile: teorie, flashcarduri și exerciții.',
    faraTeorieLista: '📖 doar lectură, fără teorie', faraTeorieScurt: '📖 doar lectură',
    faraTeorie: { titlu: '📖 Lecție de lectură', text: 'În această lecție manualul se ocupă de citirea și înțelegerea textului și nu introduce definiții sau termeni noi, deci nu există teorie, flashcarduri sau exerciții de învățat aici.', indemn: 'Citește textul din manual și răspunde la întrebările lui; teoria apare în lecțiile următoare.' },
    fisaFaraTeorie: 'Lecție de lectură, fără noțiuni noi de reținut.',
    teorieGoala: 'Această lecție este dedicată lecturii și nu introduce definiții noi. Poți totuși exersa din fila „Exersează”.',
    important: '★ Repere · ', dinExercitii: ' · din exercițiile manualului, nu din Repere', dinExercitiiScurt: ' · din exerciții',
    suport: 'Text-suport: ', indiciu: '', subsolFisa: '',
  };
  window.Lectii = { v: 1, start, pasi: () => [], exerseaza: () => null, regula: () => null, tema: () => null, seturi: () => [], notiuni: () => [], optiuni: () => ({}) }; // pasi … optiuni sunt pentru robotel; start() le umple
  function start(cfg) {
  const T = Object.assign({}, TEXTE, cfg.texte || {});
  const D = window.DATA || { units: [] };
  const app = document.getElementById('app');

  // ---------- stare persistată ----------
  const KEY = cfg.cheie;
  // stocarea poate lipsi (mod privat, blocată) sau conține JSON stricat: aplicația pornește oricum, de la zero
  const obiect = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const S = {};
  let brut; // textul din stocare de care știe fila aceasta
  // aplicația poate fi deschisă în două file: dacă cealaltă a salvat ceva, starea se recitește, altfel s-ar șterge una pe alta
  function sincronizeaza() {
    let t = null, o = null;
    try { t = localStorage.getItem(KEY); } catch (e) { /* stocare blocată */ }
    if (t === brut) return;
    brut = t;
    try { o = JSON.parse(t); } catch (e) { /* stricat: de la zero */ }
    if (!obiect(o)) o = {};
    Object.assign(S, o);
    ['studied', 'best', 'known', 'wrong', 'ok', 'notions'].forEach(k => { S[k] = obiect(o[k]) ? o[k] : {}; });
    S.theme = typeof o.theme === 'string' ? o.theme : '';
  }
  sincronizeaza();
  window.addEventListener('storage', sincronizeaza);
  const save = () => { try { const t = JSON.stringify(S); localStorage.setItem(KEY, t); brut = t; } catch (e) { /* fără stocare (sau plină): progresul rămâne doar în sesiune */ } };
  // orice schimbare a progresului trece pe aici: recitește, schimbă, salvează
  const schimba = f => { sincronizeaza(); f(); save(); };
  if (S.theme) document.documentElement.dataset.theme = S.theme;
  document.getElementById('theme').setAttribute('aria-label', 'Schimbă tema: luminoasă sau întunecată');
  document.getElementById('theme').onclick = () => {
    schimba(() => { S.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; });
    document.documentElement.dataset.theme = S.theme;
  };

  // ---------- utilitare ----------
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e[k] = v;
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
    return e;
  }
  // notația (marcaje, formule) vine de la materie: cfg.rich(text, { h }) → nod, cfg.plain(text) → text simplu
  const rich = str => cfg.rich ? cfg.rich(str, { h }) : document.createTextNode(String(str));
  const plain = str => cfg.plain ? cfg.plain(str) : String(str);
  // lista de exemple: implicit fiecare pe rândul lui; materia o poate schimba (cfg.exList)
  const exList = (t, label) => cfg.exList ? cfg.exList(t, label, { h, rich }) : (t.examplesM || t.examples || []).flatMap((e, i) => [i ? h('br') : label, rich(e)]);
  // exemple rezolvate pas cu pas
  const worked = t => (t.worked || []).map(w => h('div', { class: 'worked' },
    h('div', { class: 'worked-q' }, '✏️ ', rich(w.q)), h('ol', {}, w.steps.map(x => h('li', {}, rich(x))))));
  const figure = x => (x.figure && window.FIG && FIG(x.figure)) || null;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const allLessons = () => D.units.flatMap(u => u.lessons.map(l => Object.assign(l, { unitId: u.unit.id })));
  const findLesson = id => allLessons().find(l => l.id === id);
  const sectiune = l => 'L' + l.number + '. ' + l.title; // secțiunea din statistici
  if (window.Statistici && cfg.statistici) window.Statistici.start(Object.assign({ sectiune: q => q.sec }, cfg.statistici));
  const unitOf = id => D.units.find(u => u.unit.id === id);
  const render = (...nodes) => { app.replaceChildren(...nodes.flat().filter(n => n != null && n !== false)); window.scrollTo(0, 0); };
  // noțiuni înțelese (bifate de elev), cheie = id lecție # poziția în teorie
  const nKey = (l, i) => l.id + '#' + i;
  // Starea unei noțiuni:
  //  ok   = declarată de elev ȘI toate întrebările legate de ea au ultimul răspuns corect
  //  okn  = declarată, iar pentru ea nu există nicio întrebare (nu se poate dovedi)
  //  weak = cel puțin o întrebare legată are ultimul răspuns greșit
  //  test / decl / part / new = pași intermediari
  function notionState(l, i) {
    const declared = !!S.notions[nKey(l, i)];
    // Dovada = răspunsuri corecte la întrebările din „Exersează". „Știu" la flashcarduri e doar o declarație și nu contează aici.
    const qs = [];
    (l.quiz || []).forEach((q, qi) => { if ((q.n || []).includes(i)) qs.push(l.id + '#' + qi); });
    if (qs.some(k => S.wrong[k])) return 'weak';
    const okQ = qs.filter(k => S.ok[k]).length;
    if (!qs.length) return declared ? 'okn' : 'nt';        // nicio întrebare disponibilă: nu se poate dovedi, contează doar declarația
    const passed = okQ === qs.length;
    if (declared && passed) return 'ok';                  // declarată ȘI dovedită
    if (passed) return 'test';                            // teste trecute, lipsește declarația
    if (declared) return 'decl';                          // declarată, dar nedovedită
    return okQ ? 'part' : 'new';
  }
  const isDone = s => s === 'ok' || s === 'okn';
  const STATE_LABEL = { ok: '✓ înțeleasă', okn: '✓ declarată (fără test disponibil)', nt: '○ fără test disponibil – declar-o dacă ai înțeles-o', weak: '⚠ de repetat', part: '◐ în curs', new: '○ neexersată',
    test: '◐ teste trecute – confirmă că ai înțeles', decl: '◐ declarată – nedovedită încă' };
  const lessonNotions = l => { const n = (l.theory || []).length; const done = (l.theory || []).filter((_, i) => isDone(notionState(l, i))).length; return { total: n, done }; };
  const unitNotions = u => u.lessons.reduce((a, l) => { const x = lessonNotions(l); a.total += x.total; a.done += x.done; return a; }, { total: 0, done: 0 });
  // acord în număr: 0 noțiuni, 1 noțiune, 2–19 noțiuni, 20+ de noțiuni
  const pl = (n, one, many) => n === 1 ? `1 ${one}` : `${n} ${n >= 20 && (n % 100 === 0 || n % 100 >= 20) ? 'de ' : ''}${many}`;
  const KIND = { definition: 'definiție', rule: 'regulă', property: 'proprietate', method: 'metodă', theorem: 'teoremă', classification: 'clasificare', norm: 'normă', tip: 'de reținut', example: 'exemplu' };
  const hasPractice = l => (l.theory && l.theory.length) || (l.quiz && l.quiz.length);

  // ---------- router ----------
  function route() {
    const p = location.hash.replace(/^#\/?/, '').split('/');
    try {
      if (!p[0]) return home();
      if (p[0] === 'u') return unitPage(p[1]);
      if (p[0] === 'l') return lessonPage(p[1], p[2] || 'theory');
      if (p[0] === 'print') return printUnit(p[1]);
      if (p[0] === 'topics') return topicsPage();
      if (p[0] === 'topic') return topicPage(p[1]);
      if (p[0] === 'print-topic') return printTopic(p[1]);
      if (p[0] === 'glossary') return glossary();
      if (p[0] === 'review') return review();
      if (cfg.rute && cfg.rute[p[0]]) return cfg.rute[p[0]](p[1], X); // pagini proprii materiei (de ex. Antrenament)
      if (p[0] === 'stats') return stats();
    } catch (e) { console.error(e); }
    home();
  }
  // la schimbarea paginii, cititorul de ecran află unde a ajuns: titlul ferestrei și focusul trec pe titlul paginii
  // (focusul rămâne pe loc dacă elevul scrie undeva, de exemplu în fereastra robotului)
  const titluApp = document.title;
  function deschidePagina() {
    route();
    const h1 = app.querySelector('h1');
    document.title = h1 && location.hash.length > 2 && h1.textContent !== titluApp ? h1.textContent + ' · ' + titluApp : titluApp;
    return h1;
  }
  window.addEventListener('hashchange', () => {
    const h1 = deschidePagina(), a = document.activeElement;
    // [hidden]: pe telefon, „Du-mă la răspuns” închide fereastra robotului, iar focusul rămâne pe butonul ascuns din ea
    if (h1 && (!a || a === document.body || a.closest('.top, [hidden]'))) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  });

  // ---------- pagini ----------
  function unitProgress(u) {
    const ls = u.lessons.filter(hasPractice);
    const done = ls.filter(l => S.studied[l.id]).length;
    return { total: ls.length, done, pct: ls.length ? Math.round(100 * done / ls.length) : 0 };
  }

  function home() {
    const total = allLessons().filter(hasPractice).length;
    const done = Object.keys(S.studied).filter(id => S.studied[id]).length;
    render(
      h('h1', {}, cfg.titlu),
      h('p', { class: 'muted' }, `Învață definițiile, apoi exersează. ${done} din ${total} lecții marcate ca învățate.`),
      h('div', { class: 'row' },
        cfg.butoaneAcasa ? cfg.butoaneAcasa(X) : h('a', { class: 'btn', href: '#/review' }, '🎯 Recapitulare mixtă'),
        h('a', { class: 'btn ghost', href: '#/topics' }, '🧭 Recapitulare pe teme'),
        h('a', { class: 'btn ghost', href: '#/glossary' }, '📖 Glosar de termeni')),
      h('h2', {}, T.grupe),
      h('div', { class: 'grid' }, D.units.map(u => {
        const pr = unitProgress(u);
        return h('a', { class: 'card', href: '#/u/' + u.unit.id },
          h('span', { class: 'unit-n' }, T.unit + ' ' + u.unit.number),
          h('h3', { style: 'margin:.5em 0 .2em' }, u.unit.title),
          h('div', { class: 'muted' }, u.unit.summary || ''),
          h('div', { class: 'muted', style: 'margin-top:8px' }, `${pl(u.lessons.length, 'lecție', 'lecții')} · ${pr.done}/${pr.total} învățate · ${unitNotions(u).done}/${unitNotions(u).total} noțiuni`),
          h('div', { class: 'bar' }, h('i', { style: `width:${pr.pct}%` })));
      })));
  }

  function coveragePanel(u) {
    const tot = unitNotions(u);
    const pct = tot.total ? Math.round(100 * tot.done / tot.total) : 0;
    const left = u.lessons.map(l => ({ l, items: (l.theory || []).map((t, i) => ({ t, i })).map(x => Object.assign(x, { st: notionState(l, x.i) })).filter(x => !isDone(x.st)) })).filter(x => x.items.length);
    const weakN = left.reduce((a, x) => a + x.items.filter(y => y.st === 'weak').length, 0);
    const confirmN = left.reduce((a, x) => a + x.items.filter(y => y.st === 'test').length, 0);
    return h('div', { class: 'card', style: 'margin:14px 0' },
      h('b', {}, `Noțiuni înțelese: ${tot.done} din ${tot.total} (${pct}%)`),
      h('div', { class: 'bar' }, h('i', { style: `width:${pct}%` })),
      left.length === 0
        ? h('p', { style: 'margin:10px 0 0;color:var(--ok);font-weight:600' }, T.unitGata)
        : h('details', { style: 'margin-top:10px' },
          h('summary', { style: 'cursor:pointer;color:var(--brand);font-weight:600' }, `Ce mai ai de învățat (${pl(tot.total - tot.done, 'noțiune', 'noțiuni')})`),
          left.map(x => h('div', { style: 'margin:10px 0 0' },
            h('a', { href: `#/l/${x.l.id}/theory`, style: 'font-weight:600' }, `L${x.l.number}. ${x.l.title}`),
            h('div', { class: 'muted' }, x.items.map(y => (y.st === 'weak' ? '⚠ ' : '') + plain(y.t.term)).join(' · '))))),
      confirmN > 0 && h('p', { class: 'muted', style: 'margin:10px 0 0' }, `◐ ${pl(confirmN, 'noțiune', 'noțiuni')} cu testele trecute, în așteptarea declarației tale „am înțeles”.`),
      weakN > 0 && h('p', { class: 'fb bad', style: 'margin:10px 0 0' }, `⚠ ${pl(weakN, 'noțiune', 'noțiuni')} de repetat (ai greșit întrebări despre ele).`));
  }

  function unitPage(id) {
    const u = unitOf(id); if (!u) return home();
    const sections = [];
    u.lessons.forEach(l => { let s = sections.find(x => x.name === l.section); if (!s) sections.push(s = { name: l.section || 'Lecții', items: [] }); s.items.push(l); });
    render(
      h('div', { class: 'crumbs' }, h('a', { href: '#/' }, 'Lecții'), ' › ', T.unit + ' ' + u.unit.number),
      h('h1', {}, u.unit.title),
      h('p', { class: 'muted' }, u.unit.summary || ''),
      h('p', {}, h('a', { class: 'btn ghost', href: '#/print/' + u.unit.id }, T.printUnit)),
      coveragePanel(u),
      sections.map(s => h('section', {},
        h('h2', {}, s.name),
        s.items.map(l => h('a', { class: 'lesson-row', href: '#/l/' + l.id + '/theory' },
          h('span', { class: 'num' }, 'L' + l.number),
          h('span', { class: 't' }, l.title, h('div', { class: 'muted' }, [l.pages, hasPractice(l) ? (lessonNotions(l).done ? `${lessonNotions(l).done}/${lessonNotions(l).total} noțiuni înțelese` : pl((l.theory || []).length, 'noțiune', 'noțiuni')) : T.faraTeorieLista].filter(Boolean).join(' · '))),
          S.best[l.id] != null && h('span', { class: 'badge score' }, S.best[l.id] + '%'),
          S.studied[l.id] && h('span', { class: 'badge done' }, '✓ învățat'))))));
  }

  function lessonPage(id, tab) {
    const l = findLesson(id); if (!l) return home();
    const u = unitOf(l.unitId);
    const tabs = [['theory', '📚 Teorie'], ['cards', '🃏 Flashcarduri'], ['quiz', '✍️ Exersează'], ['sheet', '🖨 Fișă']];
    const body = h('div');
    const idx = u.lessons.indexOf(l);
    const empty = !(l.theory || []).length && !(l.flashcards || []).length && !(l.quiz || []).length;
    const nav = h('div', { class: 'row' },
      idx > 0 && h('a', { class: 'btn ghost', href: '#/l/' + u.lessons[idx - 1].id + '/' + tab }, '← L' + u.lessons[idx - 1].number),
      idx < u.lessons.length - 1 && h('a', { class: 'btn ghost', href: '#/l/' + u.lessons[idx + 1].id + '/' + tab }, 'L' + u.lessons[idx + 1].number + ' →'));
    render(
      h('div', { class: 'crumbs' }, h('a', { href: '#/' }, 'Lecții'), ' › ', h('a', { href: '#/u/' + u.unit.id }, T.unit + ' ' + u.unit.number), ' › L' + l.number),
      h('span', { class: 'chip' }, l.section || ''), l.pages && h('span', { class: 'chip' }, l.pages),
      h('h1', {}, `Lecția ${l.number}. ${l.title}`),
      l.source && h('p', { class: 'muted' }, T.suport + l.source),
      !empty && h('div', { class: 'tabs' }, tabs.map(([k, t]) => h('a', { href: `#/l/${id}/${k}`, class: k === tab ? 'on' : '', 'aria-current': k === tab ? 'page' : null }, t))),
      body, nav);
    if (empty) {
      const nxt = u.lessons.slice(idx + 1).find(x => (x.theory || []).length);
      body.append(h('div', { class: 'card' },
        h('h3', { style: 'margin-top:0' }, T.faraTeorie.titlu),
        h('p', {}, T.faraTeorie.text),
        h('p', { class: 'muted' }, T.faraTeorie.indemn),
        nxt && h('a', { class: 'btn', href: `#/l/${nxt.id}/theory` }, `Mergi la prima lecție cu teorie: L${nxt.number}. ${nxt.title} →`)));
    } else if (tab === 'cards') cardsTab(l, body); else if (tab === 'quiz') quizTab(l, body); else if (tab === 'sheet') sheetTab(l, body); else theoryTab(l, body);
  }

  // ---------- fișe printabile ----------
  function sheetNode(l, u) {
    const th = l.theory || [], cards = l.flashcards || [];
    return h('article', { class: 'sheet' },
      h('div', { class: 'sheet-head' }, `${T.unit} ${u.unit.number}. ${u.unit.title} · ${l.section || ''}${l.pages ? ' · ' + l.pages : ''}`),
      h('h2', { class: 'sheet-title' }, `Lecția ${l.number}. ${l.title}`),
      l.source && h('div', { class: 'sheet-src' }, T.suport + l.source),
      th.length ? th.map(t => h('div', { class: 'sheet-def' + (t.important ? ' imp' : '') },
        h('b', {}, t.important ? '★ ' : '', rich(t.term), t.derived ? T.dinExercitiiScurt : '', '. '),
        h('span', {}, rich(t.textM || t.text)),
        (t.examples || []).length > 0 && h('div', { class: 'sheet-ex' }, exList(t, 'Ex.: ')), figure(t), worked(t)))
        : h('p', { class: 'muted' }, T.fisaFaraTeorie),
      cards.length > 0 && h('div', { class: 'sheet-test' },
        h('h3', {}, 'Autotest (acoperă coloana din dreapta)'),
        h('table', {}, cards.map(c => h('tr', {}, h('td', {}, rich(c.frontM || c.front)), h('td', {}, rich(c.backM || c.back)))))),
      h('div', { class: 'sheet-foot' }, T.subsolFisa));
  }
  function sheetTab(l, body) {
    const u = unitOf(l.unitId);
    body.append(h('div', { class: 'row noprint' },
      h('button', { class: 'btn', onclick: () => window.print() }, '🖨 Tipărește fișa'),
      h('a', { class: 'btn ghost', href: '#/print/' + u.unit.id }, T.fiseDin)),
      sheetNode(l, u));
  }
  function printUnit(id) {
    const u = unitOf(id); if (!u) return home();
    const ls = u.lessons.filter(l => (l.theory || []).length);
    render(h('div', { class: 'noprint' },
      h('div', { class: 'crumbs' }, h('a', { href: '#/u/' + id }, '← ' + T.unit + ' ' + u.unit.number)),
      h('h1', {}, 'Fișe printabile · ' + u.unit.title),
      h('p', { class: 'muted' }, `${pl(ls.length, 'fișă', 'fișe')}, câte una pe pagină (lecțiile fără noțiuni noi sunt omise).`),
      h('button', { class: 'btn', onclick: () => window.print() }, '🖨 Tipărește toate fișele')),
      ls.map(l => sheetNode(l, u)));
  }

  // lista de definiții a unei lecții (cu stare și buton de declarare); reutilizată în pagina lecției și în paginile de teme
  function renderDefs(l, container, hide, onChange) {
    // butonul apăsat se redesenează: focusul rămâne pe cel nou, nu se pierde
    const redraw = n => { renderDefs(l, container, hide, onChange); if (n >= 0) container.querySelectorAll('.chk')[n].focus({ preventScroll: true }); };
    container.replaceChildren(...(l.theory || []).map((t, i) => {
      const k = nKey(l, i);
      const st = notionState(l, i);
      const declarata = !!S.notions[k];
      const chk = h('button', { class: 'chk' + (declarata ? ' on' : ''), title: 'O noțiune e „înțeleasă" când o declari tu ȘI ai trecut testele ei.', onclick: e => {
        e.stopPropagation();
        schimba(() => {
          if (declarata) delete S.notions[k]; else S.notions[k] = true;
          const x = lessonNotions(l); if (x.done === x.total) S.studied[l.id] = true;
        });
        if (!declarata) window.FUN && FUN.declared();
        onChange && onChange(); redraw(document.activeElement === chk ? i : -1);
      } }, declarata ? '✓ Declarată înțeleasă' : 'Declar că am înțeles');
      const corp = h('div', { class: 'body', 'aria-hidden': hide ? 'true' : null },
        h('p', {}, rich(t.textM || t.text)),
        (t.examples || []).length > 0 && h('div', { class: 'ex' }, exList(t, 'Exemple: ')),
        worked(t));
      // definiția acoperită se descoperă cu mouse-ul (oriunde pe carte) sau din tastatură (butonul)
      const arata = hide && h('button', { class: 'btn ghost', style: 'font-size:14px;padding:5px 12px;margin-top:8px', 'aria-expanded': 'false' }, '👁 Arată definiția');
      const d = h('div', { class: 'def' + (t.important ? ' imp' : '') + (hide ? ' hidden' : '') },
        h('div', { class: 'kind' }, h('span', { class: 'st st-' + st }, STATE_LABEL[st]), ' ' + (t.important ? T.important : '') + (KIND[t.kind] || t.kind || '') + (t.derived ? T.dinExercitii : '')),
        h('h3', {}, rich(t.term)),
        figure(t),
        corp, arata, chk);
      d.onclick = () => {
        if (!hide) return;
        const ascuns = d.classList.toggle('hidden');
        corp.setAttribute('aria-hidden', String(ascuns)); arata.setAttribute('aria-expanded', String(!ascuns));
        arata.textContent = ascuns ? '👁 Arată definiția' : '🙈 Ascunde definiția';
      };
      return d;
    }));
  }

  function theoryTab(l, body) {
    const th = l.theory || [];
    if (!th.length) { body.append(h('p', { class: 'muted' }, T.teorieGoala)); return; }
    let hide = false;
    const list = h('div');
    const counter = h('span', { class: 'badge score' });
    let invatata;
    const mark = h('button', { class: 'btn', onclick: () => { schimba(() => { S.studied[l.id] = !invatata; }); upd(); } });
    // și butonul lecției: ultima noțiune declarată marchează singură lecția ca învățată
    const upd = () => {
      const x = lessonNotions(l); counter.textContent = `${x.done}/${x.total} noțiuni înțelese`;
      invatata = !!S.studied[l.id]; mark.textContent = invatata ? '✓ Marcată ca învățată' : 'Marchează ca învățată';
    };
    const draw = () => renderDefs(l, list, hide, upd);
    const tog = h('button', { class: 'btn ghost', onclick: () => { hide = !hide; tog.textContent = hide ? '👁 Arată definițiile' : '🙈 Acoperă definițiile (autotest)'; draw(); } }, '🙈 Acoperă definițiile (autotest)');
    upd();
    if (cfg.legenda && th.some(t => t.textM || t.examplesM)) body.append(cfg.legenda({ h, rich }));
    body.append(h('div', { class: 'row' }, tog, mark, counter), list,
      h('p', { class: 'muted' }, 'Sfat: acoperă definițiile și încearcă să le spui din memorie; apasă pe o carte pentru a o descoperi.'));
    draw();
  }

  function cardsTab(l, body) {
    const cards = l.flashcards && l.flashcards.length ? l.flashcards : (l.theory || []).map(t => ({ front: t.term, back: t.text }));
    if (!cards.length) { body.append(h('p', { class: 'muted' }, 'Nu există flashcarduri pentru această lecție.')); return; }
    cardsPlayer(cards.map((c, i) => ({ key: l.id + '#' + i, front: c.frontM || c.front, back: c.backM || c.back })), body);
  }

  // player de flashcarduri pe o listă oarecare: [{key, front, back}]
  function cardsPlayer(cards, body) {
    let order = shuffle(cards.map((_, i) => i)), pos = 0;
    const kk = i => cards[i].key;
    const area = h('div');
    const draw = () => {
      const aveaFocus = area.contains(document.activeElement);
      deseneaza();
      if (aveaFocus) area.querySelector('.flash, .btn').focus({ preventScroll: true });
    };
    const deseneaza = () => {
      if (pos >= order.length) {
        const kn = cards.filter((_, i) => S.known[kk(i)]).length;
        area.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'big' }, `${kn}/${cards.length}`), h('p', {}, 'carduri marcate „Știu" (declarație, nu dovadă)'),
          h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { order = shuffle(cards.map((_, i) => i)); pos = 0; draw(); } }, 'Reia toate'),
            h('button', { class: 'btn ghost', onclick: () => { order = shuffle(cards.map((_, i) => i).filter(i => !S.known[kk(i)])); pos = 0; if (!order.length) order = shuffle(cards.map((_, i) => i)); draw(); } }, 'Doar cele nesigure'))));
        return;
      }
      const i = order[pos], c = cards[i];
      const fata = h('div', { class: 'f' }, rich(c.front)), spate = h('div', { class: 'b', 'aria-hidden': 'true' }, rich(c.back));
      const intoarce = () => { const peSpate = f.classList.toggle('flip'); fata.setAttribute('aria-hidden', peSpate); spate.setAttribute('aria-hidden', !peSpate); };
      const f = h('div', { class: 'flash', tabindex: '0', role: 'button', onclick: intoarce,
        onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); intoarce(); } } }, h('div', { class: 'in' }, fata, spate));
      area.replaceChildren(
        h('div', { class: 'prog' }, h('i', { style: `width:${100 * pos / order.length}%` })),
        h('div', { class: 'muted' }, `Card ${pos + 1} din ${order.length} · apasă pe card pentru a vedea răspunsul`), f,
        h('div', { class: 'muted', style: 'font-size:12px' }, '„Știu" te ajută doar să-ți urmărești cardurile. Înțelegerea unei noțiuni o dovedești din fila „Exersează".'),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => { schimba(() => { S.known[kk(i)] = true; }); pos++; draw(); } }, '✓ Știu'),
          h('button', { class: 'btn ghost', onclick: () => { schimba(() => { delete S.known[kk(i)]; }); pos++; draw(); } }, '✗ Mai repet')));
    };
    body.append(area); draw();
  }

  // ---------- motor de exerciții ----------
  let intai = null; // { l, i }: robotelul a cerut exerciții despre o noțiune; întrebările despre ea vin primele, o singură dată
  function quizTab(l, body) {
    const items = (l.quiz || []).map((q, i) => Object.assign({ key: l.id + '#' + i, lessonId: l.id, sec: sectiune(l) }, q));
    if (!items.length) { body.append(h('p', { class: 'muted' }, 'Nu există exerciții pentru această lecție.')); return; }
    const nr = intai && intai.l === l.id ? intai.i : null, ceruta = nr == null ? null : q => (q.n || []).includes(nr), amestecate = shuffle(items); intai = null;
    const vechi = dinTrecut(l, 3), set = ceruta ? [...amestecate.filter(ceruta), ...amestecate.filter(q => !ceruta(q))] : amestecate;
    if (vechi.length) body.append(h('p', { class: 'muted' }, 'La sfârșit: ' + (vechi.length === 1 ? 'o întrebare' : vechi.length + ' întrebări') + ' din lecțiile trecute, ca să nu se uite. Nu intră în scorul lecției.'));
    runQuiz(body, [...set, ...vechi], r => schimba(() => { if (S.best[l.id] == null || r.pct > S.best[l.id]) S.best[l.id] = r.pct; if (r.pct >= 70) S.studied[l.id] = true; }));
  }

  /* Întrebări vechi, după cele ale lecției: întâi cele greșite cândva, apoi cele știute; doar din lecții la care s-a răspuns deja,
     câte una din fiecare lecție. trecut: nu intră în scorul lecției. */
  function dinTrecut(l, n) {
    const alese = [];
    for (const ale of [S.wrong, S.ok]) for (const x of shuffle(allLessons())) {
      if (x.id === l.id || alese.length >= n || alese.some(q => q.lessonId === x.id)) continue;
      const q = shuffle((x.quiz || []).map((q, i) => Object.assign({ key: x.id + '#' + i, lessonId: x.id, sec: sectiune(x), trecut: x.title }, q))).find(q => ale[q.key]);
      if (q) alese.push(q);
    }
    return shuffle(alese);
  }

  // noțiunile care sunt acum „de repetat" după întrebările din această sesiune
  function weakNotions(items) {
    const seen = new Set(), out = [];
    items.forEach(q => {
      const l = findLesson(q.lessonId); if (!l) return;
      (q.n || []).forEach(i => {
        const id = l.id + '#' + i;
        if (seen.has(id) || !(l.theory || [])[i] || notionState(l, i) !== 'weak') return;
        seen.add(id); out.push({ l, term: l.theory[i].term });
      });
    });
    return out;
  }

  // playerul comun (shared/exercitii.v1.js); dacă pagina nu l-a încărcat încă, îl aduce acum
  const EX_URL = 'https://talantul-in-negot.github.io/shared/exercitii.v1.js?v=12';
  function cuExercitii(body, fn) {
    if (window.Exercitii) return fn();
    const s = document.createElement('script'); s.src = EX_URL; s.onload = fn;
    s.onerror = () => { s.remove(); body.append(h('p', { class: 'fb bad', role: 'status' }, 'Exercițiile nu s-au putut încărca. Verifică internetul și încearcă din nou.')); };
    document.head.append(s);
  }
  const optEx = extra => Object.assign({ h, rich, plain, shuffle, figura: figure, acelasiRaspuns: cfg.acelasiRaspuns, indiciu: T.indiciu, cap: q => q.trecut ? 'din lecția „' + plain(q.trecut) + '”' : '',
    laRaspuns(q, ok, mod) {
      // exercițiile generate nu intră în greșelile reținute
      if (!q.gen && q.key) schimba(() => { if (ok) { delete S.wrong[q.key]; S.ok[q.key] = true; } else { delete S.ok[q.key]; S.wrong[q.key] = (S.wrong[q.key] || 0) + 1; } });
      if (mod !== 'test') window.FUN && FUN.answer(ok);
    } }, extra);

  // onDone: doar la setul întreg (scorul lecției); dupa: la fiecare final, și după „Reia greșelile” (pagina își reîmprospătează cifrele)
  function runQuiz(body, items, onDone, dupa) {
    const reia = (box, lista, gata) => { box.remove(); runQuiz(body, gata ? [...shuffle(lista.filter(q => !q.trecut)), ...lista.filter(q => q.trecut)] : shuffle(lista), gata, dupa); const q = body.querySelector('.q'); if (q) { q.tabIndex = -1; q.style.outline = 'none'; q.focus({ preventScroll: true }); } };
    cuExercitii(body, () => Exercitii.ruleaza(body, items, optEx({
      laFinal({ missed }, box) {
        // scorul e al lecției; întrebările din lecțiile trecute se spun separat (la „Reia greșelile” se numără toate)
        const ale = items.some(q => !q.trecut) ? items.filter(q => !q.trecut) : items, trecute = items.length - ale.length;
        const total = ale.length, right = ale.filter(q => !missed.includes(q)).length, pct = Math.round(100 * right / total), dinVechi = missed.filter(q => !ale.includes(q)).length;
        onDone && onDone({ pct, right, total });
        dupa && dupa();
        window.FUN && FUN.result(pct);
        const weak = weakNotions(items);
        box.replaceChildren(...[h('div', { class: 'big' }, pct + '%'), h('p', {}, `${right} din ${total} corecte.` + (trecute ? ` Din lecțiile trecute: ${trecute - dinVechi} din ${trecute}.` : '')),
          weak.length > 0 && h('div', { class: 'fb bad' }, h('b', {}, 'Noțiuni de repetat: '), weak.map(w => h('a', { href: `#/l/${w.l.id}/theory`, style: 'margin-right:10px' }, plain(w.term)))),
          weak.length === 0 && missed.length === 0 && !items.some(q => q.gen) && h('div', { class: 'fb ok' }, '✓ Teste trecute. Intră în „Teorie" și apasă „Declar că am înțeles" la noțiunile pe care le-ai înțeles cu adevărat.'),
          h('div', { class: 'row' },
            missed.length > 0 && h('button', { class: 'btn', onclick: () => reia(box, missed, null) }, `Reia greșelile (${missed.length})`),
            h('button', { class: 'btn ghost', onclick: () => reia(box, items, onDone) }, 'Reia tot'))].filter(Boolean));
      },
    })));
  }

  // test cu notă: fără verificare pe parcurs, notă de la 1 la 10 și corectare la final
  const CHEIE_TEST = KEY + ':test'; // testul neterminat, în sessionStorage: „Înapoi” sau un link din meniu nu îl mai șterge
  const testInceput = () => window.Exercitii && Exercitii.inceput ? Exercitii.inceput(CHEIE_TEST) : null;
  function runTest(body, items, dinNou, continua) {
    cuExercitii(body, () => Exercitii.ruleaza(body, items, optEx({ mod: 'test', dinNou, pastreaza: CHEIE_TEST, continua,
      laFinal({ pct }) { window.FUN && FUN.result(pct); } })));
  }

  // ---------- recapitulare pe teme ----------
  const themeList = () => (window.THEMES || []).map(t => Object.assign({}, t, { ls: t.lessons.map(findLesson).filter(Boolean) }));
  function themeStats(t) {
    const c = { total: 0, ok: 0, weak: 0, wait: 0, new: 0, q: 0, cards: 0 };
    t.ls.forEach(l => {
      c.q += (l.quiz || []).length; c.cards += (l.flashcards || []).length;
      (l.theory || []).forEach((_, i) => {
        c.total++; const s = notionState(l, i);
        if (isDone(s)) c.ok++; else if (s === 'weak') c.weak++; else if (s === 'new' || s === 'nt') c.new++; else c.wait++;
      });
    });
    c.pct = c.total ? Math.round(100 * c.ok / c.total) : 0;
    return c;
  }
  function themeQuestions(t, onlyUnproven) {
    const out = [];
    t.ls.forEach(l => (l.quiz || []).forEach((q, qi) => {
      // nedovedită = legată de o noțiune și fără ultimul răspuns corect; declarația elevului e alt pas, nu cere încă o dată exercițiul
      if (onlyUnproven && (!(q.n || []).length || S.ok[l.id + '#' + qi])) return;
      out.push(Object.assign({ key: l.id + '#' + qi, lessonId: l.id, sec: sectiune(l) }, q));
    }));
    return out;
  }

  function topicsPage() {
    render(h('h1', {}, 'Recapitulare pe teme'),
      h('p', { class: 'muted' }, T.temeIntro),
      h('div', { class: 'grid' }, themeList().map(t => {
        const c = themeStats(t);
        return h('a', { class: 'card', href: '#/topic/' + t.id },
          h('div', { style: 'font-size:28px' }, t.icon),
          h('h3', { style: 'margin:.2em 0' }, t.title),
          h('div', { class: 'muted' }, t.blurb),
          h('div', { class: 'muted', style: 'margin-top:8px' }, `${pl(t.ls.length, 'lecție', 'lecții')} · ${c.ok}/${c.total} noțiuni înțelese${c.weak ? ' · ⚠ ' + c.weak + ' de repetat' : ''}`),
          h('div', { class: 'bar' }, h('i', { style: `width:${c.pct}%` })));
      })));
  }

  function topicPage(id) {
    const t = themeList().find(x => x.id === id); if (!t) return topicsPage();
    const stats = h('div', { class: 'card', style: 'margin:14px 0' });
    const practice = h('div');
    const btns = h('div', { class: 'row' });
    const teorie = []; // cum se redesenează definițiile fiecărei lecții
    const reimprospateaza = () => { drawStats(); teorie.forEach(f => f()); };
    const drawStats = () => {
      const c = themeStats(t), all = themeQuestions(t), unp = themeQuestions(t, true);
      stats.replaceChildren(
        h('b', {}, `Noțiuni înțelese: ${c.ok} din ${c.total} (${c.pct}%)`),
        h('div', { class: 'bar' }, h('i', { style: `width:${c.pct}%` })),
        h('div', { class: 'muted', style: 'margin-top:8px' },
          `✓ ${c.ok} înțelese · ⚠ ${c.weak} de repetat · ◐ ${c.wait} în curs / în așteptarea declarației · ○ ${c.new} neexersate`),
        ...(all.length && !unp.length && c.ok < c.total ? [h('div', { class: 'fb ok', style: 'margin-top:8px' }, '✓ Ai răspuns corect la toate întrebările. Mai rămâne să apeși „Declar că am înțeles” la noțiunile de mai jos.')] : []));
      const go = items => { practice.replaceChildren(); runQuiz(practice, shuffle(items).slice(0, items.length), null, reimprospateaza); practice.scrollIntoView({ behavior: window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
      btns.replaceChildren(
        h('button', { class: 'btn', disabled: !all.length, onclick: () => go(shuffle(all).slice(0, 15)) }, '🎲 15 întrebări'),
        h('button', { class: 'btn ghost', disabled: !all.length, onclick: () => go(all) }, `📝 Toate întrebările (${all.length})`),
        h('button', { class: 'btn ghost', disabled: !unp.length, onclick: () => go(unp) }, `🎯 Ce n-am dovedit încă (${unp.length})`),
        h('button', { class: 'btn ghost', disabled: !c.cards, onclick: () => { practice.replaceChildren(); cardsPlayer(t.ls.flatMap(l => (l.flashcards || []).map((f, i) => ({ key: l.id + '#' + i, front: f.frontM || f.front, back: f.backM || f.back }))), practice); } }, `🃏 Flashcarduri (${c.cards})`),
        h('a', { class: 'btn ghost', href: '#/print-topic/' + t.id }, '🖨 Fișe'));
    };
    const defs = t.ls.filter(l => (l.theory || []).length).map(l => {
      const box = h('div');
      const deseneaza = () => renderDefs(l, box, false, drawStats);
      teorie.push(deseneaza); deseneaza();
      return h('details', { class: 'topic-lesson', open: t.ls.length <= 3 ? '' : null },
        h('summary', {}, `${unitOf(l.unitId).unit.number}.L${l.number} · ${l.title} `, h('span', { class: 'muted' }, pl(l.theory.length, 'noțiune', 'noțiuni'))),
        box, h('a', { href: `#/l/${l.id}/theory` }, 'Deschide lecția →'));
    });
    render(h('div', { class: 'crumbs' }, h('a', { href: '#/topics' }, 'Teme'), ' › ' + t.title),
      h('h1', {}, `${t.icon} ${t.title}`), h('p', { class: 'muted' }, t.blurb),
      stats, btns, practice,
      h('h2', {}, 'Lecțiile temei'),
      h('div', {}, t.ls.map(l => h('a', { class: 'lesson-row', href: `#/l/${l.id}/theory` },
        h('span', { class: 'num' }, `${T.abr}${unitOf(l.unitId).unit.number}·L${l.number}`),
        h('span', { class: 't' }, l.title, h('div', { class: 'muted' }, [l.pages, hasPractice(l) ? pl((l.theory || []).length, 'noțiune', 'noțiuni') : T.faraTeorieScurt].filter(Boolean).join(' · ')))))),
      h('h2', {}, 'Teoria temei'),
      defs);
    drawStats();
  }

  function printTopic(id) {
    const t = themeList().find(x => x.id === id); if (!t) return topicsPage();
    const ls = t.ls.filter(l => (l.theory || []).length);
    render(h('div', { class: 'noprint' },
      h('div', { class: 'crumbs' }, h('a', { href: '#/topic/' + id }, '← ' + t.title)),
      h('h1', {}, 'Fișe printabile · ' + t.title),
      h('p', { class: 'muted' }, `${pl(ls.length, 'fișă', 'fișe')}, câte una pe pagină.`),
      h('button', { class: 'btn', onclick: () => window.print() }, '🖨 Tipărește fișele temei')),
      ls.map(l => sheetNode(l, unitOf(l.unitId))));
  }

  // ---------- glosar ----------
  function glossary() {
    const all = [];
    D.units.forEach(u => u.lessons.forEach(l => (l.theory || []).forEach(t => all.push({ t, l, u }))));
    const list = h('div');
    const q = h('input', { class: 'search', 'aria-label': 'Caută în glosar', placeholder: `Caută printre ${pl(all.length, 'noțiune', 'noțiuni')} (termen, definiție, lecție sau temă)…`, type: 'search' });
    const themes = themeList();
    const themesOf = l => themes.filter(t => t.lessons.includes(l.id));
    // „verbul" → „verb", „timpurile" → „timpuril…": taie terminațiile frecvente ca să se găsească și alte forme ale cuvântului
    const stem = w => { for (const suf of ['ului', 'ilor', 'elor', 'ul', 'le', 'ii', 'ei', 'ea', 'a', 'e', 'i']) if (w.endsWith(suf) && w.length - suf.length >= 4) return w.slice(0, -suf.length); return w; };
    const draw = () => {
      const toks = norm(q.value).split(' ').filter(Boolean).map(stem);
      let banner = null, res;
      if (!toks.length) {
        res = all.slice().sort((a, b) => plain(a.t.term).localeCompare(plain(b.t.term), 'ro'));
      } else {
        // potrivire la început de cuvânt („verb" găsește verbul, verbe, verbale, dar nu și ad-verb)
        const hasAll = txt => toks.every(k => (' ' + txt).includes(' ' + k));
        const titleHits = themes.filter(t => hasAll(norm(t.title)));
        const themeHits = titleHits.length ? titleHits : themes.filter(t => hasAll(norm(t.title + ' ' + t.blurb)));
        const inTheme = new Set(themeHits.flatMap(t => t.lessons));
        res = [];
        all.forEach((x, idx) => {
          const term = norm(plain(x.t.term)), text = norm(plain(x.t.text)), lt = norm(x.l.title);
          const sc = (inTheme.has(x.l.id) ? 4 : 0) + (hasAll(term) ? 3 : 0) + (hasAll(lt) ? 2 : 0) + (hasAll(text) ? 1 : 0);
          if (sc > 0) res.push({ ...x, sc, idx });
        });
        res.sort((a, b) => b.sc - a.sc || a.idx - b.idx);
        if (themeHits.length) banner = h('div', { class: 'card', style: 'margin:10px 0' },
          h('b', {}, themeHits.length === 1 ? 'Temă găsită:' : 'Teme găsite:'), ' ',
          themeHits.map(t => h('a', { href: '#/topic/' + t.id, style: 'margin-right:12px;font-weight:600' }, `${t.icon} ${t.title} (recapitulare) →`)));
      }
      list.replaceChildren(...[banner, h('p', { class: 'muted' }, pl(res.length, 'rezultat', 'rezultate') + (res.length > 120 ? ' · se afișează primele 120' : ''))].filter(Boolean), ...res.slice(0, 120).map(x =>
        h('div', { class: 'def' + (x.t.important ? ' imp' : '') },
          h('div', { class: 'kind' }, `${T.abr}${x.u.unit.number} · L${x.l.number} · ${x.l.title}` + (themesOf(x.l).length ? ' · temă: ' + themesOf(x.l).map(t => t.title).join(', ') : '')),
          h('h3', {}, rich(x.t.term)), h('p', {}, rich(x.t.textM || x.t.text)),
          h('a', { href: `#/l/${x.l.id}/theory` }, 'Deschide lecția →'))));
    };
    q.oninput = draw;
    render(h('h1', {}, 'Glosar'), q, list); draw();
  }

  // ---------- recapitulare mixtă ----------
  function review() {
    const pool = allLessons().flatMap(l => (l.quiz || []).map((q, i) => Object.assign({ key: l.id + '#' + i, lessonId: l.id, sec: sectiune(l) }, q)));
    const wrong = pool.filter(q => S.wrong[q.key]);
    const body = h('div');
    const start = items => { body.replaceChildren(); runQuiz(body, shuffle(items).slice(0, 15), null); };
    const test = () => {
      const x = testInceput();
      if (x && x.ans.some(v => v != null) && !confirm('Ai un test început. Îl lași și începi altul?')) return;
      body.replaceChildren(); runTest(body, shuffle(pool).slice(0, 20), test);
    };
    const inceput = testInceput();
    const continua = inceput && h('button', { class: 'btn', onclick: () => { const x = testInceput(); body.replaceChildren(); if (x) runTest(body, x.items, test, x); const q = body.querySelector('.q'); if (q) { q.tabIndex = -1; q.style.outline = 'none'; q.focus({ preventScroll: true }); } } },
      `▶ Continuă testul (întrebarea ${inceput.i + 1} din ${inceput.items.length})`);
    render(h('h1', {}, 'Recapitulare mixtă'),
      h('p', { class: 'muted' }, `Întrebări din toate lecțiile (${pool.length} disponibile). Greșelile tale sunt reținute.`), body);
    body.append(h('div', { class: 'row' }, continua,
      h('button', { class: 'btn' + (inceput ? ' ghost' : ''), onclick: () => start(pool) }, '🎲 15 întrebări aleatorii'),
      h('button', { class: 'btn ghost', disabled: !wrong.length, onclick: () => start(wrong) }, `🔁 Doar greșelile mele (${wrong.length})`),
      h('button', { class: 'btn ghost', disabled: !pool.some(q => S.studied[q.lessonId]), onclick: () => start(pool.filter(q => S.studied[q.lessonId])) }, '✓ Din lecțiile învățate'),
      h('button', { class: 'btn ghost', disabled: pool.length < 5, onclick: test }, '📝 Test cu notă (20 de întrebări)')));
  }

  // ---------- progres ----------
  function stats() {
    const ls = allLessons().filter(hasPractice);
    const done = ls.filter(l => S.studied[l.id]).length;
    const sc = Object.values(S.best);
    const avg = sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : 0;
    const terms = ls.reduce((n, l) => n + (l.theory || []).length, 0);
    render(h('h1', {}, 'Progresul meu'),
      h('div', { class: 'stats' },
        h('div', { class: 'card' }, h('b', {}, `${done}/${ls.length}`), 'lecții învățate'),
        h('div', { class: 'card' }, h('b', {}, avg + '%'), 'scor mediu la exerciții'),
        h('div', { class: 'card' }, h('b', {}, Object.keys(S.known).length), 'flashcarduri marcate «Știu»'),
        h('div', { class: 'card' }, h('b', {}, `${D.units.reduce((a, u) => a + unitNotions(u).done, 0)}/${terms}`), 'noțiuni înțelese'),
        h('div', { class: 'card' }, h('b', {}, Object.keys(S.wrong).length), 'întrebări de reluat')),
      h('h2', {}, T.peGrupe),
      D.units.map(u => { const p = unitProgress(u); return h('div', { class: 'card', style: 'margin:8px 0' }, h('b', {}, `${T.abr}${u.unit.number}. ${u.unit.title}`), h('div', { class: 'muted' }, `${unitNotions(u).done}/${unitNotions(u).total} noțiuni înțelese · ${p.done}/${p.total} lecții învățate`), h('div', { class: 'bar' }, h('i', { style: `width:${unitNotions(u).total ? Math.round(100 * unitNotions(u).done / unitNotions(u).total) : 0}%` }))); }),
      h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => {
        const alte = cfg.resetare || []; // celelalte chei ale materiei (puncte, statistici), dacă le dă
        if (!confirm(alte.length ? 'Ștergi tot progresul: lecții, puncte, insigne și statistici? Nu se poate anula.' : 'Ștergi tot progresul?')) return;
        try { [KEY, ...alte].forEach(k => localStorage.removeItem(k)); sessionStorage.removeItem(CHEIE_TEST); } catch (e) { /* nimic de șters */ }
        location.reload();
      } }, 'Resetează progresul')));
  }

  // ---------- pentru robotel (vezi pasi, exerseaza și indiciu din robotel.v2.js) ----------
  const du = adresa => () => { if (location.hash === adresa) window.dispatchEvent(new Event('hashchange')); else location.hash = adresa; };
  // „Ce fac acum?”: testul neterminat; altfel prima lecție neînvățată de după ultima învățată
  Lectii.pasi = () => {
    const x = testInceput(), ls = allLessons().filter(hasPractice), ultima = ls.reduce((m, l, i) => S.studied[l.id] ? i : m, -1);
    const l = ls.slice(ultima + 1).find(y => !S.studied[y.id]) || ls.find(y => !S.studied[y.id]);
    return [x && { rang: 1, text: 'Ai un test neterminat: ești la întrebarea ' + (x.i + 1) + ' din ' + x.items.length + '.', buton: '▶ Mergi la test', mergi: du('#/review') },
      l && { rang: 4, text: (ultima < 0 ? 'Începe cu lecția „' : 'Următoarea lecție: „') + l.title + '”.', buton: '📘 Deschide lecția', mergi: du('#/l/' + l.id + '/theory') }];
  };
  // exercițiile unei secțiuni din statistici (numele păstrat acolo e tăiat la 60 de semne)
  Lectii.exerseaza = nume => {
    const l = allLessons().find(y => (y.quiz || []).length && (window.Statistici ? Statistici.taie(sectiune(y), 60) : sectiune(y)) === nume);
    return l ? du('#/l/' + l.id + '/quiz') : null;
  };
  // lecțiile cu exerciții, pentru „Întreabă-mă tu” și planul de test (shared/antrenor.v1.js)
  Lectii.seturi = () => D.units.flatMap(u => u.lessons.filter(l => (l.quiz || []).length).map(l => ({
    nume: l.title, cap: T.unit + ' ' + u.unit.number + ' · ' + u.unit.title, lectie: du('#/l/' + l.id + '/theory'), mergi: du('#/l/' + l.id + '/quiz'),
    vazut: !!(S.studied[l.id] || S.best[l.id] != null || l.quiz.some((q, i) => S.ok[l.id + '#' + i] || S.wrong[l.id + '#' + i])),
    intrebari: () => l.quiz.map((q, i) => Object.assign({ key: l.id + '#' + i, lessonId: l.id, sec: sectiune(l) }, q)),
    reguli: () => (l.theory || []).slice().sort((a, b) => !!b.important - !!a.important).slice(0, 3).map(t => ({ titlu: t.termM || t.term, text: t.textM || t.text })) })));
  Lectii.optiuni = () => optEx({});
  // noțiunea de care ține o întrebare
  Lectii.regula = q => {
    const l = findLesson(q.lessonId), t = l && (l.theory || [])[(q.n || [])[0]];
    return t ? { titlu: t.termM || t.term, text: t.textM || t.text, simplu: t.text, loc: 'Regula · ' + sectiune(l) } : null;
  };

  // noțiunea despre care s-a întrebat: „dă-mi un exemplu”, „explică mai simplu”, „dă-mi un exercițiu” (vazute = câte exemple arată deja cardul)
  // toate noțiunile, cu numele și explicația lor (robotelul: „diferența dintre … și …”)
  Lectii.notiuni = () => D.units.flatMap(u => u.lessons.flatMap(l => (l.theory || []).map(t => ({ nume: plain(t.term), text: t.text }))));
  Lectii.tema = (t, l, vazute) => {
    const i = (l.theory || []).indexOf(t), are = (l.quiz || []).length, ale = x => x.examplesM || x.examples || [];
    // fără exemple proprii: ale unei noțiuni din aceeași lecție care vorbește despre ea („Verbul” → „Verbe predicative”)
    const rad = Robotel.stem(norm(plain(t.term)).split(' ')[0]).slice(0, 7), vecina = ale(t).length || rad.length < 4 ? null : l.theory.find(x => x !== t && ale(x).length && (' ' + norm(plain(x.term))).includes(' ' + rad));
    return { nume: plain(t.term), text: t.text, exemple: ale(t).length ? ale(t) : vecina ? ale(vecina).map(text => ({ nume: plain(vecina.term), text })) : [], vazute: vazute || 0,
      // altfel, o singură întrebare rezolvată (nu mai multe: sunt chiar exercițiile lecției)
      rezolvate: ale(t).length || vecina ? [] : (l.quiz || []).filter(q => (q.n || []).includes(i) && (q.type === 'mcq' || q.type === 'fill') && /\d|„/.test(q.q)).slice(0, 1),
      exercitiu: are ? { buton: '✏️ Începe exercițiile', mergi: () => { intai = { l: l.id, i }; du('#/l/' + l.id + '/quiz')(); } } : null };
  };

  // ce primesc paginile proprii ale materiei (cfg.rute, cfg.butoaneAcasa)
  const X = { h, rich, plain, render, runQuiz, norm, S, save, schimba, D };
  deschidePagina();
  }
})();
