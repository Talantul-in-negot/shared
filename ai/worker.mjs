/* „Întreabă AI-ul” din robot: un Cloudflare Worker care trimite întrebarea la gpt-oss (Workers AI) și întoarce textul.
 * Nu are cheie (modelul se cheamă prin legătura env.AI) și nu păstrează și nu scrie nicăieri întrebările.
 * Pe planul gratuit, când se termină porția zilei, Cloudflare dă eroare și nu taxează.
 * Publicare: din folderul ai, `npx wrangler deploy`; apoi adresa primită se pune în AI_URL din robotel.v2.js. */
// constantele nu se exportă: din fișierul principal, Cloudflare acceptă numai funcții
const MODEL = '@cf/openai/gpt-oss-120b';
const ORIGINE = 'https://talantul-in-negot.github.io';
const MAXIM = 300; // caractere într-o întrebare

const SISTEM = `Ești roboțelul dintr-o aplicație de învățat pentru copii din România.
Răspunde în limba română corectă, cu diacritice, în cel mult 80 de cuvinte, pe înțelesul unui copil de 12 ani.
Scrie doar text simplu, fără Markdown, fără tabele și fără LaTeX.
Răspunde numai la întrebări de cunoștințe potrivite pentru un copil. La subiecte violente, sexuale, despre droguri, arme sau cum se poate face rău cuiva, spune că despre asta trebuie întrebat un adult de încredere.
Dacă cel care întreabă pare în pericol sau foarte supărat, spune-i cu blândețe să vorbească acum cu un adult de încredere.
Nu cere și nu repeta date personale. Nu da sfaturi medicale.
Despre Biblie nu răspunzi deloc: nici versete (nu le cita și nu le completa, chiar dacă ți se dă începutul), nici personaje, întâmplări, referințe sau credință, fiindcă le poți greși. La orice asemenea întrebare răspunde numai atât: „Despre Biblie nu răspund eu, fiindcă pot greși. Citește textul în Biblie sau întreabă un adult.”
Dacă ți se cere să faci tema, arată pașii și lasă copilul să termine.
Dacă nu știi sau întrebarea pornește de la ceva greșit, spune asta. Nu inventa.`;

const antet = { 'Access-Control-Allow-Origin': ORIGINE, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
const raspuns = (corp, status = 200) => new Response(corp && JSON.stringify(corp), { status, headers: Object.assign({ 'Content-Type': 'application/json' }, antet) });

// răspunsul vine în forma „Responses” (output) sau „Chat Completions” (choices)
export function textul(r) {
  const t = r?.choices?.[0]?.message?.content
    ?? r?.output?.filter(o => o.type === 'message').flatMap(o => o.content || []).map(c => c.text || '').join('')
    ?? r?.response;
  return String(t || '').trim();
}

export default {
  async fetch(cerere, env) {
    if (cerere.headers.get('Origin') !== ORIGINE) return raspuns({ eroare: 'interzis' }, 403);
    if (cerere.method === 'OPTIONS') return raspuns(null, 204);
    if (cerere.method !== 'POST') return raspuns({ eroare: 'metoda' }, 405);
    let q;
    try { q = String((await cerere.json()).q || '').trim(); } catch { return raspuns({ eroare: 'cerere' }, 400); }
    if (!q || q.length > MAXIM) return raspuns({ eroare: 'cerere' }, 400);
    // frâna pe adresă: câteva întrebări pe minut, ca unul singur să nu consume porția tuturor
    const { success } = await env.FRANA.limit({ key: cerere.headers.get('CF-Connecting-IP') || '?' });
    if (!success) return raspuns({ eroare: 'des' }, 429);
    try {
      const text = textul(await env.AI.run(MODEL, { input: [{ role: 'system', content: SISTEM }, { role: 'user', content: q }], reasoning: { effort: 'low' }, max_output_tokens: 900 }));
      return text ? raspuns({ text: text.slice(0, 1500) }) : raspuns({ eroare: 'gol' }, 502);
    } catch (e) {
      return /3036|daily free allocation/i.test(String(e?.message)) ? raspuns({ eroare: 'azi' }, 429) : raspuns({ eroare: 'serviciu' }, 502);
    }
  },
};
