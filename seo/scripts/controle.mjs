#!/usr/bin/env node
/* ===========================================================================
   Eindcontrole van de hele site (npm run controle). Draait ook mee in `npm run build` en
   `npm run seo:all`: bij één fout stopt de build.

   Per pagina:
     1. gedachtestreepjes (in tekst, title, description, alt en schema)
     2. title: hooguit 60 tekens
     3. description: 120 tot 155 tekens
     4. precies één H1
     5. alt bij elke afbeelding
     6. schema (JSON-LD) aanwezig en leesbaar
     7. icoontje: elke pagina wijst naar bestaande iconen
     8. dode interne links: pagina, bestand of #anker bestaat niet, of de link gaat naar een doorverwezen adres
     9. zinnen in de vorm "geen X, maar Y"
    10. plaatspagina's: hooguit 25% overlap met een andere pagina (overlap.mjs)
    11. titel voor delen: og:title en twitter:title zijn precies gelijk aan de title (build.mjs vult ze).
        Alleen een pagina met noindex (404, privacy) mag ze weglaten.
   Reviews van klanten (<blockquote>) zijn letterlijk en tellen niet mee bij 1 en 9.

   Gebruik: node seo/scripts/controle.mjs [--lijst]   (--lijst toont ook de pagina's zonder fout)
=========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SITE, exists, read } from './lib.mjs';
import { meet, MAX } from './overlap.mjs';

const TITLE_MAX = 60, META_MIN = 120, META_MAX = 155;

const html = (dir) => (exists(dir || '.') ? fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.html')).map((f) => (dir ? `${dir}/${f}` : f)) : []);
const bestanden = [...html(''), ...html('kennis')];
const urlVan = (f) => `/${f.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '')}`;

const ENT = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&euro;': '€', '&middot;': '·', '&hellip;': '…', '&ldquo;': '“', '&rdquo;': '”', '&rsquo;': '’', '&mdash;': '—', '&#8212;': '—', '&ndash;': '–', '&#8211;': '–', '&times;': '×' };
const ontleed = (s) => s.replace(/&#x2014;/gi, '—').replace(/&[a-z]+;|&#\d+;/gi, (e) => ENT[e] ?? ' ');
const attr = (tag, naam) => (tag.match(new RegExp(`\\s${naam}="([^"]*)"`)) || [])[1];

/** Doorverwezen adressen uit _redirects: daar mag geen interne link meer naartoe. */
const doorverwezen = new Map((exists('_redirects') ? read('_redirects') : '').split(/\r?\n/)
  .map((r) => r.trim().split(/\s+/)).filter((r) => r[0]?.startsWith('/') && /^30[1278]!?$/.test(r[2] || '301') && r[1]).map((r) => [r[0], r[1]]));

const ankers = new Map();
const ankersVan = (f) => {
  if (!ankers.has(f)) ankers.set(f, new Set([...read(f).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  return ankers.get(f);
};
/** Geeft null als het adres klopt, anders wat er mis is. */
function linkFout(href, vanaf) {
  let u;
  try { u = new URL(ontleed(href), `${SITE}${urlVan(vanaf)}`); } catch { return 'geen geldig adres'; }
  if (u.origin !== SITE) return null;
  const p = decodeURIComponent(u.pathname);
  if (doorverwezen.has(p)) return `wordt doorverwezen naar ${doorverwezen.get(p)}`;
  if (p.startsWith('/api/') || p.startsWith('/.netlify/')) return null;
  const kandidaten = p.endsWith('/') ? [`${p.slice(1)}index.html`] : [p.slice(1), `${p.slice(1)}.html`];
  const f = kandidaten.find((k) => k && exists(k) && fs.statSync(path.join(ROOT, k)).isFile());
  if (!f) return 'bestaat niet';
  const anker = u.hash.slice(1);
  if (anker && f.endsWith('.html') && !ankersVan(f).has(decodeURIComponent(anker))) return `anker #${anker} bestaat niet op ${urlVan(f)}`;
  return null;
}

const GEEN_MAAR = /\bgeen\b(?:[^.!?:;]{1,110}?,\s*maar\b|(?:\s+[\p{L}\d-]+){1,5}\s+maar\b)[^.!?]{0,40}/giu;
const kort = (s, n = 90) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };

const fouten = new Map(bestanden.map((f) => [f, []]));
for (const f of bestanden) {
  const bron = read(f);
  const meld = (soort, tekst) => fouten.get(f).push([soort, tekst]);
  const kaal = bron.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ');
  const zonderScript = kaal.replace(/<script[\s\S]*?<\/script>/g, ' ');

  const title = ontleed((kaal.match(/<title>([^<]*)<\/title>/) || [])[1] || '').trim();
  if (!title) meld('title', 'ontbreekt');
  else if (title.length > TITLE_MAX) meld('title', `${title.length} tekens (max ${TITLE_MAX})`);
  const meta = ontleed((kaal.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '').trim();
  if (meta.length < META_MIN || meta.length > META_MAX) meld('description', `${meta.length} tekens (${META_MIN} tot ${META_MAX})`);

  const noindex = /<meta name="robots" content="[^"]*noindex/.test(kaal);
  for (const [tag, naam] of [['og:title', 'property'], ['twitter:title', 'name']]) {
    const waarden = [...kaal.matchAll(/<meta\b[^>]*>/g)].filter((m) => attr(m[0], naam) === tag).map((m) => ontleed(attr(m[0], 'content') || '').trim());
    if (!waarden.length && !noindex) meld('titel voor delen', `${tag} ontbreekt`);
    for (const w of waarden) if (w !== title) meld('titel voor delen', `${tag} is "${w}", de title is "${title}" (draai npm run generate)`);
  }

  const h1 = (zonderScript.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) meld('H1', `${h1} gevonden, precies 1 nodig`);

  const alts = [];
  for (const [tag] of zonderScript.matchAll(/<img\b[^>]*>/g)) {
    const alt = attr(tag, 'alt');
    if (!alt?.trim()) meld('alt', `ontbreekt bij ${attr(tag, 'src')}`); else alts.push(ontleed(alt));
    if (attr(tag, 'src') && linkFout(attr(tag, 'src'), f)) meld('afbeelding', `${attr(tag, 'src')} bestaat niet`);
  }

  // Schema: leesbaar en alle teksten erin tellen mee voor streepjes en "geen X, maar Y".
  const schemaTekst = [];
  const ld = [...kaal.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (!ld.length) meld('schema', 'ontbreekt');
  const loop = (x) => { if (typeof x === 'string') { if (!/^https?:/.test(x)) schemaTekst.push(x); } else if (x && typeof x === 'object') Object.values(x).forEach(loop); };
  for (const [, json] of ld) { try { loop(JSON.parse(json)); } catch (e) { meld('schema', `niet leesbaar: ${e.message}`); } }

  const iconen = [...kaal.matchAll(/<link\b[^>]*rel="(?:icon|apple-touch-icon)"[^>]*>/g)].map((m) => attr(m[0], 'href'));
  if (!iconen.length) meld('icoontje', 'ontbreekt');
  for (const i of iconen) {
    const p = String(i).split('?')[0].replace(/^\//, '');
    if (linkFout(i, f) || !fs.statSync(path.join(ROOT, p)).size) meld('icoontje', `${i} is niet bereikbaar`);
  }

  for (const href of new Set([...zonderScript.matchAll(/<(?:a|area)\b[^>]*?\shref="([^"]*)"/g)].map((m) => m[1]))) {
    if (/^(mailto|tel|sms):/.test(href)) continue;
    const mis = !href ? 'leeg adres' : href === '#' ? null : linkFout(href, f);
    if (mis) meld('dode link', `${href}: ${mis}`);
  }

  // Lopende tekst per blok: een nieuw blok begint altijd een nieuwe zin.
  const lopend = ontleed((zonderScript.match(/<body[\s\S]*/) || [''])[0].replace(/<blockquote[\s\S]*?<\/blockquote>/g, ' . ')
    .replace(/<\/?(p|h[1-6]|li|ul|ol|div|section|td|th|tr|summary|figcaption|label|button|option|br|dt|dd)\b[^>]*>/g, ' . ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  const og = [...kaal.matchAll(/<meta (?:property|name)="(?:og|twitter):(?:title|description)" content="([^"]*)"/g)].map((m) => ontleed(m[1]));
  const alles = [...new Set([title, meta, ...og, ...alts, ...schemaTekst, lopend])];
  const streepjes = alles.flatMap((t) => [...t.matchAll(/.{0,30}(?:—|[\p{L}\d.,)]\s–\s[\p{L}\d(]).{0,30}/gu)].map((m) => m[0]));
  if (streepjes.length) meld('gedachtestreepje', `${streepjes.length}x, bijvoorbeeld "${kort(streepjes[0])}"`);
  for (const z of new Set(alles.flatMap((t) => [...t.matchAll(GEEN_MAAR)].map((m) => kort(m[0]))))) meld('geen X, maar Y', `"${z}"`);
}

const overlap = meet();
for (const r of overlap) if (r.hoogste.pct > MAX) {
  const f = bestanden.find((b) => urlVan(b) === r.url);
  fouten.get(f).push(['overlap', `${(r.hoogste.pct * 100).toFixed(1)}% gelijk aan ${r.hoogste.url} (max ${MAX * 100}%)`]);
}

console.log('Eindcontrole hele site\n');
let n = 0;
const perSoort = {};
for (const [f, lijst] of fouten) {
  if (lijst.length) console.log(`✗ ${urlVan(f)}`); else if (process.argv.includes('--lijst')) console.log(`✓ ${urlVan(f)}`);
  for (const [soort, tekst] of lijst) { console.log(`    ${soort}: ${tekst}`); perSoort[soort] = (perSoort[soort] || 0) + 1; n++; }
}
const hoogste = overlap.length ? Math.max(...overlap.map((r) => r.hoogste.pct)) : 0;
console.log(`${n ? '\n' : ''}${bestanden.length} pagina's gecontroleerd, ${n ? `${n} fout(en): ${Object.entries(perSoort).map(([k, v]) => `${k} ${v}`).join(', ')}` : 'geen fouten'}.`);
console.log(`Overlap plaatspagina's: hoogste ${(hoogste * 100).toFixed(1)}% (max ${MAX * 100}%), ${overlap.length} pagina's.`);
process.exit(n ? 1 : 0);
