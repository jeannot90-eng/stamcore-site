// Na elke deploy van stam-core.nl: npm run seo:aanmelden  (optioneel: -- --indexnow)
// 1. Google: dient sitemap.xml opnieuw in via de Search Console API, zodat Google hem snel opnieuw
//    leest en nieuwe pagina's vindt. Vereist dat het serviceaccount in Search Console 'Volledig' heeft.
// 2. IndexNow (Bing e.a.) gaat automatisch via netlify/functions/deploy-succeeded.js. Met --indexnow
//    meld je de nieuwe en gewijzigde URL's (lastmod vandaag of gisteren) hier ook zelf aan.
// 3. Daarna de indexcheck (seo:index): status per URL, en voor elke URL die nog niet in Google staat
//    een directe link naar URL-inspectie om "Indexering aanvragen" te klikken. Daar is geen API voor.
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { API, SITES, SCHRIJVEN, sleutel, token } from './gsc.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SITE = 'https://stam-core.nl';
const SITEMAP = `${SITE}/sitemap.xml`;
const key = sleutel();
const tok = await token(key, SCHRIJVEN);
const api = (pad, opt = {}) => fetch(`${API}${pad}`, { ...opt, headers: { authorization: `Bearer ${tok}`, ...(opt.headers || {}) } });

// ── 1. Google: sitemap opnieuw indienen ──────────────────────────────────────────────
let site = null, recht = null;
for (const s of SITES) {
  const res = await api(`/sites/${encodeURIComponent(s)}`);
  if (res.ok) { site = s; recht = (await res.json()).permissionLevel; break; }
}
if (!site) {
  console.log(`! Google: geen toegang tot ${SITES.join(' of ')}. Voeg ${key.client_email} toe als gebruiker in Search Console.`);
} else if (!['siteOwner', 'siteFullUser'].includes(recht)) {
  console.log(`! Google: sitemap niet opnieuw ingediend. Het serviceaccount heeft in Search Console alleen "Beperkt".`);
  console.log(`  Zet ${key.client_email} op "Volledig": Search Console → Instellingen → Gebruikers en rechten.`);
} else {
  const res = await api(`/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(SITEMAP)}`, { method: 'PUT' });
  console.log(res.ok ? `✓ Google: ${SITEMAP} opnieuw ingediend` : `! Google: indienen mislukt (status ${res.status})`);
}
if (site) {
  const res = await api(`/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(SITEMAP)}`);
  if (res.ok) {
    const sm = await res.json();
    console.log(`  Google las de sitemap het laatst op ${(sm.lastDownloaded || '-').slice(0, 10)} (ingediend ${(sm.lastSubmitted || '-').slice(0, 10)})`);
  }
}

// ── 2. IndexNow (alleen met --indexnow; normaal doet de Netlify-functie dit) ─────────────
if (process.argv.includes('--indexnow')) {
  const bestand = readdirSync(ROOT).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  const sleutelIn = bestand && bestand.slice(0, -4);
  const live = sleutelIn && (await (await fetch(`${SITE}/${bestand}`)).text()).trim();
  if (!sleutelIn || live !== sleutelIn) {
    console.log('! IndexNow: sleutelbestand niet (of nog niet live) gevonden, overgeslagen');
  } else {
    const d = new Date(); d.setDate(d.getDate() - 1);
    const grens = d.toISOString().slice(0, 10);
    const xml = readFileSync(new URL('../../sitemap.xml', import.meta.url), 'utf8');
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].filter((m) => m[2] >= grens).map((m) => m[1]);
    if (!urls.length) console.log('  IndexNow: geen nieuwe of gewijzigde pagina\'s');
    else {
      const res = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host: 'stam-core.nl', key: sleutelIn, keyLocation: `${SITE}/${bestand}`, urlList: urls }),
      });
      console.log(`${res.ok ? '✓' : '!'} IndexNow: ${urls.length} URL('s) aangemeld, status ${res.status}`);
    }
  }
}

// ── 3. Indexcheck met links voor "Indexering aanvragen" ─────────────────────────────────
console.log('');
spawnSync(process.execPath, [fileURLToPath(new URL('./index-check.mjs', import.meta.url))], { stdio: 'inherit' });
