# shared

Cod comun pentru aplicațiile Talantul în negot, publicat la `https://talantul-in-negot.github.io/shared/`.

## Regulă generală: `git pull` înainte de orice modificare

Fiecare care folosește `shared` — om sau sesiune Claude — își face `git pull` în **depozitul aplicației în care lucrează** (și în `shared`, dacă îl atinge) **înainte** de a modifica ceva, și la fel înainte de a face commit sau push.

De ce: aplicațiile încarcă fișierele comune prin parametri `?v=N` din `index.html` (și, la `citim-impreuna`, din `sw.js`). Când `shared` se schimbă, aceste numere cresc în toate aplicațiile. Un commit făcut dintr-o copie veche rescrie `index.html` cu numerele și scripturile vechi și strică în tăcere ce s-a publicat între timp: așa a pierdut `mate` statisticile și robotul comun (a rămas pe `v5`), deși `shared` era la zi.

- Înainte de lucru: `git pull` (sau `git fetch` și `git status -sb`, ca să vezi dacă ești în urmă).
- Înainte de commit: `git pull` din nou; în `index.html` și `sw.js` ține versiunile mai mari, nu pe ale tale.
- Când rescrii `index.html` întreg dintr-un generator sau dintr-o copie, compară mai întâi cu `git diff`: etichetele `<script src=".../shared/...?v=N">` trebuie să rămână cele de pe `main`.
- După push, verifică pe pagina publicată că `?v=` e cel așteptat.

## robotel.v2.js — asistentul (robotelul)

Folosit de `ro`, `romana`, `matematica`, `mate`, `fizica`, `engleza`, `citim-impreuna` și de aplicațiile React `germana`, `interviu` și `pian`. `germana` (PWA) folosește și `Robotel.apropiate` („Voiai să spui…?” pentru greșeli de scriere); căutarea ei în dicționarul german rămâne a ei, iar `runtimeCaching` din `vite.config.ts` îl ține pentru offline. În Node, `require('./robotel.v2.js')` dă același obiect, pentru teste: `node --test tests/cautare.test.js`.

**Robotul 3D** folosește three.js r128 din `shared/vendor/three.r128.min.js` (aceeași amprentă sha512 ca pe cdnjs și npm), încărcat de lângă `robotel.v2.js`. Toate aplicațiile stau pe același site (`talantul-in-negot.github.io`), deci nicio sursă din afară nu rulează în pagini; asta contează pentru `citim-impreuna`, care are conturi și un CSP `script-src 'self'`. Opțiunea `three: 'url'` din `Robotel.init` schimbă adresa, dacă e nevoie. Fără three.js (de ex. offline la prima vizită) apare robotul desenat. Se încarcă după ce pagina e gata (cu economizorul de date al telefonului, numai când elevul deschide robotul), desenează cel mult 30 de cadre pe secundă pe telefon și se oprește după 20 de secunde fără mișcare.

**Motorul comun face:** mascota (butonul cu robotul), fereastra de întrebări, sugestiile, deschiderea și închiderea (inclusiv cu Escape), robotul 3D (three.js) cu reacții, salut și privire spre întrebarea nouă.

**Mărimea literelor.** Butonul „Aa” din fereastră (sau „vreau litere mai mari”) schimbă mărimea și spațierea textului în toate aplicațiile de pe aparat (`Robotel.litere({ m: 0–2, s: 0–1 })`, cheia `talantul-litere`). Se mărește `main`; paginile fără `main` își măresc literele scrise în `rem`.

**Fiecare aplicație păstrează:** ce răspunde robotul (căutarea în lecții, cardurile, întrebările frecvente) și, dacă vrea, propriul HTML și CSS al ferestrei.

### Varianta simplă (fereastra și stilurile implicite) — ca în `ro`

```html
<script src="https://talantul-in-negot.github.io/shared/robotel.v2.js"></script>
<script>
  if (window.Robotel) Robotel.init({
    glosar:   [['termen', 'tab', 'text de căutat pe pagină', 'definiție']],
    faq:      [[/regex/, 'tab', 'răspuns']],
    sugestii: ['Întrebare sugerată'],
    deschide: tab => { /* cum schimbă aplicația fila */ },
    zona:     'main section.active',
    // opțional: baza de cunoștințe în care caută când nu e nimic în glosar / FAQ
    cunostinte: () => [{ tab, kind: 'Teorie', term: 'titlu', text: 'conținut', el: elementul, sub: true }],
  });
</script>
```

Opțional, `sinonime: [['subiect omis', 'subiect neexprimat', 'subiect inclus']]`: grupuri de expresii echivalente; o întrebare cu una dintre ele e căutată și cu celelalte (scrie-le fără diacritice). Când sunt mai multe potriviri în glosar, câștigă cea mai specifică.

Ordinea răspunsului: glosarul (termenul se potrivește după rădăcina cuvintelor, deci „subiectul inclus” găsește „subiect inclus”) → întrebările frecvente → căutarea în baza de cunoștințe, cu „Vezi și”.

### Căutarea comună: `Robotel.cauta(items, întrebare, opțiuni)`

Dă scor fiecărei noțiuni după cuvintele din întrebare, comparate după rădăcină: titlul valorează 4, titlul lecției 2, textul 1, plus 3 dacă se găsesc toate cuvintele. O folosesc toate cele patru aplicații. Opțiuni: `norm`, `stem`, `stop`, `minLen`, `campuri: { t, l, x }` (numele câmpurilor), `bonus(x, toks)` (puncte în plus specifice aplicației: temă, termen exact, subsecțiune). Un cuvânt care lipsește din conținut se corectează singur doar când e aproape sigur o greșeală: prima literă e bună și fie două litere sunt inversate, fie cuvântul e lung (rădăcina de cel puțin 7 litere) și diferă o literă. La cuvintele scurte o literă schimbată dă des alt cuvânt corect („planeta” / „planta”), așa că nu se schimbă; pentru ele rămâne „Voiai să întrebi…?”. Întoarce `{ toks, hits }`, cu cel mai bun rezultat primul. `Robotel.vezisi(hits, n)` alege rezultatele apropiate pentru „Vezi și”.

### Varianta completă (aplicația își păstrează aspectul) — ca în `romana`, `matematica`, `engleza`

```js
Robotel.init({
  stil: false,                          // fără stilurile implicite, aplicația are CSS-ul ei
  panou: `<div class="..."> ... </div>`, // HTML-ul ferestrei; părțile se marchează cu data-rb:
                                        // fata, inchide, sugestii, form, intrebare, raspuns
  mascota: '.mascot',                   // element sau selector; altfel motorul își face butonul
  svg: '<svg>…</svg>',                  // robotul desenat, folosit când nu merge 3D
  clasaSugestie: 'askq', clasa3D: 'bot3d',
  marime: { mic: 72, mare: 116, fata: [46, 52] },
  priveste: { in: '#app', nou: '.q', tinta: null },
  sugestii: () => [...],                // listă sau funcție, apelată la deschidere
  raspunde: (q, R) => ({ noduri: [...], gasit: true }),   // null = tratat, nu afișa nimic
  intrebare: q => nod,                  // bula cu întrebarea
  laDeschidere: R => {}, laInchidere: R => {},
});
```

API: `Robotel.open()`, `close()`, `toggle()`, `ask(q)`, `say(q, noduri)`, `react('happy' | 'worry' | 'sad' | 'ok')`, `lookAt(el)`. Nume vechi păstrate: `window.HELPER`, `window.ROBOTEL`.

### Reguli

- Aplicațiile încarcă motorul cu `robotel.v2.js?v=N`. Când adaugi ceva de care o aplicație are nevoie, crește `N` în aplicațiile respective, ca browserele să nu folosească motorul vechi din cache.
- O modificare în `robotel.v2.js` apare imediat în **toate** aplicațiile. După fiecare modificare, deschide fiecare aplicație și încearcă robotelul.
- O schimbare care nu mai e compatibilă cu aplicațiile existente merge într-un fișier nou (`robotel.v3.js`); aplicațiile trec pe rând.
- `robotel.v1.js` e versiunea veche, nu mai e folosită; rămâne doar ca să nu strice pagini salvate în cache.
- `germana` și `interviu` sunt aplicații React, dar folosesc același motor: îl încarcă din `index.html` și îl pornesc din `src/lib/robotelInit`.

### „Voiai să întrebi…?”

Când nu se găsește nimic, `Robotel.voiaiSa(candidați, întrebare)` (candidați: `[{ label, n }]`, `n` = textul normalizat) întoarce un bloc cu până la 3 butoane cu cele mai apropiate expresii; fără potriviri apropiate nu se arată nimic. Răspunsul implicit îl folosește singur; aplicațiile cu răspuns propriu îl apelează în ramura „nu am găsit”.

### Răspunsul unei aplicații cu logică proprie: `Robotel.compune(o)`

Pentru aplicațiile care își scriu singure răspunsul (`raspunde`): scheletul e comun, cardurile rămân ale aplicației.

```js
raspunde: q => Robotel.compune({
  q, faq: FAQ,                 // FAQ: [{ k: /regex/, … }], se potrivește pe întrebarea normalizată (sau dă `n` dacă ai normalizarea ta)
  hits: search(q),             // rezultatele căutării, cel mai bun primul, cu .sc
  pre: [...], post: [...],     // noduri puse înainte / după rezultate
  prag: 7, nVezi: 3, same: (a, b) => a.term === b.term,
  carduri: { faq: f => nod, hit: (x, mare) => nod, eticheta: (text, fel) => nod, nimic: () => nod },
  cand: () => [{ label, n }],  // pentru „Voiai să întrebi…?”, calculat doar când nu se găsește nimic
}),
```

Ordinea: întrebări frecvente → rezultatul căutării (doar dacă scorul e ≥ `prag`, când există și întrebare frecventă) → „Vezi și” → „nu am găsit” + „Voiai să întrebi…?”. Întoarce `{ noduri, gasit }`.

Cu `nesigur: true` (`romana`, `matematica`), dacă primul rezultat are `inTitlu: false` (îl pune `Robotel.cauta` când cuvintele apar doar în text), eticheta devine „Nu am un răspuns exact, dar cuvintele apar aici:”, cardul e cel mic, iar `gasit` e `null`: robotul nu se bucură și nici nu se întristează.

### Robotul ca ghid

Scopul lui, la fel în toate aplicațiile: ajută elevul să facă pasul următor. Explică o noțiune, dă un indiciu, arată ce e de repetat. Nu face tema și spune că e un program, nu o persoană.

`ask()` recunoaște întâi întrebările de fiecare zi (`INTENTII`: „ce poți să faci?”, „ajutor”, „nu înțeleg”, „mulțumesc”, „cum mut progresul?”…), doar când sunt toată întrebarea, nu și când un cuvânt din ele apare într-o întrebare despre lecție. Restul merge la aplicație. La un mesaj trist sau de pericol răspunde blând, cu un adult de încredere; mesajul nu se notează nicăieri.

- **„Ce fac acum?”** propune un pas: testul neterminat (rang 1), planul pentru test (1,5), greșelile de repetat azi (2), secțiunea sub 80% (3), ce propune aplicația (4).
- **„Dă-mi un indiciu”** merge la întrebarea deschisă: întâi regula, apoi un sfat, apoi o variantă de tăiat. Răspunsul e acoperit cu „…” oriunde apare în regulă (`Robotel.ascunde`). Explicația vine numai după ce elevul a răspuns. **La test nu dă indicii.**
- **Discuția continuă:** robotul ține minte ultima noțiune la care a răspuns. „Explică mai simplu” arată prima propoziție și un exemplu, „dă-mi un exemplu” unul nou, „dă-mi un exercițiu” deschide exercițiile ei. Merge și direct: „exercițiu despre dativ”. Sub răspuns apar numai butoanele pentru ce există. Nimic nu e inventat: exemplele vin din lecții sau din întrebări rezolvate ale aplicației (nu și în timpul unui test).
- **După două greșeli la rând**, la exersare, se oferă să arate regula. După „Nu acum” tace 10 răspunsuri.
- **Altă materie:** când aplicația nu știe răspunsul, dar cuvintele țin de alta (`MATERII`), arată un link spre ea.
- **Întrebările fără răspuns** rămân doar pe dispozitiv (`robotel:fara-raspuns`, cel mult 100; nu intră în „Salvează progresul”). Le vezi scriind robotului „Întrebări fără răspuns”.
- **„Întreabă AI-ul”** (adresa e în `AI_URL` din `robotel.v2.js`; gol = oprit): când aplicația nu știe răspunsul, elevul poate trimite întrebarea la gpt-oss, prin serverul din `ai/worker.mjs` (Cloudflare Workers AI, plan gratuit). Nu apare la gramatică, la întrebări cu date personale și cât timp e un exercițiu deschis; cel mult 20 pe zi pe dispozitiv. Pornire: în folderul `ai`, `npx wrangler login`, apoi `npx wrangler deploy`; adresa primită se pune în `AI_URL`. Într-o pagină cu CSP care nu permite serverul, butonul nu apare. `ai: false` în `init` îl oprește într-o aplicație.

Ce poate da aplicația în `init`, totul opțional:

| câmp | ce face |
|---|---|
| `pasi: () => [{ rang, text, buton, mergi }]` | propunerile ei pentru „Ce fac acum?” |
| `exerseaza: secțiune => funcție sau null` | deschide exercițiile unei secțiuni din statistici |
| `indiciu: q => ({ titlu, text, simplu, loc })` | regula de care ține o întrebare (altfel `q.indiciu`); `simplu` = textul fără marcaje |
| `dupaGresit: q => ({ titlu, text })` | regula care apare singură sub răspunsul greșit, la exersare. Fără ea se folosește `indiciu`; `false` o oprește. Nu apare dacă `why` spune deja același lucru. `mate` și `fizica` nu o au: explicația lor spune regula. |
| `seturi: () => [{ nume, cap, intrebari: () => […], lectie, reguli: () => […], vazut }]` | lecțiile pentru „Întreabă-mă tu” și planul de test (altfel se folosesc `exersari`); gata făcute în `Lectii.seturi` |
| `exercitii: {…}` sau `() => ({…})` | opțiunile playerului (`rich`, `acelasiRaspuns`…) pentru întrebările din fereastra robotului; gata făcute în `Lectii.optiuni` |
| `exersari: () => [{ nume, intrebari: () => […], mergi }]` | seturile de exerciții; motorul alege setul și exemplele după noțiune (`ro`, `mate`, `fizica`, `engleza`) |
| `teme: true` | răspunsurile aduc singure noțiunea: `compune({ …, tema: rezultat => ({ nume, text, exemple, vazute, exercitiu: { buton, mergi } }) })` (`romana`, `matematica`, prin `Lectii.tema`); `germana`, `interviu` și `pian` întorc `tema` lângă `noduri` și `gasit` |
| `desen: text => nod` | cum se desenează regula și explicația (formule, HTML) |
| `pot`, `progres`, `sterge` | textele ei: ce știe, cum se mută progresul, cum se șterge |
| `aplicatiaIntai: true` | întâi răspunsul aplicației (`germana`: „bună ziua” e și un cuvânt de tradus) |
| `indicii: true` | are exerciții proprii și cheamă `Robotel.intrebare({ q, mod, nod })` și `Robotel.raspuns({ q, ok, mod, dat })` (`engleza`); `dat` = ce a scris elevul, pentru „Unde e greșeala” |
| `limba: true` sau `q => bool` | la „cum se scrie…”, „ce parte de vorbire e…” spune că nu poate analiza cuvinte și arată regulile (`romana`, `ro`) |
| `notiuni: () => [{ nume, text }]` | noțiunile pentru „diferența dintre…”, dacă nu sunt în `glosar`; gata făcute în `Lectii.notiuni` |
| `evaluare` | proba din Evaluarea Națională: `'romana'` sau `'matematica'` |
| `planLectie`, `testul` | cuvintele planului: „citește”, „învață cuvintele”; „test”, „interviu” |
| `voce: false` | fără butonul „Citește” |
| `app` | numele aplicației, când nu pornește `Statistici` |

În aplicațiile de lecții, primele trei vin gata din `Lectii.pasi`, `Lectii.exerseaza` și `Lectii.regula`.

Teste: `node --test tests/ghid.test.mjs`.

### Antrenorul: `antrenor.v1.js`

Se încarcă înaintea motorului și cere `exercitii.v1.js`. Robotul îl găsește singur; fără el, totul merge ca înainte. Îl au `romana`, `matematica`, `ro`, `mate`, `fizica`, `engleza`, `germana`, `interviu` și `pian`. Ultimele trei își fac întrebările din datele lor: `robotQuiz.ts` (cuvintele lecției, întrebările pe categorii, piesele).

```html
<script src="https://talantul-in-negot.github.io/shared/antrenor.v1.js?v=4"></script>
<script src="https://talantul-in-negot.github.io/shared/robotel.v2.js?v=27"></script>
```

- **„Evaluarea Națională”** (doar cu `evaluare: 'romana'` sau `'matematica'` în `init`: `romana`, `ro`, `matematica`, `mate`, `fizica`) spune data probei, face un plan cu un pas pe săptămână și dă simulări cu ceas, de 20 sau 60 de minute (o întrebare la 2 minute), amestecate din lecțiile lucrate. Datele stau într-un singur loc, `EVALUARI` din `antrenor.v1.js`. **Cele pentru 2027 (18 și 19 mai) vin din proiectul de ordin din 17 decembrie 2026: când apare ordinul, verifică-le și scoate `proiect: true`**; planurile făcute se mută singure pe data nouă. Planul: `plan:<app>-ev`; notele simulărilor: `sim:<app>`; ambele intră în „Salvează progresul”.
- **„Unde am greșit?”** compară răspunsul dat cu cel corect: semn, virgulă, unitate de măsură, literă, ordine, element lipsă din mulțime. Când diferența nu e sigură, arată doar cele două răspunsuri.
- **„Întreabă-mă tu”** pune 5 întrebări în fereastră, întâi din greșelile de repetat. Răspunsurile intră în statistici; o greșeală veche poartă `q.cheieStat`, ca să fie recunoscută.
- **„Am test vineri la fracții”** împarte lecțiile pe zile: citit și exersat, apoi greșelile și un test de probă, apoi regulile pe scurt. Planul stă în `localStorage`, la `plan:<app>`, și intră în „Salvează progresul”. Amintirea apare o dată pe zi, numai când aplicația e deschisă.
- **„Fă-mi un rezumat la fracții”** arată regulile lecției (`reguli` din set, altfel glosarul), apoi oferă întrebări din ea.
- **„Găsește greșeala”** arată de trei ori câteva rânduri rezolvate, dintre care unul greșit; elevul îl găsește, apoi îl corectează. Rândurile vin din întrebările seturilor (răspunsul greșit e întâi cel dat chiar de elev). Cu `greseliCalcul: true` (`matematica`, `mate`) apar și calcule cu un pas greșit din `Calcul.greseli`. O aplicație cu exercițiul ei dă `gaseste: { text, buton, mergi }` (`engleza`). Întrebările făcute pe loc au `faraStat: true` și nu intră în statistici.
- **„Fă-mi o fișă la fracții”** face o fișă de tipărit cu 10 sau 20 de întrebări, cu răspunsurile pe altă pagină. La „Evaluarea Națională” are butonul „Pe hârtie”.

Pagina de start citește planurile cu `Antrenor.planuri()` și le pune în rezumatul pentru părinți: `Statistici.textSaptamana(data, { elev, planuri })`, text simplu cu ultimele 7 zile din toate aplicațiile (cifrele: `Statistici.saptamana(data)`). Teste: `node --test tests/antrenor.test.mjs`.

### Calculatorul: `calcul.v1.js`

Îl încarcă `mate`, `matematica` și `fizica`, înaintea motorului. „Cât face 3/4 + 1/2”, „20% din 50”, „compară 1/2 cu 2/3”, „transformă 72 km/h în m/s” primesc rezultatul exact, cu pașii. Dacă elevul are deschis un exercițiu cu aceleași numere, primește un indiciu, nu rezultatul; la test, nimic. Celelalte aplicații trimit la „Matematică”. Teste: `node --test tests/calcul.test.mjs`.

### Comune, fără cod în aplicații

- **„Diferența dintre X și Y”** pune cele două explicații alături (din `notiuni` sau din glosar). Noțiunea trebuie să se numească chiar așa; dacă lipsește una, robotul o spune.
- **Citit cu voce tare:** butonul „🔊 Citește” apare sub răspuns numai dacă dispozitivul are o voce românească. Folosește vocea dispozitivului, nu descarcă nimic. `voce: false` îl oprește (`engleza`, `germana`).

- **Reacția robotului:** după fiecare răspuns care întoarce `gasit` (true/false), `ask()` pune singur robotul pe `happy` / `worry`. `laRaspuns: (gasit, q) => …` e cârligul aplicației pentru animațiile ei (de ex. mascota 2D).
- **Salutul:** `salut: 'text'` (și opțional `salutNod: text => nod`) apare când panoul se deschide gol; nu pune clasa `answered`, deci sugestiile rămân la vedere.
- **Sugestii după pagină:** `sugestii` poate fi o funcție, apelată la fiecare deschidere.

---

## Aplicația de lecții: `lectii.v1.js`

Nucleul comun al aplicațiilor pe lecții (acum `romana` și `matematica`): pagina de start, unități/capitole, lecții cu teorie, flashcarduri și exerciții, teme, glosar, recapitulare, fișe printabile și progres. O materie are doar datele (`data.js`, `themes.js`) și un `app.js` scurt cu setările ei.

```html
<script src="data.js"></script>
<script src="themes.js"></script>
<script src="https://talantul-in-negot.github.io/shared/lectii.v1.js?v=1"></script>
<script src="app.js"></script>
```

```js
Lectii.start({
  cheie: 'rom6-v1',                      // cheia din localStorage: NU o schimba, altfel elevii își pierd progresul
  titlu: 'Limba română – clasa a VI-a',
  rich: (text, { h }) => nod,            // opțional: cum se desenează textul marcat (marcaje, formule)
  plain: text => text,                   // opțional: textul fără marcaje (pentru sortare și căutare)
  exList: (t, eticheta, { h, rich }) => [...],  // opțional: cum se afișează exemplele
  legenda: ({ h, rich }) => nod,         // opțional: legenda marcajelor, sub teoria care le folosește
  acelasiRaspuns: (scris, corect, q) => bool,   // opțional: compararea răspunsurilor scrise (implicit: fără diacritice și majuscule)
  butoaneAcasa: ({ h }) => [noduri],     // opțional: butoanele principale de pe pagina de start
  rute: { practice: (id, { h, render, runQuiz }) => {…} },  // opțional: pagini proprii, la #/practice/…
  statistici: { app, eticheta, text, cheie },  // opțional: jurnalul de răspunsuri (vezi începutul lui statistici.v1.js)
  resetare: ['mat6-xp', 'stat:matematica'],  // opțional: ce mai șterge „Resetează progresul” pe lângă `cheie` (puncte, statistici)
  texte: { unit: 'Capitolul', abr: 'C', … },  // opțional: textele care diferă (vezi TEXTE în lectii.v1.js)
});
```

Câmpurile din date care se termină în `M` (`textM`, `qM`, `optionsM`, `frontM` …) sunt versiunea marcată a textului și au prioritate când există.

Testare după o modificare: comparația paginilor versiune veche / nouă (aceeași sămânță pentru `Math.random`) și testul `matematica/tests/e2e.browser.js`, care rezolvă prin interfață toate seturile.

---

La sfârșitul exercițiilor unei lecții vin cel mult trei întrebări din lecțiile la care elevul a răspuns deja, întâi cele greșite. Nu intră în scorul lecției.

## Exercițiile: `exercitii.v1.js`

Playerul comun de exerciții, folosit de `lectii.v1.js` (`romana`, `matematica`) și de `ro`. Se încarcă înaintea nucleului de lecții sau a scriptului paginii:

```html
<script src="https://talantul-in-negot.github.io/shared/exercitii.v1.js?v=1"></script>
```

**Formatul întrebării**, același peste tot:

| type | câmpuri |
|---|---|
| `mcq` | `q`, `options`, `answer` (indexul variantei corecte) |
| `tf` | `q`, `answer` (true / false) |
| `fill` | `q`, `answers` (toate răspunsurile acceptate), `show`, `hint` opționale |
| `match` | `q`, `pairs`: `[[stânga, dreapta], …]` |
| `classify` | `q`, `categories`, `items`: `[{ t, c }]` (c = indexul categoriei) |
| `card` | `q`, `a`, opțional `arata: () => nod`: întrebare deschisă, elevul vede răspunsul și spune singur dacă l-a știut |

Opțional pe orice întrebare: `why` (explicația), versiunile marcate `qM`, `optionsM`, `whyM`, `leftM`, `itemsM`. Câmpurile proprii ale aplicației (`key`, `gen`, `figure` …) trec neatinse.

```js
Exercitii.ruleaza(container, intrebari, { mod: 'exersare' });   // verificare după fiecare răspuns, scor la final
Exercitii.ruleaza(container, intrebari, { mod: 'test', dinNou }); // Înapoi/Înainte, notă 1–10 și corectare la final
Exercitii.intrebare(q, optiuni, (ok, valoare) => { … });        // o singură întrebare (exersare fără sfârșit); întoarce nodurile
```

Opțiuni: `rich(text)` (cum se desenează textul, de ex. HTML sau formule), `plain`, `acelasiRaspuns(scris, corect, q)` (regula proprie de comparare la completare), `indiciu`, `figura(q)`, `laRaspuns(q, ok, mod)`, `laFinal(rezultat, cutie)`, `texte` (vezi `TEXTE`).

Testul neterminat: cu `pastreaza: 'cheie'` rămâne în `sessionStorage` (cât fila), iar `Exercitii.inceput('cheie')` îl întoarce ca să fie continuat cu `ruleaza(container, x.items, { mod: 'test', pastreaza: 'cheie', continua: x })`. Lecțiile îl folosesc la „Test cu notă”. Cu `minute: 60`, testul are ceas: timpul curge și cu fila închisă, iar la sfârșit se corectează singur (`rezultat.expirat`).

Greșelile se pot relua pe loc: după exersare și după corectarea testului apare „🔁 Mai încearcă greșelile (n)”. Cu `laFinal` la exersare, aplicația își face singură ecranul de la final. `cap(q)` adaugă un text mic lângă „Întrebarea 3 din 10”.

La completare, „1.000” scris de elev înseamnă o mie; dacă răspunsul cerut are zecimale, „2.125” se citește 2,125.

Evenimente pe `document`, pentru recompense și statistici: `exercitii:raspuns` (`{ q, ok, mod, sol, dat, val }`: soluția, răspunsul dat ca text și valoarea lui din player) și `exercitii:final` (`{ right, total, pct, nota, mod }`). Pentru robotel: `exercitii:intrebare` (`{ q, mod, nod }`), la fiecare întrebare arătată.

Teste: `node --test tests/exercitii.test.js` (ce e corect la fiecare tip, nota). În browser: `matematica/tests/e2e.browser.js` și `romana/tests/e2e.browser.js` rezolvă prin interfață toate seturile.

---

## Aspectul și partea jucăușă: `stil.v1.css`, `fun.v1.css`, `fun.v1.js`

Ce era dublat între `romana` și `matematica`: stilul paginilor de lecții, decorurile cu animale, mascota, confetti și sfaturile. Acum e comun; aplicația păstrează doar ce o deosebește.

```html
<link rel="stylesheet" href="https://talantul-in-negot.github.io/shared/stil.v1.css?v=1">
<link rel="stylesheet" href="https://talantul-in-negot.github.io/shared/fun.v1.css?v=1">
<link rel="stylesheet" href="style.css">   <!-- doar ce e al aplicației (ex. culoarea marcajelor) -->
<link rel="stylesheet" href="fun.css">     <!-- doar norii, meniul pe telefon, robotul -->
…
<script src="https://talantul-in-negot.github.io/shared/fun.v1.js?v=1"></script>
<script src="fun.js"></script>
```

```js
// fun.js al aplicației: doar setările
Fun.start({
  cheie: 'rom6-scene',                 // cheia din localStorage pentru decorul ales: NU o schimba
  sfaturi: ['Un sfat al materiei.'],   // adăugate sfaturilor comune
  nori: (s, el, curent) => [noduri],   // norii de pe cer (stilul lor e în fun.css al aplicației)
  robot: true,                         // mascota devine robotul asistentului (helper.js cheamă FUN.bindHelper)
  sectiuni: ['practice'],              // pagini în plus marcate în meniu
});
```

Ordinea contează: `stil.v1.css` și `fun.v1.css` **înaintea** fișierelor CSS ale aplicației, iar `fun.v1.js` înaintea `helper.js`. După `Fun.start`, `window.FUN` oferă `answer`, `result`, `declared`, `tip`, `helperSaid`, `bindHelper`.

---

## Recompense: `recompense.v1.js`

XP, niveluri, insigne și zile la rând, comune aplicațiilor. Modulul ascultă evenimentele playerului de exerciții (`exercitii:raspuns`, `exercitii:final`), deci exercițiile nu se schimbă. Acum îl folosesc `romana`, `matematica`, `ro` și `engleza`.

```html
<script src="https://talantul-in-negot.github.io/shared/recompense.v1.js?v=2"></script>
```

```js
Recompense.start({
  cheie: 'rom6-xp',                          // cheie proprie în localStorage: NU o schimba (rom6-xp, mat6-xp, verbul-xp)
  loc: p => document.getElementById('theme').before(p),   // unde stă plăcuța (nivel, XP, zile la rând)
  josPeTelefon: true,                        // pe ecran îngust plăcuța plutește în stânga-jos
  insigne: [{ id: 'antrenat', ic: '🧮', nume: 'Antrenat', desc: '…', numara: ev => ev.tip === 'raspuns' && ev.ok && ev.q.gen, prag: 25 }],
});
```

**Reguli:** 10 XP pe răspuns corect (15 la test), plus 2 XP pentru fiecare răspuns corect la rând (cel mult +10). +20 XP pentru un set de cel puțin 5 exerciții fără greșeală, +30 XP pentru nota 10 la test. Zece niveluri, de la Începător (0) la Legendă (9.000); un parcurs perfect prin toate lecțiile unei materii dă cam 10.000 XP.

**Insigne comune:** Primul pas, Serie de 5, Serie de 10, Fără greșeală, Test de 10, 3 zile la rând, O săptămână, 100 corecte. Fiecare aplicație poate adăuga insignele ei: `cand(stare, ev)` sau `numara(ev)` cu `prag`.

La apăsarea plăcuței se deschide panoul cu nivelul, zilele la rând, recordurile și raftul de insigne. Ce se câștigă deodată (la finalul unui test) se anunță într-o singură notificare grupată.

**Aplicații cu jocuri și interfață proprie (`engleza`):** folosesc doar motorul, fără plăcuță și panou.

```js
const o = { niveluri: LV, insigne: [...], comune: false };    // nivelurile și insignele aplicației, fără cele comune
Recompense.aplica(stare, { tip: 'raspuns', ok, mod }, o);      // ca la player
Recompense.aplica(stare, { tip: 'xp', n: 50 }, o);             // XP din afara întrebărilor (cartonașe, șef, povestiri)
Recompense.aplica(stare, { tip: 'insigna', id: 't10' }, o);    // insignă acordată de aplicație
Recompense.aplica(stare, { tip: 'zi' }, o);                    // doar zilele la rând, la deschidere
```

Fiecare apel întoarce `{ xp, nivelNou, insigne }`; aplicația le anunță cum vrea. `engleza` ține câte o stare pe elev, în `xp_<elev>`. La prima deschidere copiază progresul din `prof_<elev>`, iar `prof_<elev>` rămâne ținut la zi, ca rezervă și pentru clasament.

Teste: `node --test tests/recompense.test.js`.

## Progresul pe alt aparat (în `statistici.v1.js`)

„📱 Mută pe alt aparat” din ecranul de statistici face un link spre pagina de start: `/#progres=` și progresul comprimat. Partea de după `#` nu ajunge la server, dar cine are linkul vede progresul. Pagina care îl primește cere confirmare, trece prin aceeași verificare ca fișierul (`importaProgres`) și păstrează progresul dinainte la `talantul-inainte`, pentru „↩ Pune la loc progresul dinainte”. Pagina de start trebuie să încarce `statistici.v1.js`. Se țin cel mult trei copii, puse la loc pe rând; același link deschis încă o dată nu schimbă nimic. Textele din progresul primit nu pot conține etichete HTML.

**Salvarea.** Aplicația cere browserului să păstreze datele (`navigator.storage.persist`), arată la statistici când s-a făcut ultima copie, iar robotelul amintește de ea de la 100 de răspunsuri nesalvate, cel mult o dată la 14 zile (`Statistici.amintireSalvare`, cheia `talantul-salvat`). Nu e o garanție: Safari poate șterge datele site-urilor nevizitate.

## Fără internet: `offline.v1.js` și `sw.js`

```html
<script src="https://talantul-in-negot.github.io/shared/offline.v1.js?v=1" defer></script>
```

Pornește service workerul site-ului, `sw.js` din depozitul `Talantul-in-negot.github.io`. O aplicație deschisă o dată merge apoi și fără internet. Cu internet, răspunsul vine mereu din rețea. O aplicație nouă intră și în lista `APLICATII` din `sw.js`. `germana`, `citim-impreuna` și `aplicatie-talant` au service workerul lor și nu îl folosesc pe acesta.

## Numerele de versiune: `scripts/versiuni.mjs`

După o schimbare într-un fișier comun, `?v=` trebuie crescut în aplicații. Cu toate depozitele alături:

- `node scripts/versiuni.mjs` arată versiunile și ce diferă de la o aplicație la alta;
- `node scripts/versiuni.mjs --modificate` crește versiunea fișierelor comune schimbate față de ce e publicat (se rulează înainte de commit-ul din `shared`);
- `node scripts/versiuni.mjs robotel fun.css` crește fișierele numite.

Scriptul nu face commit și nu publică. `citim-impreuna` e lăsată deoparte: versiunile ei se schimbă odată cu `sw.js` al ei.

## Teste

- `npm install` (o dată, aduce jsdom) apoi `npm test` (adică `node --test`, care găsește și testele `.js`, și pe cele `.mjs`).
- `.github/workflows/pages.yml` rulează testele la fiecare push și publică numai dacă trec. Cere în GitHub: Settings → Pages → Source: „GitHub Actions”.
- `tests/pagina.mjs` încarcă un `index.html` într-un browser simulat (jsdom), cu modulele comune luate din acest folder, ca aplicațiile fără build (`ro`, `engleza`) să-și testeze exercițiile, verificarea răspunsurilor și progresul: `node --test tests/*.test.mjs` în folderul aplicației (depozitele trebuie să stea alături).
