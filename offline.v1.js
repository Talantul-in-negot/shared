/* Offline v1 — aplicația merge și fără internet după ce a fost deschisă o dată.
 *   <script src="https://talantul-in-negot.github.io/shared/offline.v1.js?v=1" defer></script>
 * Pornește service workerul site-ului (sw.js din depozitul paginii de start), care ține copii ale paginilor deschise.
 * Aplicația trebuie să fie și în lista APLICATII din sw.js. Nu se pune în germana, citim-impreuna și aplicatie-talant: au unul al lor. */
(function () {
  const sw = navigator.serviceWorker;
  if (!sw || !/^https?:$/.test(location.protocol)) return;
  // și imaginile care se încarcă abia la derulare, dacă elevul nu economisește datele
  const imagini = () => (navigator.connection || {}).saveData ? [] : [...document.images].map(i => i.currentSrc || i.src);
  const adrese = () => [...new Set(performance.getEntriesByType('resource').map(x => x.name).concat(imagini()).filter(a => a.startsWith(location.origin + '/')))];
  const trimite = () => sw.ready.then(r => { if (r.active) r.active.postMessage({ tip: 'pagina', pagina: location.href, adrese: adrese() }); });
  // la prima vizită fișierele nu au trecut prin service worker, iar imaginile nederulate nu trec niciodată; el le sare pe cele pe care le are
  function porneste() {
    sw.register('/sw.js').then(() => { setTimeout(trimite, 1500); setTimeout(trimite, 15000); }).catch(() => { /* server local fără sw.js: aplicația merge ca înainte */ });
  }
  if (document.readyState === 'complete') porneste(); else addEventListener('load', porneste);
})();
