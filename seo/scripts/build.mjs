#!/usr/bin/env node
/* ===========================================================================
   Stam Core — SEO-generator (geen dependencies; Netlify bouwt niets, dus lokaal draaien en committen)

   1. Stadspagina's uit seo/cities/*.json + seo/templates/city.html
        status "live"    → /website-{niche}-{stad}.html  (alleen met een echte scan in seo/scans/)
        status "concept" → _preview/ (noindex; zonder scan met gemarkeerde voorbeelddata)
   2. SEO-pijler /seo-{niche} uit seo/templates/seo-pijler.html (prijzen uit config)
   3. Kennisartikelen uit seo/articles/*.md → /kennis/{slug}.html (concept → _preview/kennis/)
   4. Blokken "Per stad" en "Kennis" op de pijler bijwerken (markers PLAATSEN / KENNIS)
   5. Header/footer/scripts/scanblok uit templates/partials/, pakket-/prijsblokken uit pakketten.mjs,
      en inline CSS in alle pagina's; og:title en twitter:title worden gelijk aan de <title>
   Daarna: npm run seo:check en npm run seo:sitemap (of in één keer: npm run seo:all).
=========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  ROOT, GENERATOR_MARK, PREVIEW_DIR, config, SITE, read, exists, esc, slugify, asParagraphs, euro, datumLeesbaar, today,
  TOKENS, fillTokens, render, loadNiches, loadCities, loadArticles, cityInfo, isExcluded, parseScan, analyseScan, loadLokaal,
} from './lib.mjs';
import { kiesKansen } from './kansen.mjs';
import { offers as pakketOffers, pakketPartials } from './pakketten.mjs';

const errors = [];
const written = new Set();
const write = (p, s) => {
  fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, p), s);
  written.add(p.replace(/\\/g, '/'));
};

const niches = loadNiches();
const cities = loadCities();
const articles = loadArticles();
const P = config.prijzen;
const OG = `${SITE}/img/og-default.jpg`;
const waUrl = (text) => `https://wa.me/${config.bedrijf.whatsapp}?text=${encodeURIComponent(text)}`;
const jsonldStr = (o) => JSON.stringify(o, null, 2).replace(/</g, '\\u003c');
const noindex = '<meta name="robots" content="noindex">';
const voorbeeldBanner = '<div class="fixed inset-x-0 bottom-0 z-[60] bg-amber-400 px-4 py-2 text-center text-sm font-semibold text-slate-950">VOORBEELDDATA: de Maps-scan op deze pagina is geen echte meting. Niet publiceren.</div>';

const sharedVars = {
  btw: P.btw,
  caseNaam: config.case.naam,
  caseUrl: config.case.url,
  caseSamenvatting: config.case.samenvatting,
  caseLighthouseHtml: config.case.lighthouse.map((l, i, a) =>
    `<div class="rounded-lg border ${i === a.length - 1 ? 'border-electric-500/20 bg-electric-500/10' : 'border-white/5 bg-white/5'} px-4 py-3"><p class="font-display text-2xl font-bold text-white">${esc(l.waarde)}</p><p class="text-xs text-slate-400">${esc(l.label)}</p></div>`).join('\n            '),
  caseReviewHtml: config.case.review ? `<figure class="mt-6 rounded-2xl border border-white/10 bg-slate-950/60 p-5">
          <div class="flex items-center gap-1 text-amber-400" role="img" aria-label="5 van 5 sterren">
            <span aria-hidden="true">&#9733;&#9733;&#9733;&#9733;&#9733;</span>
            <span class="ml-2 text-xs text-slate-500">Google-review</span>
          </div>
          <blockquote class="mt-3 text-slate-300">
            <p>&ldquo;${esc(config.case.review.tekst)}&rdquo;</p>
          </blockquote>
          <figcaption class="mt-3 text-sm"><span class="font-semibold text-white">${esc(config.case.review.naam)}</span> <span class="text-slate-500">&middot; ${esc(config.case.review.rol)}</span></figcaption>
        </figure>` : '',
  ogImage: OG,
};

const offers = pakketOffers();
const breadcrumb = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
});
const faqPage = (faq) => ({ '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.vraag, acceptedAnswer: { '@type': 'Answer', text: f.antwoord } })) });
const faqItemHtml = (f) => `<details>
        <summary><h3>${esc(f.vraag)}</h3></summary>
        <p>${esc(f.antwoord)}</p>
      </details>`;
const resolvePool = (niche, refs) => refs.map((r) => {
  const key = typeof r === 'string' ? r : r.ref;
  const f = niche.faq_pool[key];
  if (!f) { errors.push(`faq_pool: onbekende sleutel "${key}" in niche ${niche.key}`); return null; }
  return { vraag: fillTokens(f.vraag), antwoord: fillTokens(f.antwoord) };
}).filter(Boolean);

const pillCls = 'inline-block rounded-full border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-200 transition hover:border-electric-500/40 hover:text-white';

// ── 1. Steden valideren ─────────────────────────────────────────────────────
const TYPE_BEDRIJF = ['glazenwasser', 'schoonmaakbedrijf', 'anders'];
const SCAN_COLS = ['datum', 'stad', 'zoekterm', 'positie', 'reviews', 'score', 'eigen_website', 'plaatspaginas', 'reageert_op_reviews', 'fotos'];
const REGIO = { brabant: 'Noord-Brabant', 'randstad-en-overig': 'Randstad en de rest van Nederland' };
const REQUIRED = ['stad', 'slug', 'niche', 'regio', 'status', 'title', 'meta', 'h1', 'intro', 'wijken', 'wijken_tekst', 'kenmerken', 'aanpak', 'kort', 'faq_stad', 'cta_tekst', 'nabije_steden', 'scan', 'bronnen'];
const live = [];
const concept = [];
for (const c of cities) {
  const label = c._file;
  const missing = REQUIRED.filter((k) => c[k] == null || c[k] === '' || (Array.isArray(c[k]) && !c[k].length));
  if (missing.length) { errors.push(`${label}: verplichte velden leeg: ${missing.join(', ')}`); continue; }
  const niche = niches[c.niche];
  if (!niche) { errors.push(`${label}: onbekende niche "${c.niche}"`); continue; }
  if (isExcluded(c.stad)) { errors.push(`${label}: ${c.stad} staat in de uitsluitlijst (config.json → uitgesloten)`); continue; }
  if (!['live', 'concept'].includes(c.status)) { errors.push(`${label}: status moet "live" of "concept" zijn`); continue; }
  if (!REGIO[c.regio]) { errors.push(`${label}: regio moet ${Object.keys(REGIO).join(' of ')} zijn`); continue; }
  const scanPath = `seo/${c.scan}`;
  const hasScan = exists(scanPath);
  if (c.status === 'live' && !hasScan) { errors.push(`${label}: staat op live maar ${scanPath} ontbreekt. Zet hem in QUEUE.md op wacht-op-scan.`); continue; }
  const rows = parseScan(hasScan ? scanPath : 'seo/scans/_voorbeeld.csv');
  // Normaal de top 3; toont Maps er maar 2 (zoals in Boxtel), dan die 2. Minder kan niet.
  if (rows.length < 2) errors.push(`${scanPath}: minimaal 2 rijen nodig (de top 3, of 2 als Maps er niet meer toont), nu ${rows.length}`);
  const missingCols = SCAN_COLS.filter((k) => !(k in (rows[0] || {})));
  if (missingCols.length) { errors.push(`${scanPath}: kolommen ontbreken: ${missingCols.join(', ')} (zie scans/_TEMPLATE.csv)`); continue; }
  // Optionele kolom type_bedrijf: hoofdcategorie in Maps.
  const foutType = rows.filter((r) => 'type_bedrijf' in r && !TYPE_BEDRIJF.includes(r.type_bedrijf.toLowerCase()));
  if (foutType.length) { errors.push(`${scanPath}: type_bedrijf moet ${TYPE_BEDRIJF.join('/')} zijn (of de kolom weglaten)`); continue; }
  const rec = { c, niche, info: cityInfo(c, niche), scan: analyseScan(rows, c.stad), voorbeeld: !hasScan };
  if (rec.voorbeeld) rec.scan.zoekterm = fillTokens(niche.zoekterm, { stad: c.stad.toLowerCase() });
  (c.status === 'live' ? live : concept).push(rec);
}
// Live zonder publicatiedatum: vandaag invullen in de JSON.
for (const { c } of live) {
  if (!c.gepubliceerd) {
    const { _file, ...data } = c;
    data.gepubliceerd = today(); data.gewijzigd = data.gewijzigd || today();
    fs.writeFileSync(path.join(ROOT, _file), JSON.stringify(data, null, 2) + '\n');
    c.gepubliceerd = data.gepubliceerd; c.gewijzigd = data.gewijzigd;
    console.log(`  ${_file}: gepubliceerd = ${c.gepubliceerd}`);
  }
}

// Kansen-zinnen kiezen: live op volgorde van publicatie, dan concepten (zie kansen.mjs).
// Steden zonder vastgelegde keuze: bestaande pagina's eerst, dan op publicatiedatum en slug.
const bestond = (r) => (exists(r.info.file) ? 0 : 1);
live.sort((a, b) => bestond(a) - bestond(b) || String(a.c.gepubliceerd).localeCompare(String(b.c.gepubliceerd)) || a.c.slug.localeCompare(b.c.slug));
for (const r of kiesKansen([...live, ...concept])) {
  if (r.c.status !== 'live') continue; // concepten leggen nog niets vast
  const { _file, ...data } = r.c;
  fs.writeFileSync(path.join(ROOT, _file), JSON.stringify(data, null, 2) + '\n');
}

const liveArticles = articles.filter((a) => a.status === 'live');
const conceptArticles = articles.filter((a) => a.status !== 'live');

if (errors.length) bail();

// ── 2. Stadspagina's renderen ───────────────────────────────────────────────
const partials = {
  ...Object.fromEntries(['header', 'footer', 'scripts', 'scanblok'].map((n) => [n, read(`templates/partials/${n}.html`).trimEnd()])),
  ...pakketPartials(), // prijsblokken uit seo/config.json (zie pakketten.mjs)
};
// Footer-kolom "Werkgebied" met de live lokale pagina's (LOKAAL-PLAN.md §6). Vóór het renderen, zodat elke pagina dezelfde footer krijgt.
const L = loadLokaal();
if (L) {
  const lokaalLive = L.paginas.filter((p) => p.status === 'live');
  const lnk = (href, label) => `          <li><a class="text-slate-300 transition hover:text-white" href="${href}">${esc(label)}</a></li>`;
  const kolom = `
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Werkgebied</p>
        <p class="mt-4 text-sm text-slate-300">Heel Nederland en België</p>
        <details class="voetplaatsen">
        <summary>Toon plaatsen</summary>
        <ul class="mt-4 space-y-2.5 text-sm">
${[...lokaalLive.map((o) => lnk(o.url, fillTokens(o.dienst.anker_plaats, { plaats: o.plaats.plaats }))), lnk('/werkgebied', 'Alle plaatsen')].join('\n')}
        </ul>
        </details>
      </div>
      `;
  const src = read('templates/partials/footer.html');
  const out = replaceBetween(src, '<!-- WERKGEBIED:START -->', '<!-- WERKGEBIED:END -->', kolom, 'templates/partials/footer.html');
  if (out !== src) fs.writeFileSync(path.join(ROOT, 'templates/partials/footer.html'), out);
  partials.footer = out.trimEnd();
}
const fillPartials = (src) => src.replace(/<!-- partial:(\w+) -->[\s\S]*?<!-- \/partial:\1 -->/g, (m, n) => {
  if (!partials[n]) { errors.push(`onbekende partial "${n}"`); return m; }
  return `<!-- partial:${n} -->\n${partials[n]}\n<!-- /partial:${n} -->`;
});
const CSS_LINK = '<link rel="stylesheet" href="/assets/app.css">';
const appCss = read('assets/app.css').trim();
const inlineCss = (src) => src
  .replace(CSS_LINK, '<!-- css:app --><!-- /css:app -->')
  .replace(/<!-- css:app -->[\s\S]*?<!-- \/css:app -->/, () => `<!-- css:app --><style>${appCss}</style><!-- /css:app -->`);
/** Lichte secties wisselen vanzelf af: wit, lichtgrijs, wit. De donkere .hero en secties met data-vast tellen niet mee. */
const wissel = (src) => { let n = 0; return src.replace(/(<(?:section|div)\b[^>]*\bclass="deel)( grijs)?(?=[" ])([^>]*>)/g, (m, a, g, c) => (/\sdata-vast\b/.test(m) ? m : `${a}${n++ % 2 ? ' grijs' : ''}${c}`)); };
/** Titel voor delen (og:title, twitter:title): altijd de <title> van de pagina. Pas dus alleen de <title> aan. */
const deelTitel = (html) => {
  const titel = (html.match(/<title>([^<]*)<\/title>/) || [])[1]?.trim().replace(/"/g, '&quot;');
  return titel ? html.replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")/g, (_, a, b) => a + titel + b) : html;
};
const finish = (html) => deelTitel(wissel(inlineCss(fillPartials(html))));

const cityTpl = read('seo/templates/city.html');
/** Alinea's met inline opmaak en links ([tekst](/url)). */
const psMd = (arr) => asParagraphs(arr).map((t) => `<p>${mdInline(fillTokens(t))}</p>`).join('\n        ');
const ps = (arr, cls = '') => asParagraphs(arr).map((t) => `<p${cls ? ` class="${cls}"` : ''}>${esc(fillTokens(t))}</p>`).join('\n        ');

// OG-afbeelding per kennisartikel (img/og/kennis-{slug}.jpg, regels uit frontmatter "og"); zonder "og" de standaard.
function articleOg(a) {
  if (!Array.isArray(a.og)) return OG;
  const rel = `img/og/kennis-${a.slug}.jpg`;
  if (!exists(rel)) {
    try { execFileSync('python', ['seo/scripts/og.py', a.slug], { cwd: ROOT, stdio: 'inherit' }); }
    catch { errors.push(`${rel} ontbreekt en seo/scripts/og.py kon niet draaien (Python + Pillow nodig)`); }
  }
  return `${SITE}/${rel}`;
}

// OG-afbeelding per stad (img/og/{niche}-{slug}.jpg); ontbreekt hij, dan maakt og.py hem aan.
function cityOg(c) {
  const rel = `img/og/${c.niche}-${slugify(c.slug)}.jpg`;
  if (!exists(rel)) {
    try { execFileSync('python', ['seo/scripts/og.py', c.slug], { cwd: ROOT, stdio: 'inherit' }); }
    catch { errors.push(`${rel} ontbreekt en seo/scripts/og.py kon niet draaien (Python + Pillow nodig)`); }
  }
  return `${SITE}/${rel}`;
}

const ANKERS = [
  (n, stad) => `Maps-scan voor ${n.meervoud} in ${stad}`,
  (n, stad) => `Bekijk de kansen voor ${n.meervoud} in ${stad}`,
  (n, stad) => `Zo staan ${n.meervoud} in ${stad} ervoor`,
];
const anker = (niche, stad, i) => ANKERS[i % ANKERS.length](niche, stad);

function buildCity({ c, niche, info, scan, voorbeeld, kansen }, isPreview) {
  const faqStad = c.faq_stad.map((f) => ({ vraag: f.vraag, antwoord: fillTokens(f.antwoord) }));
  const liveSlugs = new Map(live.filter((r) => r.c.niche === c.niche && r.c.slug !== c.slug).map((r) => [slugify(r.c.slug), r]));
  // "Ook bekeken": alleen steden uit dezelfde regio, nabije_steden eerst (op volgorde van afstand), daarna de rest van de regio.
  const regioSlugs = [...liveSlugs.keys()].filter((s) => liveSlugs.get(s).c.regio === c.regio).sort();
  const andere = [...c.nabije_steden.map(slugify).filter((s) => regioSlugs.includes(s)), ...regioSlugs]
    .filter((s, i, a) => a.indexOf(s) === i).slice(0, 4).map((s) => liveSlugs.get(s));
  // Ankerteksten voor "Ook bekeken" wisselen per link (en per pagina), zodat hetzelfde anker niet steeds terugkomt.
  const ankerBasis = [...c.slug].reduce((n, ch) => n + ch.charCodeAt(0), 0);
  const t = scan.tellingen;
  const tegel = (waarde, label) => `<div class="rounded-2xl border border-white/10 bg-slate-950/60 p-5"><p class="font-display text-3xl font-bold text-white">${esc(waarde)}</p><p class="mt-1 text-xs text-slate-400">${esc(label)}</p></div>`;
  const jsonld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Service', '@id': `${info.canonical}#service`, name: c.h1, serviceType: niche.serviceType, url: info.canonical,
      provider: { '@id': `${SITE}/#organization` },
      areaServed: { '@type': 'City', name: c.stad, ...(c.wikidata || c.wikipedia ? { sameAs: [c.wikidata, c.wikipedia].filter(Boolean) } : {}) },
      // Wijken en kernen van de pagina; sameAs alleen als er een eenduidig Wikidata-item is (seo/cities: wijken_wikidata).
      mentions: c.wijken.map((w) => ({ '@type': 'Place', name: w, ...(c.wijken_wikidata?.[w] ? { sameAs: c.wijken_wikidata[w] } : {}) })),
      audience: { '@type': 'BusinessAudience', name: niche.meervoud }, offers },
    breadcrumb([['Home', `${SITE}/`], [niche.pijlerTitel, `${SITE}${niche.pijlerUrl}`], [c.stad, info.canonical]]),
    faqPage(faqStad),
  ] };
  return finish(render(cityTpl, {
    ...sharedVars,
    slug: c.slug, title: c.title, meta: c.meta, h1: c.h1, stad: c.stad, canonical: info.canonical,
    ogImage: cityOg(c),
    scanUrl: `/website-scan?bron=${info.slug}`,
    robotsMeta: isPreview ? noindex : '',
    voorbeeldBanner: voorbeeld ? voorbeeldBanner : '',
    pijlerUrl: niche.pijlerUrl, pijlerTitel: niche.pijlerTitel, seoPijlerUrl: niche.seoPijlerUrl, nicheMeervoud: niche.meervoud,
    whatsappUrl: waUrl(`Hoi Jeannot, ik ben ${niche.enkelvoud} in ${c.stad} en wil graag een gratis Maps-scan.`),
    jsonld: jsonldStr(jsonld),
    introHtml: ps(c.intro),
    scanSamenvatting: scan.samenvatting,
    scanDatum: datumLeesbaar(scan.datum),
    scanTegelsHtml: [
      tegel(scan.gemReviews, `gemiddeld aantal reviews top ${scan.n}`),
      tegel(scan.gemScore ?? 'geen', 'gemiddelde score'),
      tegel(`${t.website}/${scan.n}`, 'met eigen website'),
      tegel(`${t.plaats}/${scan.n}`, "met pagina's per plaats of wijk"),
      tegel(`${t.reageert}/${scan.n}`, 'reageert op reviews'),
      tegel(scan.gemFotos, "gemiddeld aantal foto's"),
    ].join('\n          '),
    kansenHtml: kansen.map((k) => `<li class="flex gap-3"><span class="text-emerald-400">+</span><span>${esc(k)}</span></li>`).join('\n            '),
    wijkenHtml: c.wijken.map((w) => `<li class="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200">${esc(w)}</li>`).join('\n      '),
    wijkenTekstHtml: psMd(c.wijken_tekst),
    kenmerkenHtml: psMd(c.kenmerken),
    aanpakHtml: c.aanpak.map((x, i) => `<li class="reveal rounded-3xl border ${i === c.aanpak.length - 1 ? 'border-emerald-400/20' : 'border-white/5'} card-sheen p-8">
        <span class="font-display text-4xl font-bold ${i === c.aanpak.length - 1 ? 'text-emerald-400/40' : 'text-electric-500/40'}">0${i + 1}</span>
        <h3 class="mt-4 font-display text-xl font-bold text-white">${esc(x.titel)}</h3>
        <p class="mt-3 text-slate-400">${mdInline(fillTokens(x.tekst))}</p>
      </li>`).join('\n      '),
    kortHtml: mdInline(fillTokens(c.kort)),
    faqStadHtml: faqStad.map(faqItemHtml).join('\n      '),
    ctaTekst: fillTokens(c.cta_tekst),
    andereStedenHtml: andere.length
      ? `<p class="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">Ook bekeken</p>
    <ul class="mt-5 flex flex-wrap justify-center gap-3">
      ${andere.map((r, i) => `<li><a href="${r.info.url}" class="link">${esc(anker(niche, r.c.stad, ankerBasis + i))}</a></li>`).join('\n      ')}
    </ul>`
      : `<p class="text-slate-400">Meer steden volgen. Intussen staat de hele aanpak op <a href="${niche.pijlerUrl}" class="link">${esc(niche.pijlerTitel.toLowerCase())}</a>.</p>`,
  }));
}

// Alle live steden worden elke run opnieuw gebouwd ("Ook bekeken", links, sitemap kloppen dan overal).
// Verandert de inhoud van een bestaande pagina (inline CSS niet meegerekend), dan wordt "gewijzigd" vandaag.
// Regeleinden gelijktrekken: na een git-checkout staan pagina's soms in CRLF, en dat is geen inhoudelijke wijziging.
const zonderCss = (h) => h.replace(/\r\n/g, '\n').replace(/<!-- css:app -->[\s\S]*?<!-- \/css:app -->/, '');
for (const r of live) {
  const html = buildCity(r, false);
  const oud = exists(r.info.file) ? read(r.info.file) : null;
  if (oud !== null && zonderCss(oud) !== zonderCss(html) && r.c.gewijzigd !== today()) {
    const { _file, ...data } = r.c;
    data.gewijzigd = today();
    fs.writeFileSync(path.join(ROOT, _file), JSON.stringify(data, null, 2) + '\n');
    r.c.gewijzigd = data.gewijzigd;
    console.log(`  ${_file}: gewijzigd = ${data.gewijzigd}`);
  }
  write(r.info.file, html);
  console.log(`✓ ${r.info.url}`);
}
fs.rmSync(path.join(ROOT, PREVIEW_DIR), { recursive: true, force: true });
for (const r of concept) {
  write(`${PREVIEW_DIR}/${r.info.file}`, buildCity(r, true));
  console.log(`◌ concept → ${PREVIEW_DIR}/${r.info.file}${r.voorbeeld ? '  (VOORBEELDDATA: scan ontbreekt)' : ''}`);
}

// ── 3. Kennisartikelen ────────────────────────────────────────────────────────
// Inline opmaak (alinea's, lijsten, tabelcellen): `code`, **vet**, *cursief* of _cursief_ en [tekst](/url).
// Code en links gaan eerst in een placeholder, zodat er binnen code of in een URL niets wordt opgemaakt.
function mdInline(s) {
  const stukken = [];
  const bewaar = (html) => `\u0000${stukken.push(html) - 1}\u0000`;
  const opmaak = (t) => esc(t)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=\S)([^*]*?\S)\*(?![*\w])/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_(?=\S)([^_]*?\S)_(?!\w)/g, '$1<em>$2</em>');
  const tekst = String(s)
    .replace(/`([^`]+)`/g, (_, c) => bewaar(`<code>${esc(c)}</code>`))
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, url) => bewaar(`<a href="${esc(url)}" class="link">${opmaak(t)}</a>`));
  const herstel = (h) => h.replace(/\u0000(\d+)\u0000/g, (_, i) => herstel(stukken[i]));
  return herstel(opmaak(tekst));
}

// GFM-tabel: kopregel, scheidingsregel (|---|; :--- links, ---: rechts, :---: midden) en rijen.
// Opmaak zoals de pakkettentabel (seo/scripts/pakketten.mjs): scrollt horizontaal als hij te breed is.
const TABEL_SCHEIDING = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
function tabelCellen(rij) {
  let r = rij.trim();
  if (r.startsWith('|')) r = r.slice(1);
  if (r.endsWith('|') && !r.endsWith('\\|')) r = r.slice(0, -1);
  return r.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}
const tabelStart = (kop, scheiding) => kop.includes('|') && scheiding.includes('|') && TABEL_SCHEIDING.test(scheiding)
  && tabelCellen(kop).length === tabelCellen(scheiding).length;
const UITLIJNING = { links: '', midden: ' class="midden"', rechts: ' class="rechts"' };
function tabel(rijen) {
  const kop = tabelCellen(rijen[0]);
  const lijn = tabelCellen(rijen[1]).map((c) => UITLIJNING[c.startsWith(':') && c.endsWith(':') ? 'midden' : c.endsWith(':') ? 'rechts' : 'links']);
  const cel = (tag, c, i) => `<${tag}${tag === 'th' ? ' scope="col"' : ''}${lijn[i]}>${mdInline(c)}</${tag}>`;
  const rows = rijen.slice(2).map((r) => {
    const c = tabelCellen(r);
    return `<tr>${kop.map((_, i) => cel('td', c[i] ?? '', i)).join('')}</tr>`;
  });
  return `<div class="tabel${kop.length >= 3 ? ' breed' : ''}" tabindex="0" role="region" aria-label="Tabel">
        <table>
          <thead><tr>${kop.map((c, i) => cel('th', c, i)).join('')}</tr></thead>
          <tbody>${rows.join('')}</tbody>
        </table>
      </div>`;
}

function markdown(md) {
  const out = [];
  const blok = (lines) => {
    if (!lines.length) return;
    const t = lines.findIndex((l, i) => i + 1 < lines.length && tabelStart(l, lines[i + 1]));
    if (t !== -1) {
      let eind = t + 2;
      while (eind < lines.length && lines[eind].includes('|')) eind++;
      blok(lines.slice(0, t));
      out.push(tabel(lines.slice(t, eind)));
      blok(lines.slice(eind));
      return;
    }
    const h = lines[0].match(/^(#{2,3})\s+(.*)$/);
    if (h && lines.length === 1) {
      out.push(h[1] === '##'
        ? `<h2>${mdInline(h[2])}</h2>`
        : `<h3>${mdInline(h[2])}</h3>`);
      return;
    }
    if (lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l))) {
      const tag = /^\s*\d+\./.test(lines[0]) ? 'ol' : 'ul';
      out.push(tag === 'ol' ? '<ol>' : '<ul class="vink">');
      for (const l of lines) {
        const txt = l.replace(/^\s*([-*]|\d+\.)\s+/, '');
        const box = txt.match(/^\[( |x)\]\s+(.*)$/);
        out.push(tag === 'ol' ? `<li>${mdInline(txt)}</li>`
          : `<li${box ? ' class="leeg"' : ''}>${mdInline(box ? box[2] : txt)}</li>`);
      }
      out.push(`</${tag}>`);
      return;
    }
    out.push(`<p>${mdInline(lines.join(' '))}</p>`);
  };
  for (const block of fillTokens(md).split(/\r?\n\s*\r?\n/)) blok(block.split(/\r?\n/).filter((l) => l.trim()));
  return out.join('\n      ');
}

const articleTpl = read('seo/templates/article.html');
// Kop van een artikel: altijd de publicatiedatum; "bijgewerkt op" alleen als dateModified later is (een inhoudelijke wijziging).
const datumRegel = (a) => {
  const pub = `gepubliceerd op <time datetime="${a.datePublished}">${datumLeesbaar(a.datePublished)}</time>`;
  return a.dateModified && a.dateModified > a.datePublished
    ? `${pub} &middot; bijgewerkt op <time datetime="${a.dateModified}">${datumLeesbaar(a.dateModified)}</time>`
    : pub;
};
const glazen = niches.glazenwasser;
function buildArticle(a, isPreview) {
  const faq = Array.isArray(a.faq) ? a.faq.map((f) => ({ vraag: f.vraag, antwoord: fillTokens(f.antwoord) })) : [];
  const rel = (a.gerelateerd || []).map((s) => liveArticles.find((x) => x.slug === s)).filter(Boolean).slice(0, 2);
  const graph = [
    { '@type': 'Article', '@id': `${a.canonical}#article`, headline: a.h1, description: a.meta, url: a.canonical, inLanguage: 'nl-NL',
      datePublished: a.datePublished, dateModified: a.dateModified || a.datePublished, image: OG,
      author: { '@type': 'Person', name: config.bedrijf.eigenaar }, publisher: { '@id': `${SITE}/#organization` },
      mainEntityOfPage: a.canonical },
    breadcrumb([['Home', `${SITE}/`], ['Kennis', `${SITE}/kennis/`], [a.h1, a.canonical]]),
  ];
  if (faq.length) graph.push(faqPage(faq));
  return finish(render(articleTpl, {
    ...sharedVars,
    slug: a.slug, title: a.title, meta: a.meta, h1: a.h1, canonical: a.canonical,
    robotsMeta: isPreview ? noindex : '',
    scanUrl: `/website-scan?bron=kennis-${a.slug}`,
    ogImage: articleOg(a),
    jsonld: jsonldStr({ '@context': 'https://schema.org', '@graph': graph }),
    pijlerUrl: glazen.pijlerUrl, pijlerTitel: glazen.pijlerTitel, seoPijlerUrl: glazen.seoPijlerUrl, seoPijlerTitel: glazen.seoPijlerTitel,
    auteur: config.bedrijf.eigenaar, datumRegel: datumRegel(a),
    bodyHtml: markdown(a.body),
    faqHtml: faq.length ? `<section class="deel">
  <div class="w leeskolom">
    <h2>Veelgestelde vragen</h2>
    <div class="vragen" style="margin-top:2rem">
      ${faq.map(faqItemHtml).join('\n      ')}
    </div>
  </div>
</section>` : '',
    gerelateerdHtml: rel.length ? `<h3 style="margin-top:3rem">Lees ook</h3>
      <ul style="display:grid;gap:.75rem;margin-top:1rem">${rel.map((r) => `<li><a href="${r.url}" class="link">${esc(r.h1)}</a></li>`).join('')}</ul>` : '',
  }));
}
for (const a of liveArticles) { write(a.file, buildArticle(a, false)); console.log(`✓ ${a.url}`); }
for (const a of conceptArticles) { write(`${PREVIEW_DIR}/${a.file}`, buildArticle(a, true)); console.log(`◌ concept → ${PREVIEW_DIR}/${a.file}`); }

// Overzichtspagina /kennis/ met alle live artikelen (nieuwste eerst). Zonder live artikelen geen pagina.
if (liveArticles.length) {
  const canonical = `${SITE}/kennis/`;
  const lijst = [...liveArticles].sort((a, b) => String(b.datePublished).localeCompare(String(a.datePublished)));
  const jsonld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CollectionPage', '@id': `${canonical}#pagina`, name: 'Kennis', url: canonical, inLanguage: 'nl-NL',
      publisher: { '@id': `${SITE}/#organization` },
      mainEntity: { '@type': 'ItemList', itemListElement: lijst.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: a.canonical, name: a.h1 })) } },
    breadcrumb([['Home', `${SITE}/`], ['Kennis', canonical]]),
  ] };
  write('kennis/index.html', finish(render(read('seo/templates/kennis-index.html'), {
    ...sharedVars,
    title: 'Kennis: websites en lokale SEO | Stam Core',
    meta: 'Praktische artikelen over je Google Bedrijfsprofiel, reviews, je website en lokale SEO. Geschreven door een ondernemer die zelf een servicebedrijf runt.',
    h1: 'Kennis',
    canonical, robotsMeta: '',
    scanUrl: '/website-scan?bron=kennis',
    pijlerUrl: glazen.pijlerUrl, pijlerTitel: glazen.pijlerTitel, seoPijlerUrl: glazen.seoPijlerUrl, seoPijlerTitel: glazen.seoPijlerTitel,
    jsonld: jsonldStr(jsonld),
    artikelenHtml: lijst.map((a) => `<div>
      <p class="klein"><time datetime="${a.datePublished}">${datumLeesbaar(a.datePublished)}</time></p>
      <h2>${esc(a.h1)}</h2>
      <p>${esc(a.meta)}</p>
      <p style="margin-top:.75rem"><a href="${a.url}" class="link" aria-label="Lees het artikel: ${esc(a.h1)}">Lees het artikel</a></p>
    </div>`).join('\n    '),
  })));
  console.log('✓ /kennis/');
}


const kennisList = (niche) => liveArticles.length ? `
<!-- ================= KENNIS (gegenereerd) ================= -->
<section id="kennis" class="deel">
  <div class="w scheef">
    <div class="kop">
      <p class="label">Kennis</p>
      <h2>Kennis voor ${esc(niche.meervoud)}</h2>
    </div>
    <ul class="rijen">
${liveArticles.map((a) => `      <li><a href="${a.url}" class="link">${esc(a.h1)}</a></li>`).join('\n')}
    </ul>
  </div>
</section>
` : '';

// ── 4. SEO-pijler ───────────────────────────────────────────────────────────
const seoTpl = read('seo/templates/seo-pijler.html');
for (const niche of Object.values(niches)) {
  if (!niche.seo_pijler_faq) continue;
  const canonical = `${SITE}${niche.seoPijlerUrl}`;
  const faq = niche.seo_pijler_faq.map((f) => (f.ref ? resolvePool(niche, [f.ref])[0] : { vraag: f.vraag, antwoord: fillTokens(f.antwoord) })).filter(Boolean);
  const title = `${niche.seoPijlerTitel} | Stam Core`;
  const meta = `Gevonden worden per plaats en in Google Maps, uitgelegd door een glazenwasser. Reviews, Bedrijfsprofiel en pagina's per wijk. Vanaf ${TOKENS.vanaf_pm} per maand.`;
  const jsonld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Service', '@id': `${canonical}#service`, name: niche.seoPijlerTitel, serviceType: niche.serviceType, url: canonical,
      provider: { '@id': `${SITE}/#organization` }, areaServed: { '@type': 'Country', name: 'Nederland' },
      audience: { '@type': 'BusinessAudience', name: niche.meervoud }, offers },
    breadcrumb([['Home', `${SITE}/`], [niche.pijlerTitel, `${SITE}${niche.pijlerUrl}`], ['Lokale SEO', canonical]]),
    faqPage(faq),
  ] };
  const file = `${niche.seoPijlerUrl.replace(/^\//, '')}.html`;
  write(file, finish(render(seoTpl, {
    ...sharedVars, title, meta, h1: 'Gevonden worden in de wijken waar je al rijdt', canonical,
    pijlerUrl: niche.pijlerUrl, pijlerTitel: niche.pijlerTitel,
    scanUrl: `/website-scan?bron=${niche.seoPijlerUrl.slice(1)}`,
    whatsappUrl: waUrl(`Hoi Jeannot, ik ben ${niche.enkelvoud} en wil graag een gratis Maps-scan van mijn plaats.`),
    jsonld: jsonldStr(jsonld),
    faqHtml: faq.map(faqItemHtml).join('\n      '),
    kennisHtml: kennisList(niche),
  })));
  console.log(`✓ ${niche.seoPijlerUrl}`);
}

// ── 4b. Lokaal spoor (LOKAAL-PLAN.md): pijlers, /werkgebied en dienst × plaats ─────────
if (L) {
  const lokaalTpl = read('seo/templates/lokaal.html');
  const paras = (arr) => asParagraphs(arr).map((t) => `<p>${mdInline(fillTokens(t))}</p>`).join('\n        ');
  const kop = (label, h2) => `<div class="kop">
      <p class="label">${esc(label)}</p>
      <h2>${esc(h2)}</h2>
    </div>`;
  /** Kop links, de rest rechts. `inner` is een kop() met precies één blok erachter. */
  const sectie = (inner, { uniek = false, id = '' } = {}) => `${uniek ? '<!-- uniek -->\n' : ''}<section${id ? ` id="${id}"` : ''} class="deel">
  <div class="w scheef">
    ${inner}
  </div>
</section>${uniek ? '\n<!-- /uniek -->' : ''}`;
  const knoppen = (scanUrl, wa) => `<div class="knoppen">
        <a href="${scanUrl}" class="knop">Doe de gratis website-scan</a>
        <a href="${wa}" target="_blank" rel="noopener" class="knop open">App via WhatsApp</a>
      </div>`;
  const hero = ({ crumbs, h1, intro, scanUrl, wa, na = '' }) => `<section class="hero">
  <div class="w">
    <!-- uniek -->
    <nav aria-label="Broodkruimel" class="kruimel">
      ${crumbs.map(([n, u]) => (u ? `<a href="${u}">${esc(n)}</a>` : esc(n))).join(' <span>/</span> ')}
    </nav>
    <h1>${esc(h1)}</h1>
    <div class="intro">
        ${paras(intro)}
    </div>
    <!-- /uniek -->
    ${knoppen(scanUrl, wa)}${na}
  </div>
</section>`;
  // Zoekbalk op /lokale-seo: wat een klant intikt. Kiezen werkt zonder script.
  const ZOEKVAK = ['kapper', 'hovenier', 'installateur', 'schilder', 'rijschool'];
  const zoekbalk = `
    <div class="zoeker">
      <h2>Zo zoekt je klant</h2>
      <p class="zoekbalk"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5.5 5.5"/></svg><span>${ZOEKVAK.map((v) => `<span data-vak="${v}">${v}</span>`).join('')} bij mij in de buurt</span></p>
      <fieldset>
        <legend>Wat doe jij?</legend>
        ${ZOEKVAK.map((v, i) => `<label><input type="radio" name="zoekvak" value="${v}"${i ? '' : ' checked'}><span>${v[0].toUpperCase()}${v.slice(1)}</span></label>`).join('\n        ')}
      </fieldset>
    </div>`;
  const rijen = (items, tag = 'ul') => `<${tag} class="rijen">
      ${items.join('\n      ')}
    </${tag}>`;
  const krijgHtml = (x) => sectie(`${kop(x.kort, fillTokens(x.krijg_titel))}
    ${rijen(x.krijg.map((k) => `<li>
        <h3>${esc(k.titel)}</h3>
        <p>${esc(fillTokens(k.tekst))}</p>
      </li>`))}`);
  // Voorbeeld van een plaatspagina op /lokale-seo: echte pagina van Jeannots eigen bedrijf, bewust zonder cijfers.
  const EXTERN = 'target="_blank" rel="noopener" class="link"';
  const voorbeeldPagina = `<!-- branche-ok -->
<section id="voorbeeld" class="deel">
  <div class="w">
    <h2>Zo ziet zo'n pagina eruit</h2>
    <p class="groot" style="margin-top:1.25rem">Deze is van mijn eigen bedrijf, Kustermans Glas &amp; Gevelreiniging. Eén dienst en één plaats, op één pagina.</p>
    <div class="paginavoorbeeld">
      <a href="https://kustermans-reiniging.nl/diensten/gevelreiniging/oosterhout/" target="_blank" rel="noopener" class="kader"><img src="/img/seo-pagina-1200.webp" srcset="/img/seo-pagina-640.webp 640w, /img/seo-pagina-1200.webp 1200w" sizes="(min-width: 1280px) 700px, (min-width: 1024px) 56vw, calc(100vw - 3rem)" width="1200" height="750" loading="lazy" decoding="async" alt="Bekijk de pagina Gevelreiniging in Oosterhout van Kustermans Glas &amp; Gevelreiniging"></a>
      <ul class="rijen">
        <li><h3>Dienst en plaats in de kop</h3><p>Je ziet meteen wat je krijgt en waar.</p></li>
        <li><h3>Tekst die alleen hier klopt</h3><p>De bedrijventerreinen Weststad, Vijf Eiken en Statendam staan er met naam in.</p></li>
        <li><h3>Vragen met een antwoord</h3><p>Zoals: beschadigt gevelreiniging mijn metselwerk niet?</p></li>
        <li><h3>Meteen een knop</h3><p>Bovenaan vraag je een offerte aan of stuur je een appje.</p></li>
      </ul>
    </div>
    <p style="margin-top:2rem">Hetzelfde idee in een ander vak: <a href="https://toilethelden.nl/mobiel-toilet-huren-raamsdonksveer" ${EXTERN}>mobiel toilet huren in Raamsdonksveer</a> van Toilethelden en <a href="https://nestvrij.nl/werkgebied/breda/" ${EXTERN}>vogelwering in Breda</a> van Nestvrij.</p>
  </div>
</section>
<!-- /branche-ok -->`;
  const casesLive = L.cases.filter((c) => c.status === 'mag');
  const casesHtml = `<!-- branche-ok -->
${sectie(`${kop('Uit de praktijk', 'Recent werk')}
    <div>
    ${rijen(casesLive.map((c) => `<li>
        <h3>${esc(c.naam)}</h3>
        <p>${esc(c.tekst)}</p>
        <p><a href="${c.url}" class="link" aria-label="Bekijk de case: ${esc(c.naam)}">Bekijk de case</a></p>
      </li>`))}
    <p style="margin-top:1rem">Benieuwd wat klanten over Stam Core zeggen? <a href="${L.bedrijfsprofiel}" target="_blank" rel="noopener" class="link">Lees de reviews op Google</a>.</p>
    </div>`)}
<!-- /branche-ok -->`;
  const prijzenHtml = (x) => (x.vereist_prijs && config.prijzen[x.vereist_prijs] == null
    ? sectie(`${kop('Kosten', 'Wat het kost')}
    <div>
      <p>Het beheer spreken we per opdracht af, afhankelijk van je werkgebied en het aantal campagnes. Het advertentiebudget betaal je apart en rechtstreeks aan Google.</p>
      <p>Heb je nog geen website, of past je site niet bij je advertenties? Bekijk dan de <a href="/prijzen" class="link">pakketten en prijzen</a> voor een website.</p>
    </div>`)
    : `<section class="deel">
  <div class="w">
    ${kop('Prijzen', 'Wat het kost')}
    <!-- partial:pakketcompact --><!-- /partial:pakketcompact -->
  </div>
</section>`);
  const faqHtml = (plaatsFaq, pool) => sectie(`${kop('Vragen', 'Veelgestelde vragen')}
    <div class="vragen">
      <!-- uniek -->
      ${plaatsFaq.map(faqItemHtml).join('\n      ')}
      <!-- /uniek -->
      ${pool.map(faqItemHtml).join('\n      ')}
    </div>`);
  // Plaatsspecifiek: werkwijze, voorbeelden per soort bedrijf en de concurrentie in Google (eigen meting, zie bronnen).
  const aanpakHtml = (p, d) => sectie(`${kop('Werkwijze', d.aanpak_titel)}
    ${rijen(d.aanpak.map((k, i) => `<li>
        <h3>${i + 1}. ${esc(k.titel)}</h3>
        <p>${mdInline(fillTokens(k.tekst))}</p>
      </li>`), 'ol')}`, { uniek: true });
  const voorbeeldenHtml = (d) => sectie(`${kop('Voorbeelden', d.voorbeelden_titel)}
    ${rijen(d.voorbeelden.map((k) => `<li>
        <h3>${esc(k.titel)}</h3>
        <p>${mdInline(fillTokens(k.tekst))}</p>
      </li>`))}`, { uniek: true });
  const zoekHtml = (d) => sectie(`${kop('Concurrentie', d.zoek_titel)}
    <div>
        ${paras(d.zoek)}
        <p>${mdInline(fillTokens(d.kort))}</p>
    </div>`, { uniek: true });
  const faqFill = (arr) => (arr || []).map((f) => ({ vraag: fillTokens(f.vraag), antwoord: fillTokens(f.antwoord) }));
  const ctaHtml = (titel, tekst, scanUrl, wa) => `<section class="deel">
  <div class="w scheef">
    <!-- uniek -->
    <h2>${esc(titel)}</h2>
    <div>
      <p class="groot">${esc(fillTokens(tekst))}</p>
      <!-- /uniek -->
      ${knoppen(scanUrl, wa)}
      <p>Of bel <a href="tel:${config.bedrijf.telefoonIntl}" class="link">${esc(config.bedrijf.telefoon)}</a>. Langskomen kan in ${esc(config.bedrijf.plaats)}, op afspraak.</p>
    </div>
  </div>
</section>`;
  const linkItem = (href, label) => `<li><a href="${href}" class="link">${esc(label)}</a></li>`;
  const livePaginas = L.paginas.filter((p) => p.status === 'live');
  const lokaalPage = ({ title, meta, canonical, jsonld, mainHtml, preview = false }) => finish(render(lokaalTpl, {
    ...sharedVars, slug: '', title, meta: fillTokens(meta), canonical, robotsMeta: preview ? noindex : '', ogImage: OG, jsonld: jsonldStr(jsonld), mainHtml,
  }));
  const plaatsCity = (p) => ({ '@type': 'City', name: p.plaats, sameAs: [p.wikidata, p.wikipedia].filter(Boolean) });

  // Dienst × plaats
  for (const pg of L.paginas) {
    const { plaats: p, dienst: x, d } = pg;
    const preview = pg.status !== 'live';
    const scanUrl = `/website-scan?bron=${pg.slug}`;
    const wa = waUrl(`Hoi Jeannot, ik heb een bedrijf in ${p.plaats} en heb een vraag over ${x.wa_onderwerp}.`);
    // Alleen eigen vragen: het vaste aanbod en de prijzen staan op /prijzen en de pijler, niet op elke plaatspagina.
    const faqPlaats = faqFill(d.faq_plaats);
    const andereDiensten = L.paginas.filter((o) => o.plaats === p && o !== pg && o.status === 'live');
    const buren = (p.buurplaatsen || []).map((s) => L.paginas.find((o) => o.plaats.slug === s && o.dienst === x && o.status === 'live')).filter(Boolean);
    const jsonld = { '@context': 'https://schema.org', '@graph': [
      { '@type': 'Service', '@id': `${pg.canonical}#service`, name: d.h1, serviceType: x.serviceType, url: pg.canonical,
        provider: { '@id': `${SITE}/#organization` }, areaServed: plaatsCity(p),
        ...(x.vereist_prijs && config.prijzen[x.vereist_prijs] == null ? {} : { offers }) },
      breadcrumb([['Home', `${SITE}/`], [x.pijlerTitel, `${SITE}${x.pijlerUrl}`], [p.plaats, pg.canonical]]),
      faqPage(faqPlaats),
    ] };
    const main = [
      hero({ crumbs: [['Home', '/'], [x.pijlerTitel, x.pijlerUrl], [p.plaats]], h1: d.h1, intro: d.intro, scanUrl, wa }),
      sectie(`${kop('Lokaal', d.lokaal_titel)}
    <div>
        ${paras(d.lokaal)}
        <!-- branche-ok --><p>${mdInline(d.lokaal_eigen)}</p><!-- /branche-ok -->
    </div>`, { uniek: true }),
      sectie(`${kop(p.plaats, d.ondernemen_titel)}
    <div>
        <ul class="kernen">${p.kernen.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>
        ${paras(d.ondernemen)}
    </div>`, { uniek: true }),
      // Pagina's met eigen aanpak/voorbeelden (seo/lokaal/plaatsen); zonder die velden (concepten) de gedeelde blokken.
      ...(d.aanpak ? [aanpakHtml(p, d), voorbeeldenHtml(d), zoekHtml(d)] : [krijgHtml(x), casesHtml, prijzenHtml(x)]),
      faqHtml(faqPlaats, []),
      ctaHtml(d.cta_titel, d.cta, scanUrl, wa),
      `<section class="deel">
  <div class="w scheef">
    <h2>Meer in ${esc(p.plaats)} en omgeving</h2>
    <div>
    <ul class="plaatsen">
      ${[...andereDiensten.map((o) => linkItem(o.url, fillTokens(o.dienst.anker_plaats, { plaats: p.plaats }))),
        ...buren.map((o) => linkItem(o.url, fillTokens(x.anker_plaats, { plaats: o.plaats.plaats }))),
        linkItem('/werkgebied', 'Werkgebied: alle plaatsen'), linkItem(x.pijlerUrl, x.pijlerTitel)].join('\n      ')}
    </ul>
    </div>
  </div>
</section>`,
    ].join('\n\n');
    const html = lokaalPage({ title: d.title, meta: d.meta, canonical: pg.canonical, jsonld, mainHtml: main, preview });
    if (preview) { write(`${PREVIEW_DIR}/${pg.file}`, html); console.log(`◌ concept → ${PREVIEW_DIR}/${pg.file}${pg.geblokkeerd ? `  (wacht op prijs: config.prijzen.${x.vereist_prijs})` : ''}`); }
    else { write(pg.file, html); console.log(`✓ ${pg.url}`); }
  }

  // Pijlers
  for (const pj of L.pijlers) {
    const x = pj.dienst;
    const scanUrl = `/website-scan?bron=${pj.slug}`;
    const wa = waUrl(`Hoi Jeannot, ik heb een vraag over ${x.wa_onderwerp} voor mijn bedrijf.`);
    const faq = [...faqFill(pj.faq), ...faqFill(x.faq_pool)];
    const perPlaats = livePaginas.filter((o) => o.dienst === x);
    const jsonld = { '@context': 'https://schema.org', '@graph': [
      { '@type': 'Service', '@id': `${pj.canonical}#service`, name: x.naam, serviceType: x.serviceType, url: pj.canonical,
        provider: { '@id': `${SITE}/#organization` }, areaServed: [...new Set([...L.plaatsen.filter((p) => p.ring === 1), ...perPlaats.map((o) => o.plaats)])].map(plaatsCity), offers },
      breadcrumb([['Home', `${SITE}/`], [x.naam, pj.canonical]]),
      faqPage(faq),
    ] };
    const main = [
      hero({ crumbs: [['Home', '/'], [x.naam]], h1: fillTokens(pj.h1), intro: pj.intro, scanUrl, wa, na: pj.slug === 'lokale-seo' ? zoekbalk : '' }),
      `<section class="deel">
  <div class="w leeskolom artikel">
      ${markdown(pj.body)}
  </div>
</section>`,
      krijgHtml(x),
      pj.slug === 'lokale-seo' ? voorbeeldPagina : '',
      perPlaats.length ? sectie(`${kop('Per plaats', `${x.naam} bij jou in de buurt`)}
    <ul class="plaatsen">
      ${perPlaats.map((o) => linkItem(o.url, fillTokens(x.anker_plaats, { plaats: o.plaats.plaats }))).join('\n      ')}
      ${linkItem('/werkgebied', 'Het hele werkgebied')}
    </ul>`) : '',
      casesHtml,
      prijzenHtml(x),
      faqHtml([], faq),
      ctaHtml('Even sparren over je bedrijf?', 'Doe de gratis website-scan en zie direct hoe je site ervoor staat. Of bel of app me, dan kijken we samen wat je nodig hebt.', scanUrl, wa),
    ].filter(Boolean).join('\n\n');
    write(pj.file, lokaalPage({ title: pj.title, meta: pj.meta, canonical: pj.canonical, jsonld, mainHtml: main }));
    console.log(`✓ ${pj.url}`);
  }

  // Werkgebied
  {
    const wg = L.werkgebied;
    const jsonld = { '@context': 'https://schema.org', '@graph': [
      { '@type': 'CollectionPage', '@id': `${wg.canonical}#pagina`, name: 'Werkgebied', url: wg.canonical, inLanguage: 'nl-NL',
        publisher: { '@id': `${SITE}/#organization` },
        mainEntity: { '@type': 'ItemList', itemListElement: livePaginas.map((o, i) => ({ '@type': 'ListItem', position: i + 1, url: o.canonical, name: o.d.h1 })) } },
      breadcrumb([['Home', `${SITE}/`], ['Werkgebied', wg.canonical]]),
    ] };
    const ringHtml = L.ringen.map((r) => {
      const links = livePaginas.filter((o) => o.plaats.ring === r.ring);
      return `<div>
        <p class="label">Ring ${r.ring}</p>
        <h3>${esc(r.titel)}</h3>
        <p>${esc(r.tekst)}</p>
        <ul class="kernen">${r.plaatsen.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
        ${links.length ? `<ul class="plaatsen">${links.map((o) => `<li><a href="${o.url}" class="link">${esc(fillTokens(o.dienst.anker_plaats, { plaats: o.plaats.plaats }))}</a></li>`).join('')}</ul>` : ''}
      </div>`;
    }).join('\n      ');
    const main = [
      hero({ crumbs: [['Home', '/'], ['Werkgebied']], h1: 'Werkgebied: heel Nederland en België, vanuit Oosterhout',
        intro: ['Ik maak websites voor ondernemers in heel Nederland en België. Zit je verder weg, dan bellen we of spreken we online af.', 'Zelf zit ik in Oosterhout. In de plaatsen hieronder kom ik graag bij je langs.'],
        scanUrl: '/website-scan?bron=werkgebied', wa: waUrl('Hoi Jeannot, ik heb een bedrijf in de regio en heb een vraag over mijn website.') }),
      sectie(`${kop('Per ring', 'Waar ik werk')}
    <div class="rijen">
      ${ringHtml}
    </div>`),
      sectie(`${kop('Diensten', 'Wat ik voor je doe')}
    <div>
      <p>Ik bouw websites voor ondernemers en zorg dat ze gevonden worden in hun eigen regio. Lees meer over <a href="/website-laten-maken" class="link">een website laten maken</a> of over <a href="/lokale-seo" class="link">lokale SEO</a>. Wat het kost, staat op de pagina met <a href="/prijzen" class="link">prijzen</a>.</p>
      <p>Zit je buiten deze plaatsen? Dan kun je ook bij me terecht. We bellen of spreken online af, en je site wordt net zo goed.</p>
    </div>`),
      sectie(`${kop('Waarom ringen', 'Eerst dichtbij, dan verder')}
    <div>
      <p>Een pagina over een plaats is alleen goed als hij over die plaats gaat: de kernen, de winkelgebieden, de bedrijventerreinen en hoe ondernemers daar gevonden worden. Dat schrijf ik het best over plaatsen die ik ken. Daarom begin ik in Oosterhout en breid ik uit naar de plaatsen eromheen.</p>
      <p>Een nieuwe ring komt pas als de pagina's van de vorige ring door Google zijn opgenomen. Zo groeit het werkgebied stap voor stap, zonder lege pagina's met alleen een andere plaatsnaam.</p>
    </div>`),
      ctaHtml('Ondernemer in de regio?', 'Doe de gratis website-scan en zie direct hoe je site ervoor staat, of bel of app me voor een kennismaking.', '/website-scan?bron=werkgebied', waUrl('Hoi Jeannot, ik wil graag kennismaken.')),
    ].join('\n\n');
    write(wg.file, lokaalPage({ title: 'Werkgebied: Oosterhout en omgeving | Stam Core', meta: 'Stam Core werkt vanuit Oosterhout voor ondernemers in de stad, de kerkdorpen en de regio. Bekijk per plaats wat ik doe voor je website en vindbaarheid.', canonical: wg.canonical, jsonld, mainHtml: main }));
    console.log(`✓ ${wg.url}`);
  }

  // Homepage-blok "Werkgebied"
  if (exists('index.html')) {
    const homeLink = (href, label) => `<li><a href="${href}" class="link">${esc(label)}</a></li>`;
    const home = `
<!-- ================= WERKGEBIED (gegenereerd uit seo/lokaal) ================= -->
<section id="werkgebied" class="deel">
  <div class="w scheef">
    <div>
      <h2>Ondernemer in Oosterhout of omgeving?</h2>
      <p class="groot" style="margin-top:1.25rem">Stam Core zit in Oosterhout. Ondernemers uit de buurt spreek ik het liefst gewoon in het echt. Zit je verder weg? Dan bellen we of spreken we online af.</p>
    </div>
    <details class="plaatsblok" data-plaatsen open>
      <summary>Alle plaatsen</summary>
      <ul class="plaatsen">
${livePaginas.map((o) => `      ${homeLink(o.url, fillTokens(o.dienst.anker_plaats, { plaats: o.plaats.plaats }))}`).join('\n')}
      ${homeLink('/werkgebied', 'Het hele werkgebied')}
      </ul>
    </details>
    <script>if (window.innerWidth < 768) document.querySelector('[data-plaatsen]').open = false;</script>
  </div>
</section>
`;
    const src = read('index.html');
    const out = replaceBetween(src, '<!-- WERKGEBIED-HOME:START -->', '<!-- WERKGEBIED-HOME:END -->', home, 'index.html');
    if (out !== src) write('index.html', out);
  }
}

// ── 5. Oude gegenereerde pagina's opruimen ───────────────────────────────────
const generatedFiles = [
  ...fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')),
  ...(exists('kennis') ? fs.readdirSync(path.join(ROOT, 'kennis')).filter((f) => f.endsWith('.html')).map((f) => `kennis/${f}`) : []),
];
for (const f of generatedFiles) {
  if (written.has(f)) continue;
  const s = read(f);
  if (s.includes(GENERATOR_MARK) || s.includes('<meta name="generator" content="stamcore-generate">')) {
    fs.unlinkSync(path.join(ROOT, f));
    console.log(`✗ verwijderd (niet meer live): /${f.replace(/\.html$/, '')}  → zet een 301 in _redirects als hij al geïndexeerd was`);
  }
}

// ── 6. Pijlers: "Per stad" en "Kennis" ────────────────────────────────────────
function replaceBetween(src, start, end, content, file) {
  const a = src.indexOf(start), b = src.indexOf(end);
  if (a < 0 || b < a) { errors.push(`${file}: markers ${start} … ${end} niet gevonden`); return src; }
  return src.slice(0, a + start.length) + content + src.slice(b);
}
for (const [key, niche] of Object.entries(niches)) {
  if (!exists(niche.pijlerBestand)) { errors.push(`niche ${key}: ${niche.pijlerBestand} bestaat niet`); continue; }
  const items = live.filter((r) => r.c.niche === key).sort((a, b) => a.c.stad.localeCompare(b.c.stad, 'nl'));
  const plaatsen = items.length ? `
<!-- ================= PER STAD (gegenereerd) ================= -->
<section id="plaatsen" class="relative py-20 sm:py-24">
  <div class="absolute inset-x-0 top-0 h-px hairline"></div>
  <div class="mx-auto max-w-7xl px-6">
    <div class="mx-auto max-w-2xl text-center">
      <span class="reveal text-sm font-semibold uppercase tracking-[0.18em] text-electric-400">Per stad</span>
      <h2 class="reveal mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">Zo staan ${esc(niche.meervoud)} ervoor, per stad</h2>
    </div>
${Object.entries(REGIO).map(([regio, label]) => [label, items.filter((r) => r.c.regio === regio)]).filter(([, rs]) => rs.length).map(([label, rs]) => `    <h3 class="reveal mt-10 text-center text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">${esc(label)}</h3>
    <ul class="reveal mt-5 flex flex-wrap justify-center gap-3">
${rs.map((r) => `      <li><a href="${r.info.url}" class="link">${esc(r.c.stad)}</a></li>`).join('\n')}
    </ul>`).join('\n')}
  </div>
</section>
` : '';
  let src = read(niche.pijlerBestand);
  let out = replaceBetween(src, '<!-- PLAATSEN:START -->', '<!-- PLAATSEN:END -->', plaatsen, niche.pijlerBestand);
  out = replaceBetween(out, '<!-- KENNIS:START -->', '<!-- KENNIS:END -->', kennisList(niche), niche.pijlerBestand);
  if (out !== src) write(niche.pijlerBestand, out);
}

// ── 7. Partials en inline CSS in alle pagina's ────────────────────────────────
let synced = 0;
const allPages = [
  ...fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')),
  ...(exists('kennis') ? fs.readdirSync(path.join(ROOT, 'kennis')).filter((f) => f.endsWith('.html')).map((f) => `kennis/${f}`) : []),
];
for (const f of allPages) {
  const src = read(f);
  const out = finish(src);
  if (out !== src) { fs.writeFileSync(path.join(ROOT, f), out); synced++; }
}
if (synced) console.log(`↻ gedeelde blokken / inline CSS bijgewerkt in ${synced} pagina('s)`);

console.log(`\nSteden: ${live.length} live, ${concept.length} concept · Artikelen: ${liveArticles.length} live, ${conceptArticles.length} concept`);
if (errors.length) bail();

function bail() {
  for (const e of errors) console.error(`✗ ${e}`);
  console.error(`\n${errors.length} fout(en). Los ze op en draai opnieuw.`);
  process.exit(1);
}
