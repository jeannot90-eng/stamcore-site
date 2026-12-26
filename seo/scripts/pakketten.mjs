/* ===========================================================================
   Pakketten (Start / Groei / Top) en alle prijsblokken van de site, uit seo/config.json.
   Elk blok is een partial: zet <!-- partial:naam --><!-- /partial:naam --> op een pagina of in
   een template en `npm run seo:all` vult hem. Zo staat er nergens een bedrag met de hand.

   Partials:
     pakketkaarten   /prijzen: twee secties. De pakketten met jaarkorting, looptijden en "Binnenkort",
                     en de vergelijkingstabel
     pakketcompact   compacte kaarten (naam, prijs, 3 punten) + knop naar /prijzen (pijlers)
     pakketregel     één regel "Start … · Groei … · Top …, website … eenmalig" + link
     homeprijs       prijsregel in de hero van de homepage
     homepakketten   de drie pakketten op de homepage (korter dan op /prijzen)
     homefaq         veelgestelde vragen op de homepage
     homefaqschema   JSON-LD (FAQPage) bij die vragen
     prijzenfaq      FAQ-blokken van /prijzen
     prijzenschema   JSON-LD van /prijzen (OfferCatalog + FAQPage + BreadcrumbList)
     prijzenmeta     meta description + OG/Twitter-teksten van /prijzen
     pakketopties    <option>s voor het pakketveld in het contactformulier (home)
=========================================================================== */
import { config, SITE, esc, euro, fillTokens, jaarPrijs } from './lib.mjs';

const P = config.prijzen;
const BTW = P.btw;
const Btw = BTW.replace(/^./, (c) => c.toUpperCase());
const pakketten = P.pakketten;
const byId = Object.fromEntries(pakketten.map((k) => [k.id, k]));
const groei = byId.groei;
const aanrader = pakketten.find((k) => k.aanrader);

/** Tekst uit config met {website_eenmalig} en {paginas_pm} ingevuld voor dit pakket. */
const tekst = (s, k) => fillTokens(String(s), { paginas_pm: k?.paginas_pm != null ? String(k.paginas_pm) : '' });
const pm = (k) => euro(k.prijs_pm);

/** Alle bedragen die op de site mogen staan (voor seo:check). */
export const TOEGESTANE_BEDRAGEN = [...new Set([P.website_eenmalig, ...pakketten.map((k) => k.prijs_pm), ...pakketten.filter((k) => k.seo).map(jaarPrijs)])];

// Jaarkorting: geldt voor de pakketten met lokale SEO (Groei en Top).
const metKorting = pakketten.filter((k) => k.seo);
const jaarNamen = metKorting.map((k) => k.naam).join(' of ');
const jaarRegel = `${jaarNamen} voor een jaar vastleggen: ${P.jaarkorting_procent}% korting. ${metKorting.map((k) => `${k.naam} is dan ${euro(jaarPrijs(k))}`).join(' en ')} per maand.`;

// ── Bouwstenen (opmaak: .pakketten en .tabel in src/stijl.css) ───────────────────
const kop = (k, tag) => `<${tag}>${esc(k.naam)}${k.aanrader ? ' <small>Aanrader</small>' : ''}</${tag}>
        <p class="soort">${esc(k.label)}</p>
        <p class="bedrag">${pm(k)} <small>per maand</small></p>`;
// Korte naam voor lopende tekst: "Groei + SEO"
export const naamKort = (k) => `${k.naam}${k.seo ? ' + SEO' : ''}`;

// ── /prijzen ────────────────────────────────────────────────────────────────
function kaartVol(k) {
  return `<li>
        ${kop(k, 'h2')}
        <p class="soort">${esc(k.looptijd)}</p>
        <ul class="vink">
          ${k.inhoud.map((i) => `<li>${esc(tekst(i, k))}</li>`).join('\n          ')}
        </ul>
        <a href="/?pakket=${k.id}#contact" class="knop${k.aanrader ? '' : ' open'}">Kies ${esc(k.naam)}</a>
      </li>`;
}

function cel(waarde, k) {
  if (waarde === true) return '<span aria-label="ja">&check;</span>';
  if (waarde === false || waarde == null) return '<span aria-label="nee">&ndash;</span>';
  return esc(tekst(waarde, k));
}

function vergelijking() {
  const head = pakketten.map((k) => `<th scope="col">${esc(k.naam)}${k.label ? `<small>${esc(k.label)}</small>` : ''}</th>`).join('');
  const rows = P.vergelijking.map((r) => `<tr><th scope="row">${esc(tekst(r.onderdeel))}</th>${pakketten.map((k) => `<td>${cel(r[k.id], k)}</td>`).join('')}</tr>`);
  rows.push(`<tr><th scope="row">Looptijd</th>${pakketten.map((k) => `<td>${esc(k.looptijd)}</td>`).join('')}</tr>`);
  rows.push(`<tr class="som"><th scope="row">Per maand</th>${pakketten.map((k) => `<td>${pm(k)}${k.seo ? `<small>${euro(jaarPrijs(k))} bij een jaar</small>` : ''}</td>`).join('')}</tr>`);
  return `<section class="deel">
  <div class="w">
      <h2>Vergelijk de pakketten</h2>
      <div class="tabel breed" style="margin-top:2rem" tabindex="0" role="region" aria-label="Vergelijkingstabel van de pakketten">
        <table>
          <thead><tr><th scope="col">Onderdeel</th>${head}</tr></thead>
          <tbody>
            ${rows.join('\n            ')}
          </tbody>
        </table>
      </div>
      <p class="klein" style="margin-top:1rem">Alle bedragen ${esc(BTW)}. Website ${euro(P.website_eenmalig)} eenmalig bij elk pakket.</p>
  </div>
</section>`;
}

export function pakketKaarten() {
  return `<section class="deel" id="pakketten">
  <div class="w">
    <p class="groot">Elke website kost ${euro(P.website_eenmalig)} eenmalig. Daarna kies je hoeveel groei je wilt.</p>
    <ul class="pakketten">
      ${pakketten.map(kaartVol).join('\n      ')}
    </ul>
    <div class="scheef gelijk" style="margin-top:3.5rem">
      <div>
        <h3>Jaarkorting en looptijden</h3>
        <ul class="vink" style="margin-top:1rem">
          <li><strong>${esc(jaarNamen)} voor een jaar vastleggen:</strong> ${P.jaarkorting_procent}% korting. ${metKorting.map((k) => `${esc(k.naam)} ${euro(jaarPrijs(k))} per maand in plaats van ${pm(k)}`).join(', ')}.</li>
          ${pakketten.map((k) => `<li><strong>${esc(k.naam)}:</strong> ${esc(k.looptijd.replace(/^./, (c) => c.toLowerCase()))}.</li>`).join('\n          ')}
          <li>Overstappen naar een hoger pakket kan altijd. Alle bedragen ${esc(BTW)}.</li>
        </ul>
      </div>
      <div>
        <h3>Binnenkort</h3>
        <p style="margin-top:1rem">Hier werk ik aan. Wil je het nu al? Vraag ernaar.</p>
        <ul class="kernen">
          ${P.later.map((l) => `<li>${esc(l)}</li>`).join('\n          ')}
        </ul>
      </div>
    </div>
  </div>
</section>
${vergelijking()}`;
}

// ── Compact (pijlers) ───────────────────────────────────────────────────────
function kaartCompact(k) {
  return `<li>
        ${kop(k, 'h3')}
        <ul class="vink">
          ${k.inhoud.slice(0, 3).map((i) => `<li>${esc(tekst(i, k))}</li>`).join('\n          ')}
        </ul>
      </li>`;
}

export function pakketCompact() {
  return `<div>
      <p class="groot">Elke website kost ${euro(P.website_eenmalig)} eenmalig. Daarna kies je hoeveel groei je wilt.</p>
      <ul class="pakketten">
        ${pakketten.map(kaartCompact).join('\n        ')}
      </ul>
      <p style="margin-top:1.5rem">Alle bedragen ${esc(BTW)}. ${esc(jaarRegel)}</p>
      <div class="knoppen"><a href="/prijzen" class="knop open">Bekijk alle details</a></div>
    </div>`;
}

// ── Eén regel (stadspagina's, contactblok home) ─────────────────────────────
export function pakketRegel() {
  const rij = pakketten.map((k) => `${esc(naamKort(k))} ${pm(k)} p/m`).join(' &middot; ');
  return `<p>${rij}, website ${euro(P.website_eenmalig)} eenmalig (${esc(BTW)}). <a href="/prijzen" class="link">Bekijk de pakketten</a></p>`;
}

// ── Homepage: prijsregel in de hero en de pakketten ──
export function homePrijs() {
  const vanaf = Math.min(...pakketten.map((k) => k.prijs_pm));
  return `<p class="prijs"><strong>${euro(P.website_eenmalig)} eenmalig</strong> Daarna vanaf ${euro(vanaf)} per maand, met lokale SEO vanaf ${euro(Math.min(...metKorting.map((k) => k.prijs_pm)))}. Bedragen ${esc(BTW)}.</p>`;
}

export function homePakketten() {
  return `<p class="groot" style="margin-top:1.25rem">Elke website kost ${euro(P.website_eenmalig)} eenmalig. Daarna kies je een pakket per maand.</p>
    <ul class="pakketten">
      ${pakketten.map((k) => `<li data-inkort="Wat zit erin">
        <h3>${esc(k.naam)}${k.aanrader ? ' <small>mijn aanrader</small>' : ''}</h3>
        <p class="soort">${esc(k.label)}</p>
        <p class="bedrag">${pm(k)} <small>per maand</small></p>
        <ul class="uitklap">
          ${k.inhoud.slice(0, 3).map((i) => `<li>${esc(tekst(i, k))}</li>`).join('\n          ')}
        </ul>
      </li>`).join('\n      ')}
    </ul>
    <p style="margin-top:1.5rem">Alle bedragen ${esc(BTW)}. ${esc(jaarRegel)}</p>
    <div class="knoppen"><a href="/prijzen" class="knop open">Bekijk alle details</a></div>`;
}

// ── FAQ homepage ────────────────────────────────────────────────────────────
// Elk antwoord staat ook elders op de site: prijs, planning en eigendom op /website-laten-maken, de bestaande
// website op /website-laten-maken-dongen, de looptijden op /prijzen. Pas je daar iets aan, doe het dan ook hier.
export const HOME_FAQ = [
  { vraag: 'Wat kost een website met lokale SEO voor een zzp\'er of klein bedrijf?', antwoord: `De website kost ${euro(P.website_eenmalig)} eenmalig. Daarna betaal je ${pm(byId.start)} per maand voor hosting en onderhoud. Wil je ook gevonden worden in je regio, dan kies je een pakket met lokale SEO: ${metKorting.map((k) => `${k.naam} voor ${pm(k)}`).join(' of ')} per maand. Alle bedragen zijn ${BTW}.` },
  { vraag: 'Hoe snel staat mijn website online?', antwoord: 'Dat hangt vooral af van hoe snel we teksten en foto\'s rond hebben. Na het eerste gesprek krijg je een planning, zodat je weet waar je aan toe bent.' },
  { vraag: 'Is de website echt van mij als ik later stop?', antwoord: 'Ja. De website, het domein, de teksten en alle pagina\'s zijn van jou. Stop je later, dan neem je alles mee.' },
  { vraag: 'Hoe kom ik hoger in Google Maps in mijn eigen werkgebied?', antwoord: 'Google kijkt of je bij de zoekvraag past, hoe dichtbij je zit en hoe bekend je bent. Waar je zit, kun je niet veranderen. De rest wel. Zorg dat je Bedrijfsprofiel klopt, maak pagina\'s per dienst en plaats, en vraag na elke klus om een review. Een vaste plek kan niemand je beloven.' },
  { vraag: 'Ik heb geen tijd of zin om teksten te schrijven. Hoe werkt dat?', antwoord: 'Dat hoeft ook niet. We hebben een kort gesprek en jij vertelt over je werk. Ik schrijf de teksten en bouw de site. Jij leest alles na en stuurt foto\'s van je klussen, gewoon met je telefoon gemaakt.' },
  { vraag: 'Ik heb al een website. Kan die blijven?', antwoord: 'Vaak kan dat. Zelf maak ik liever een nieuwe, want die is sneller en makkelijker te onderhouden. Kies je daarvoor, dan gaan goede teksten en foto\'s mee en verwijzen je oude adressen door.' },
  { vraag: 'Zit ik ergens aan vast?', antwoord: `${byId.start.naam} loopt door en kun je per jaar opzeggen. ${jaarNamen.replace(' of ', ' en ')} neem je voor minimaal 3 maanden, daarna kun je per maand opzeggen.` },
];
if (!metKorting.every((k) => /^Minimaal 3 maanden, daarna per maand/.test(k.looptijd)) || !/per jaar opzegbaar/.test(byId.start.looptijd)) throw new Error('Looptijden in seo/config.json zijn veranderd: pas HOME_FAQ in pakketten.mjs aan.');

const vraagHtml = (f) => `<details>
        <summary><h3>${esc(f.vraag)}</h3></summary>
        <p>${esc(f.antwoord)}</p>
      </details>`;
const faqSchema = (faq) => ({ '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.vraag, acceptedAnswer: { '@type': 'Answer', text: f.antwoord } })) });
const ldScript = (o) => `<script type="application/ld+json">\n${JSON.stringify(o, null, 2).replace(/</g, '\\u003c')}\n</script>`;
export const homeFaq = () => HOME_FAQ.map(vraagHtml).join('\n      ');
export const homeFaqSchema = () => ldScript({ '@context': 'https://schema.org', ...faqSchema(HOME_FAQ) });

// ── FAQ /prijzen ────────────────────────────────────────────────────────────
export const PRIJZEN_FAQ = [
  { vraag: 'Wat is het verschil tussen de pakketten?', antwoord: `${byId.start.naam} (${pm(byId.start)} per maand) houdt je website online en bijgehouden, met een ingericht Google Bedrijfsprofiel. ${groei.naam} (${pm(groei)} per maand) voegt lokale SEO toe en laat je groeien: tot ${groei.paginas_pm} nieuwe plaats- of dienstpagina's per maand, je Bedrijfsprofiel bijgehouden, een reviewlink met QR-code en een maandoverzicht. ${byId.top.naam} (${pm(byId.top)} per maand, ook met lokale SEO) doet dat met tot ${byId.top.paginas_pm} pagina's per maand, plus een kennisartikel per maand met kant-en-klare posts. De website kost bij elk pakket ${euro(P.website_eenmalig)} eenmalig. Alle bedragen ${BTW}.` },
  { vraag: 'Kan ik later overstappen?', antwoord: 'Ja. Naar een hoger pakket kan op elk moment. Naar een lager pakket kan na de minimale looptijd.' },
  { vraag: 'Hoe lang zit ik vast?', antwoord: `${pakketten.map((k) => `${k.naam}: ${k.looptijd.replace(/^./, (c) => c.toLowerCase())}`).join('. ')}. Leg je ${jaarNamen} voor een jaar vast, dan krijg je ${P.jaarkorting_procent}% korting: ${metKorting.map((k) => `${k.naam} is dan ${euro(jaarPrijs(k))}`).join(' en ')} per maand.` },
  { vraag: 'Is de website van mij?', antwoord: 'Ja. Website, domein, teksten en alle pagina\'s blijven van jou, ook als je stopt.' },
  { vraag: 'Belooft Stam Core posities in Google?', antwoord: 'Nee. Niemand kan een plek in Google beloven, en wie dat wel doet, moet je wantrouwen. Ik zorg dat je site en Bedrijfsprofiel goed in elkaar zitten en dat er elke maand iets bijkomt. In het maandoverzicht zie je hoe vaak je gevonden, aangeklikt en gebeld wordt.' },
];

export function prijzenFaq() {
  return PRIJZEN_FAQ.map(vraagHtml).join('\n      ');
}

// ── Schema ──────────────────────────────────────────────────────────────────
export function offers() {
  return [
    { '@type': 'Offer', '@id': `${SITE}/prijzen#website`, name: 'Website', price: String(P.website_eenmalig), priceCurrency: 'EUR', url: `${SITE}/prijzen`,
      priceSpecification: { '@type': 'PriceSpecification', price: String(P.website_eenmalig), priceCurrency: 'EUR', valueAddedTaxIncluded: false },
      description: `Eenmalig, bij elk pakket. ${Btw}.` },
    ...pakketten.map((k) => ({
      '@type': 'Offer', '@id': `${SITE}/prijzen#${k.id}`, name: `Pakket ${k.naam}`, price: String(k.prijs_pm), priceCurrency: 'EUR', url: `${SITE}/prijzen`,
      priceSpecification: { '@type': 'UnitPriceSpecification', price: String(k.prijs_pm), priceCurrency: 'EUR', unitCode: 'MON', unitText: 'maand', valueAddedTaxIncluded: false },
      description: `${k.inhoud.map((i) => tekst(i, k)).join('; ')}. ${k.looptijd}. ${Btw}.`,
    })),
  ];
}

export function prijzenSchema() {
  const graph = [
    { '@type': 'OfferCatalog', '@id': `${SITE}/prijzen#aanbod`, name: 'Pakketten Stam Core', url: `${SITE}/prijzen`, itemListElement: offers() },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Prijzen', item: `${SITE}/prijzen` },
    ] },
    faqSchema(PRIJZEN_FAQ),
  ];
  return ldScript({ '@context': 'https://schema.org', '@graph': graph });
}

export function prijzenMeta() {
  const rij = pakketten.map((k) => `${naamKort(k)} ${pm(k)}`).join(', ');
  const desc = `Prijzen website en lokale SEO: website ${euro(P.website_eenmalig)} eenmalig, daarna ${rij} per maand. ${Btw}. Alles blijft van jou.`;
  const kort = `Website ${euro(P.website_eenmalig)} eenmalig. Pakketten ${rij} per maand. ${Btw}.`;
  return [
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:description" content="${esc(kort)}">`,
    `<meta name="twitter:description" content="${esc(kort)}">`,
  ].join('\n');
}

// ── Keuzelijst in het contactformulier (home) ───────────────────────────────
// De "Kies …"-knoppen op /prijzen linken naar /?pakket={id}#contact; het formulier vult dit in.
export function pakketOpties() {
  return [
    '<option value="">Weet ik nog niet</option>',
    ...pakketten.map((k) => `<option value="${esc(k.naam)}" data-pakket="${esc(k.id)}"${k.seo ? ' data-seo' : ''}>${esc(k.naam)}${k.seo ? ' (met lokale SEO)' : ''}, ${pm(k)} per maand</option>`),
  ].join('\n                ');
}

/** Alle pakket-partials, voor de partial-stap in build.mjs. */
export function pakketPartials() {
  return {
    pakketkaarten: pakketKaarten(),
    pakketcompact: pakketCompact(),
    pakketregel: pakketRegel(),
    homeprijs: homePrijs(),
    homepakketten: homePakketten(),
    homefaq: homeFaq(),
    homefaqschema: homeFaqSchema(),
    prijzenfaq: prijzenFaq(),
    prijzenschema: prijzenSchema(),
    prijzenmeta: prijzenMeta(),
    pakketopties: pakketOpties(),
  };
}

export { aanrader };
