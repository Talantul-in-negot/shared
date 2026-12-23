// Încarcă o aplicație cu un singur index.html (ro, engleza) într-un browser simulat (jsdom), pentru teste.
//  - modulele comune (https://talantul-in-negot.github.io/shared/...) se iau din acest folder, nu de pe rețea;
//  - `ganci`: [ancoră, cod]: codul se adaugă după ancoră (care trebuie să apară o singură dată) ca testul să
//    poată citi variabilele private ale aplicației (scriptul ei e într-un bloc { ... });
//  - `stocare`: ce are deja browserul în localStorage.
// Aplicațiile cheamă această unealtă prin calea relativă ../../shared/tests/pagina.mjs (depozitele stau alături).
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';

const SHARED = path.resolve(import.meta.dirname, '..');
const URL_SHARED = /<script src="https:\/\/talantul-in-negot\.github\.io\/shared\/([^"?]+)(?:\?[^"]*)?"><\/script>/g;

export function deschide(fisierHtml, { ganci = [], stocare = {}, url = 'https://talantul-in-negot.github.io/app/' } = {}) {
  // pe Windows git scoate fișierul cu CRLF; ancorele din teste sunt scrise cu LF
  let html = fs.readFileSync(fisierHtml, 'utf8').replace(/\r\n/g, '\n');
  html = html.replace(URL_SHARED, (_, nume) => {
    const cod = fs.readFileSync(path.join(SHARED, nume), 'utf8').replace(/<\/script/gi, '<\\/script');
    return `<script>${cod}</script>`;
  });
  for (const [ancora, cod] of ganci) {
    if (html.split(ancora).length !== 2) throw new Error('Ancora nu apare exact o dată: ' + ancora.slice(0, 80));
    html = html.replace(ancora, () => ancora + cod);
  }
  const erori = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => erori.push(String(e.detail || e.message || e)));
  vc.on('error', (...a) => erori.push(a.map(String).join(' ')));
  const dom = new JSDOM(html, {
    url,
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      for (const k in stocare) w.localStorage.setItem(k, typeof stocare[k] === 'string' ? stocare[k] : JSON.stringify(stocare[k]));
      w.matchMedia ??= q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.Element.prototype.scrollIntoView ??= function () {};
      w.HTMLElement.prototype.focus = function () {};
      w.scrollTo = function () {};
      w.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
      // jsdom nu are canvas: un context care nu face nimic (confetti, animații)
      w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ canvas: this }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true }); };
      w.addEventListener('error', e => erori.push(String(e.message)));
    },
  });
  return { dom, w: dom.window, d: dom.window.document, erori, citeste: cod => dom.window.eval(cod) };
}

/** Scrie `text` în `input` și apasă Enter, ca un copil la tastatură. */
export function scrie(w, input, text) {
  input.value = text;
  input.dispatchEvent(new w.Event('input', { bubbles: true }));
  input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
}
