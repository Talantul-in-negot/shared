/* Exercitii v1 — playerul comun de exerciții al aplicațiilor Talantul în negoț.
 *
 * Formatul întrebării (același în toate aplicațiile):
 *   { type: 'mcq', q, options: [...], answer: indexul variantei corecte }
 *   { type: 'tf', q, answer: true | false }
 *   { type: 'fill', q, answers: [răspunsuri acceptate], show?: 'ce se afișează ca răspuns', hint? }
 *   { type: 'match', q, pairs: [[stânga, dreapta], ...] }
 *   { type: 'classify', q, categories: [...], items: [{ t: text, c: indexul categoriei }] }
 *   { type: 'card', q, a: răspunsul, arata?: () => nod }  întrebare deschisă: vezi răspunsul, apoi spui singur dacă l-ai știut
 * Opțional: why (explicația), versiunile marcate qM, optionsM, whyM, leftM, itemsM, plus orice câmp propriu
 * al aplicației (key, gen, figure …), care trece neatins.
 *
 * Două moduri:
 *   Exercitii.ruleaza(container, intrebari, { mod: 'exersare' })  verificare după fiecare răspuns, scor la final
 *   Exercitii.ruleaza(container, intrebari, { mod: 'test' })      fără verificare, Înapoi/Înainte, notă 1–10 și corectare
 *   Exercitii.intrebare(q, optiuni, (ok, valoare) => …)          o singură întrebare (pentru exersarea fără sfârșit)
 *
 * Opțiuni (toate opționale): h, rich(text), plain(text), shuffle(lista), acelasiRaspuns(scris, corect, q),
 *   indiciu (textul de sub câmpul de completare), figura(q), laRaspuns(q, ok, mod), laFinal(rezultat, cutie),
 *   dinNou() (butonul „Test nou”; la exersare „Exerciții noi”), cap(q) (text mic lângă „Întrebarea 3 din 10”), pastreaza: 'cheie' (testul neterminat rămâne în fila aceasta, și după reîncărcare), texte: { … } (vezi TEXTE).
 *   minute (testul are ceas: la sfârșitul timpului se corectează singur, cu ce s-a răspuns; timpul curge și cu fila închisă; rezultat.expirat = true).
 * Testul păstrat: Exercitii.inceput(cheie) → { items, i, … } sau null; se continuă cu ruleaza(container, inceput.items, { mod: 'test', pastreaza: cheie, continua: inceput }).
 * Evenimente pe document (pentru recompense, statistici): 'exercitii:raspuns' { q, ok, mod, sol (răspunsul corect, text), dat (răspunsul dat, text), val (răspunsul dat, ca în player) } și
 *   'exercitii:final' { right, total, pct, nota, mod }. */
(function () {
  const TEXTE = {
    corect: '✓ Corect!', gresit: '✗ Nu chiar.', raspuns: ' Răspuns: ', verifica: 'Verifică', alege: '— alege —',
    scrie: 'Scrie răspunsul…', arataRaspuns: 'Arată răspunsul', stiut: 'L-am știut', nestiut: 'Încă nu', deRepetat: 'În regulă, îl mai repetăm.', adevarat: 'Adevărat', fals: 'Fals', intrebarea: (i, n) => `Întrebarea ${i} din ${n}`,
    urmatoarea: 'Următoarea →', rezultat: 'Vezi rezultatul', inapoi: '← Înapoi', inainte: 'Înainte →', termina: '✓ Termină testul',
    goale: n => `Ai ${n} ${n === 1 ? 'întrebare' : 'întrebări'} fără răspuns. Termini oricum?`,
    testNou: '↺ Test nou', runda: 'Exerciții noi ➜', reia: n => `🔁 Mai încearcă greșelile (${n})`, corectare: 'Corectare', taRaspuns: 'Răspunsul tău: ', corectul: 'Corect: ',
    mesaj: nota => nota >= 9.5 ? '🏆 Excelent!' : nota >= 8 ? '👏 Foarte bine!' : nota >= 6 ? '🙂 Bine, mai exersează puțin.' : '💪 Mai citește teoria și reia exercițiile.',
  };

  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // răspuns numeric: se compară ca număr („-3” ≠ „3”, „2,5” ≠ „25”, „2,5” = „2.5”); norm() ar șterge semnul și virgula
  const numar = s => { const t = String(s).trim().replace(/\s+/g, '').replace(/[−–]/g, '-').replace(',', '.'); return /^[-+]?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null; };
  // răspunsul elevului: „1.000” = o mie, „12.500,5” la fel; dar dacă se cere un număr cu zecimale, „2.125” e 2,125 (punctul de pe tastatura telefonului)
  const MII = /^[-+]?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/;
  const scris = (s, y) => { const t = String(s).trim().replace(/\s+/g, '').replace(/[−–]/g, '-'); return MII.test(t) && (y === null || Number.isInteger(y) || /,|\..*\./.test(t)) ? numar(t.replace(/\./g, '')) : numar(s); };
  const egal = (a, v) => { // a = răspunsul acceptat, v = ce a scris elevul
    const x = numar(a), y = scris(v, x); if (x !== null && y !== null) return x === y;
    const sim = s => (String(s).match(/[-+*\/=^<>−–]/g) || []).join('').replace(/[−–]/g, '-'); // „1/2” ≠ „12”, „x-1” ≠ „x1”: simbolurile contează când e vorba de calcule
    return norm(a) === norm(v) && (!/\d/.test(a) || sim(a) === sim(v)); };
  const gol = v => v == null || v === '' || (Array.isArray(v) && v.every(x => x === '' || x == null));
  // nota de la 1 la 10, cu două zecimale
  const nota = (right, total) => total ? Math.round((1 + 9 * right / total) * 100) / 100 : 1;

  // ---------- ce e corect, independent de pagină (testabil în node) ----------
  const CORECT = {
    mcq: (q, v) => v === q.answer,
    tf: (q, v) => v === q.answer,
    fill: (q, v, same) => !gol(v) && q.answers.some(a => same ? same(v, a, q) : egal(a, v)),
    match: (q, v) => Array.isArray(v) && q.pairs.every((p, k) => v[k] === p[1]),
    classify: (q, v) => Array.isArray(v) && q.items.every((it, k) => v[k] !== '' && v[k] != null && +v[k] === it.c),
    card: (q, v) => v === true,
  };
  const corect = (q, v, same) => !gol(v) && (CORECT[q.type] || CORECT.mcq)(q, v, same);
  // răspunsul corect, ca text
  const solutie = (q, T = TEXTE) => ({
    mcq: () => q.options[q.answer], tf: () => q.answer ? T.adevarat : T.fals, fill: () => q.show || q.answers[0],
    card: () => q.a,
    match: () => q.pairs.map(p => p[0] + ' → ' + p[1]).join('; '),
    classify: () => q.items.map(it => it.t + ' → ' + q.categories[it.c]).join('; '),
  }[q.type] || (() => q.options[q.answer]))();
  // răspunsul dat, ca text (pentru corectarea testului)
  const textRaspuns = (q, v, T = TEXTE) => gol(v) ? '—' : ({
    mcq: () => q.options[v], tf: () => v ? T.adevarat : T.fals, fill: () => String(v),
    card: () => v ? T.stiut : T.nestiut,
    match: () => q.pairs.map((p, k) => p[0] + ' → ' + (v[k] || '—')).join('; '),
    classify: () => q.items.map((it, k) => it.t + ' → ' + (v[k] === '' || v[k] == null ? '—' : q.categories[+v[k]])).join('; '),
  }[q.type] || (() => q.options[v]))();

  if (typeof document === 'undefined') { // în node: doar logica, pentru teste
    module.exports = { v: 1, corect, solutie, textRaspuns, nota, norm, TEXTE };
    return;
  }

  const hh = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (k.startsWith('on')) e[k] = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
    }
    const add = c => { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(add); else e.append(c instanceof Node ? c : String(c)); };
    kids.forEach(add);
    return e;
  };
  const context = o => {
    const T = Object.assign({}, TEXTE, o.texte || {});
    const h = o.h || hh;
    return Object.assign({ h, T, rich: s => document.createTextNode(String(s)), plain: s => String(s), shuffle, figura: () => null }, o, { h, T });
  };

  // la redesenare, butonul apăsat dispare; tastatura și cititorul de ecran continuă de la întrebarea (sau rezultatul) nou.
  // Doar dacă focusul era în exercițiu: altfel nu îl mutăm din altă parte.
  function cuFocus(box, deseneaza) {
    const era = box.contains(document.activeElement);
    deseneaza();
    if (!era || box.contains(document.activeElement)) return;
    const t = box.querySelector('.q, h2, .big'); if (!t) return;
    t.tabIndex = -1; t.style.outline = 'none'; t.focus({ preventScroll: true });
  }
  // la test, varianta aleasă: clasa pentru ochi, aria-pressed pentru cititorul de ecran
  const marcheaza = (btns, aleasa) => btns.forEach((b, n) => { b.classList.toggle('sel', aleasa(n)); b.setAttribute('aria-pressed', String(aleasa(n))); });

  // ---------- cum arată fiecare tip; ui() întoarce arata(valoare), care colorează după verificare ----------
  // alege(v) se cheamă când elevul își dă răspunsul; la test, de fiecare dată când îl schimbă
  const UI = {
    mcq(q, holder, c, alege, test, v0) {
      const order = c.shuffle(q.options.map((o, k) => k));
      const btns = order.map(k => c.h('button', { class: 'opt', onclick: () => { if (test) marcheaza(btns, n => order[n] === k); alege(k); } }, c.rich((q.optionsM || q.options)[k])));
      if (test) marcheaza(btns, n => order[n] === v0);
      holder.append(...btns);
      return v => { btns.forEach((b, n) => { b.disabled = true; if (order[n] === q.answer) b.classList.add('ok'); }); if (v !== q.answer) btns[order.indexOf(v)].classList.add('bad'); };
    },
    tf(q, holder, c, alege, test, v0) {
      const mk = (val, txt) => c.h('button', { class: 'opt', onclick: () => { if (test) marcheaza(bs, n => bs[n] === b0(val)); alege(val); } }, txt);
      const bs = [mk(true, c.T.adevarat), mk(false, c.T.fals)];
      const b0 = v => bs[v ? 0 : 1];
      if (test) marcheaza(bs, n => v0 != null && bs[n] === b0(v0));
      holder.append(...bs);
      return v => { bs.forEach(b => b.disabled = true); const ok = v === q.answer; b0(v).classList.add(ok ? 'ok' : 'bad'); if (!ok) b0(q.answer).classList.add('ok'); };
    },
    card(q, holder, c, alege) {
      const da = [[true, c.T.stiut], [false, c.T.nestiut]].map(([v, t]) => c.h('button', { type: 'button', class: 'btn', onclick: () => alege(v) }, t));
      const arata = c.h('button', { type: 'button', class: 'btn', onclick: () => { arata.replaceWith(c.h('div', { class: 'ex-card' }, q.arata ? q.arata() : c.rich(q.a)), c.h('div', { class: 'row' }, da)); da[0].focus({ preventScroll: true }); } }, c.T.arataRaspuns);
      holder.append(arata);
      return () => da.forEach(b => { b.disabled = true; });
    },
    fill(q, holder, c, alege, test, v0) {
      const inp = c.h('input', { class: 'txt', placeholder: c.T.scrie, 'aria-label': c.T.scrie, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
      const ajutor = q.hint || c.indiciu ? c.h('div', { class: 'muted' }, q.hint || c.indiciu) : ''; // append(undefined) ar scrie chiar „undefined”
      if (test) {
        if (v0 != null) inp.value = v0;
        inp.oninput = () => alege(inp.value.trim() ? inp.value : null);
        holder.append(inp, ajutor);
      } else {
        const go = () => { if (inp.value.trim()) alege(inp.value); };
        var btn = c.h('button', { class: 'btn', onclick: go }, c.T.verifica);
        inp.onkeydown = e => { if (e.key === 'Enter') go(); };
        holder.append(c.h('div', { class: 'row' }, inp, btn), ajutor);
      }
      setTimeout(() => inp.focus(), 50);
      return () => { inp.disabled = true; btn.disabled = true; };
    },
    match(q, holder, c, alege, test, v0) {
      const rights = c.shuffle(q.pairs.map(p => p[1]));
      const sels = q.pairs.map(p => c.h('select', { 'aria-label': 'Perechea pentru: ' + c.plain(p[0]) }, c.h('option', { value: '' }, c.T.alege), rights.map(r => c.h('option', { value: r }, c.plain(r)))));
      q.pairs.forEach((p, k) => holder.append(c.h('div', { class: 'pairrow' }, c.h('b', {}, c.rich(q.leftM ? q.leftM[k] : p[0])), sels[k])));
      return selecturi(q, holder, c, alege, test, v0, sels, (s, k) => s.value === q.pairs[k][1]);
    },
    classify(q, holder, c, alege, test, v0) {
      const sels = q.items.map(it => c.h('select', { 'aria-label': 'Grupa pentru: ' + c.plain(it.t) }, c.h('option', { value: '' }, c.T.alege), q.categories.map((x, k) => c.h('option', { value: k }, c.plain(x)))));
      q.items.forEach((it, k) => holder.append(c.h('div', { class: 'pairrow' }, c.h('b', {}, c.rich(q.itemsM ? q.itemsM[k] : it.t)), sels[k])));
      return selecturi(q, holder, c, alege, test, v0, sels, (s, k) => +s.value === q.items[k].c);
    },
  };
  // potrivirea și clasificarea: liste derulante, apoi „Verifică” (la test, fiecare schimbare e reținută)
  function selecturi(q, holder, c, alege, test, v0, sels, bun) {
    const val = () => sels.map(s => s.value);
    if (test) {
      if (v0) sels.forEach((s, k) => s.value = v0[k]);
      sels.forEach(s => s.onchange = () => alege(gol(val()) ? null : val()));
      return () => {};
    }
    const btn = c.h('button', { class: 'btn', onclick: () => { if (!sels.some(s => s.value === '')) alege(val()); } }, c.T.verifica);
    holder.append(btn);
    return () => { sels.forEach((s, k) => { const g = bun(s, k); s.disabled = true; s.style.borderColor = g ? 'var(--ok)' : 'var(--bad)'; }); btn.disabled = true; };
  }

  const anunta = (nume, detail) => document.dispatchEvent(new CustomEvent('exercitii:' + nume, { detail }));

  // o întrebare de exersare: textul, figura, variantele și locul pentru verificare; dupa(ok, v) la răspuns
  function intrebare(q, o, dupa) {
    const c = o && o.T ? o : context(o || {});
    const fb = c.h('div', { role: 'status' }), holder = c.h('div');
    let gata = false;
    const arata = (UI[q.type] || UI.mcq)(q, holder, c, v => {
      if (gata) return; gata = true;
      const ok = corect(q, v, c.acelasiRaspuns);
      arata(v);
      dupa && dupa(ok, v);
      c.laRaspuns && c.laRaspuns(q, ok, 'exersare');
      anunta('raspuns', { q, ok, mod: 'exersare', sol: solutie(q, c.T), dat: textRaspuns(q, v, c.T), val: v });
      const sol = solutie(q, c.T);
      fb.className = 'fb ' + (ok ? 'ok' : 'bad');
      fb.replaceChildren(...[q.type === 'card' ? (ok ? c.T.corect : c.T.deRepetat) : ok ? c.T.corect : c.T.gresit + (sol ? c.T.raspuns : ''), !ok && sol && q.type !== 'card' ? c.rich(sol) : null, q.why ? c.h('small', {}, c.rich(q.whyM || q.why)) : null].filter(Boolean));
      c.dupaFb && c.dupaFb(ok);
    }, false);
    const nod = c.h('div', { class: 'q' }, c.rich(q.qM || q.q));
    anunta('intrebare', { q, mod: 'exersare', nod }); // robotelul știe la ce lucrează elevul („Dă-mi un indiciu”)
    return [nod, ...[c.figura(q)].filter(Boolean), holder, fb];
  }

  function ruleaza(body, items, optiuni) {
    const c = context(optiuni || {});
    const box = c.h('div', { class: 'card' });
    body.append(box);
    (c.mod === 'test' ? test : exersare)(box, items, c);
    return box;
  }

  // „Mai încearcă greșelile”: aceleași întrebări, pe loc, cu verificare după fiecare; se poate relua până nu mai rămâne niciuna
  function butonReia(box, missed, c) {
    return missed.length ? c.h('button', { class: 'btn', onclick: () => cuFocus(box, () => { exersare(box, shuffle(missed), Object.assign({}, c, { mod: 'exersare', laFinal: null, pastreaza: null })); box.scrollIntoView && box.scrollIntoView({ block: 'nearest' }); }) }, c.T.reia(missed.length)) : null;
  }
  function exersare(box, items, c) {
    let i = 0, right = 0; const missed = [];
    const step = () => cuFocus(box, pas);
    function pas() {
      if (i >= items.length) {
        const r = { pct: Math.round(100 * right / items.length), right, total: items.length, missed, items, mod: 'exersare' };
        anunta('final', { right, total: r.total, pct: r.pct, nota: nota(right, r.total), mod: 'exersare' });
        if (c.laFinal) c.laFinal(r, box);
        else box.replaceChildren(c.h('div', { class: 'big' }, r.pct + '%'), c.h('p', {}, `${right} din ${items.length} corecte.`), c.h('div', { class: 'row' }, butonReia(box, missed, c), c.dinNou && c.h('button', { class: 'btn' + (missed.length ? ' ghost' : ''), onclick: c.dinNou }, c.T.runda)));
        return;
      }
      const q = items[i];
      const nextBtn = c.h('button', { class: 'btn', style: 'display:none', onclick: () => { i++; step(); } }, i === items.length - 1 ? c.T.rezultat : c.T.urmatoarea);
      // numărătoarea înaintea reacțiilor aplicației (laRaspuns), butonul după afișarea verificării
      const noduri = intrebare(q, Object.assign({}, c, { dupaFb: () => { nextBtn.style.display = ''; } }), ok => { if (ok) right++; else missed.push(q); });
      box.replaceChildren(
        c.h('div', { class: 'prog' }, c.h('i', { style: `width:${100 * i / items.length}%` })),
        c.h('div', { class: 'muted' }, c.T.intrebarea(i + 1, items.length), c.cap && c.cap(q) ? ' · ' + c.cap(q) : ''),
        ...noduri, c.h('div', { class: 'row' }, nextBtn));
    }
    step();
  }

  // testul neterminat, în sessionStorage: ține cât fila; fără stocare, testul merge ca înainte
  const uita = cheie => { try { sessionStorage.removeItem(cheie); } catch (e) { /* nimic */ } };
  function inceput(cheie) {
    try {
      const x = JSON.parse(sessionStorage.getItem(cheie)), n = x.items.length;
      return n && x.items.every(q => q && q.q) && x.ans.length === n && x.ordine.length === n && x.i >= 0 && x.i < n ? x : null;
    } catch (e) { return null; }
  }

  function test(box, items, c) {
    const de = c.continua || {};
    const ans = de.ans || new Array(items.length).fill(null);
    const ordine = de.ordine || new Array(items.length).fill(null); // cum au fost amestecate variantele fiecărei întrebări: la întoarcere rămân la fel
    let i = de.i || 0, gata = false;
    const pana = de.pana || (c.minute ? Date.now() + c.minute * 6e4 : 0), ceas = pana ? c.h('div', { class: 'ex-ceas', role: 'timer' }) : null;
    const tic = () => { const s = Math.max(0, Math.ceil((pana - Date.now()) / 1000)); ceas.textContent = '⏱ Mai ai ' + (s > 60 ? Math.ceil(s / 60) + ' min' : s + ' s'); ceas.classList.toggle('ex-grabit', s <= 300); };
    const tine = () => { if (c.pastreaza) try { sessionStorage.setItem(c.pastreaza, JSON.stringify(Object.assign({ items, ans, ordine, i }, pana ? { pana } : {}))); } catch (e) { /* fără stocare */ } };
    const lista = Object.assign({}, c, { shuffle: a => { const o = ordine[i] || (ordine[i] = c.shuffle(a.map((_, k) => k))); return o.map(k => a[k]); } });
    const show = () => cuFocus(box, arata);
    stil();
    function arata() {
      const q = items[i], holder = c.h('div');
      (UI[q.type] || UI.mcq)(q, holder, lista, v => { ans[i] = v; tine(); }, true, ans[i]);
      tine();
      const last = i === items.length - 1, nod = c.h('div', { class: 'q' }, c.rich(q.qM || q.q));
      anunta('intrebare', { q, mod: 'test', nod }); // la test robotelul nu dă indicii
      box.replaceChildren(...[ceas].filter(Boolean),
        c.h('div', { class: 'muted' }, c.T.intrebarea(i + 1, items.length)),
        c.h('div', { class: 'prog' }, c.h('i', { style: `width:${100 * i / items.length}%` })),
        nod, ...[c.figura(q)].filter(Boolean), holder,
        c.h('div', { class: 'row', style: 'margin-top:12px' },
          c.h('button', { class: 'btn ghost', disabled: i === 0, onclick: () => { i--; show(); } }, c.T.inapoi),
          last ? c.h('button', { class: 'btn', onclick: end }, c.T.termina) : c.h('button', { class: 'btn', onclick: () => { i++; show(); } }, c.T.inainte)));
    }
    function end() {
      const goale = ans.filter(gol).length;
      if (goale && !confirm(c.T.goale(goale))) return;
      incheie(false);
    }
    function incheie(expirat) {
      if (gata) return; gata = true;
      cuFocus(box, () => corectare(expirat));
      box.scrollIntoView && box.scrollIntoView({ block: 'start' });
    }
    function corectare(expirat) {
      if (c.pastreaza) uita(c.pastreaza);
      const oks = items.map((q, k) => corect(q, ans[k], c.acelasiRaspuns));
      items.forEach((q, k) => { c.laRaspuns && c.laRaspuns(q, oks[k], 'test'); anunta('raspuns', { q, ok: oks[k], mod: 'test', sol: solutie(q, c.T), dat: textRaspuns(q, ans[k], c.T), val: ans[k] }); });
      const right = oks.filter(Boolean).length, n = nota(right, items.length);
      const r = { pct: Math.round(100 * right / items.length), right, total: items.length, nota: n, items, mod: 'test', missed: items.filter((q, k) => !oks[k]) };
      if (expirat) r.expirat = true;
      anunta('final', { right, total: r.total, pct: r.pct, nota: n, mod: 'test' });
      box.replaceChildren(...[
        c.h('h2', {}, 'Rezultat'),
        expirat && c.h('p', {}, 'Timpul s-a terminat. Am corectat ce ai apucat să răspunzi.'),
        c.h('div', { class: 'big' }, `${right} / ${items.length} · nota ${n.toFixed(2)}`),
        c.h('p', {}, c.T.mesaj(n)),
        (c.dinNou || r.missed.length) && c.h('div', { class: 'row' }, butonReia(box, r.missed, c), c.dinNou && c.h('button', { class: 'btn' + (r.missed.length ? ' ghost' : ''), onclick: c.dinNou }, c.T.testNou)),
        c.h('h3', {}, c.T.corectare),
        c.h('ol', { class: 'ex-corectare' }, items.map((q, k) => c.h('li', {},
          c.h('div', {}, c.rich(q.qM || q.q)),
          c.h('div', { class: oks[k] ? 'ex-da' : 'ex-nu' }, (oks[k] ? '✓ ' : '✗ ') + c.T.taRaspuns,
            q.type === 'fill' ? textRaspuns(q, ans[k], c.T) : c.rich(textRaspuns(q, ans[k], c.T))), // ce a scris elevul e text, nu HTML
          !oks[k] && c.h('div', {}, c.T.corectul, c.h('b', {}, c.rich(solutie(q, c.T)))),
          q.why && c.h('small', {}, c.rich(q.whyM || q.why))))),
      ].filter(Boolean));
      c.laFinal && c.laFinal(r, box);
    }
    if (pana && Date.now() >= pana) return incheie(true); // continuat după ce a trecut timpul
    show();
    if (!pana) return;
    tic();
    const t = setInterval(() => {
      if (gata || !box.isConnected) return clearInterval(t); // închis: rămâne testul păstrat, cu ora la care se termină
      if (Date.now() >= pana) { clearInterval(t); incheie(true); } else tic();
    }, 1000);
  }

  // stilul corectării testului (o singură dată pe pagină)
  function stil() {
    if (document.getElementById('exercitii-stil')) return;
    document.head.append(hh('style', { id: 'exercitii-stil' },
      '.ex-corectare{padding-left:22px}.ex-corectare li{margin:10px 0}.ex-corectare small{display:block;opacity:.8;margin-top:2px}' +
      '.ex-ceas{font-weight:700;margin:0 0 4px;font-variant-numeric:tabular-nums}.ex-ceas.ex-grabit{color:#c92a2a}[data-theme=dark] .ex-ceas.ex-grabit{color:#ffa8a8}' +
      '.ex-da{color:#2b8a3e;font-weight:700}.ex-nu{color:#c92a2a;font-weight:700}' +
      '[data-theme=dark] .ex-da{color:#8ce99a}[data-theme=dark] .ex-nu{color:#ffa8a8}'));
  }

  window.Exercitii = { v: 1, ruleaza, inceput, intrebare, corect, solutie, textRaspuns, nota, norm, TEXTE };
})();
