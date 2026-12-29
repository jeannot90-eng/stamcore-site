/* ===========================================================================
   Pakketten (Start / Groei / Top) en alle prijsblokken van de site, uit seo/config.json.
   Elk blok is een partial: zet <!-- partial:naam --><!-- /partial:naam --> op een pagina of in
   een template en `npm run seo:all` vult hem. Zo staat er nergens een bedrag met de hand.

   Partials:
     pakketkaarten   /prijzen: vijf secties. De pakketten met jaarkorting, looptijden en "Binnenkort",
                     het starterstarief met de oproep voor ondernemers die vastlopen,
                     de vergelijkingstabel met de waarde per onderdeel, los Google Ads-beheer, en de
                     stap van Groei met los Ads-beheer naar Top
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

// Starterstarief: de eerste maanden een lagere prijs voor een pakket.
const starters = P.starters;
const starterPakket = byId[starters.pakket];

// Google Ads-beheer: ook los te koop, zonder pakket en zonder website van Stam Core.
const los = P.los;

// Waarde per onderdeel. Ads-beheer en de opzet halen hun waarde uit de losse prijs, zodat die maar op een plek staat.
const waarde = (id) => {
  const o = P.onderdelen[id];
  if (!o) throw new Error(`seo/config.json: onderdeel "${id}" ontbreekt in prijzen.onderdelen.`);
  if (o.los) return { bedrag: los[o.los], eenmalig: o.los.endsWith('_eenmalig') };
  return { bedrag: o.waarde_pm ?? o.waarde_eenmalig, eenmalig: o.waarde_pm == null };
};
/** Alle onderdelen van een pakket, ook die van het pakket waar het op bouwt. */
const onderdelenVan = (k) => [...(k.bouwt_op ? onderdelenVan(byId[k.bouwt_op]) : []), ...k.onderdelen];
const waardePm = (k) => onderdelenVan(k).map(waarde).filter((w) => !w.eenmalig).reduce((som, w) => som + w.bedrag, 0);
const heeftAds = (k) => onderdelenVan(k).includes('ads');

// De stap omhoog: Groei met los Ads-beheer naast Top.
const top = byId.top;
const groeiMetAds = groei.prijs_pm + los.prijs_pm;
const verschilTop = top.prijs_pm - groeiMetAds;
if (verschilTop <= 0) throw new Error('Top is niet duurder dan Groei met los Ads-beheer: pas stapOmhoog in pakketten.mjs aan.');

/** Verkoopprijzen: mogen op de hele site staan (voor seo:check). */
export const TOEGESTANE_BEDRAGEN = [...new Set([P.website_eenmalig, ...pakketten.map((k) => k.prijs_pm), ...pakketten.filter((k) => k.seo).map(jaarPrijs), los.prijs_pm, los.opzet_eenmalig, starters.prijs_pm])];
/** Waardes en de rekensom naar Top: alleen op /prijzen. */
export const WAARDE_BEDRAGEN = [...new Set([...Object.keys(P.onderdelen).map((id) => waarde(id).bedrag), ...pakketten.map(waardePm), groeiMetAds, verschilTop])];

// Jaarkorting: geldt voor de pakketten met lokale SEO (Groei en Top).
const metKorting = pakketten.filter((k) => k.seo);
const jaarNamen = metKorting.map((k) => k.naam).join(' of ');
const jaarRegel = `${jaarNamen} voor een jaar vastleggen: ${P.jaarkorting_procent}% korting. ${metKorting.map((k) => `${k.naam} is dan ${euro(jaarPrijs(k))}`).join(' en ')} per maand.`;

// ── Bouwstenen (opmaak: .pakketten en .tabel in src/stijl.css) ───────────────────
const kop = (k, tag) => `<${tag}>${esc(k.naam)}${k.aanrader ? ' <small>Aanrader</small>' : ''}</${tag}>
        <p class="soort">${esc(k.label)}</p>
        <p class="bedrag">${pm(k)} <small>per maand</small></p>`;
// Korte naam voor lopende tekst: "Groei + SEO"
export const naamKort = (k) => `${k.naam}${k.seo ? ' + SEO' : ''}${heeftAds(k) ? ' + Ads' : ''}`;

// ── /prijzen ────────────────────────────────────────────────────────────────
function kaartVol(k) {
  return `<li>
        ${kop(k, 'h2')}
        <p class="soort">${esc(k.looptijd)}</p>
        <ul class="vink">
          ${k.inhoud.map((i) => `<li>${esc(tekst(i, k))}</li>`).join('\n          ')}
        </ul>${k.seo ? `
        <p class="waarde">Onderdelen samen t.w.v. ${euro(waardePm(k))} per maand</p>` : ''}
        <a href="/?pakket=${k.id}#contact" class="knop${k.aanrader ? '' : ' open'}">Kies ${esc(k.naam)}</a>
      </li>`;
}

function cel(v, k) {
  if (v === true) return '<span aria-label="ja">&check;</span>';
  if (v === false || v == null) return '<span aria-label="nee">&ndash;</span>';
  return esc(tekst(v, k));
}
const aantallen = { groei_aantal: String(groei.paginas_pm), extra_aantal: String(top.paginas_pm - groei.paginas_pm) };
function rij(r) {
  const w = r.waarde && waarde(r.waarde);
  const naam = `${esc(fillTokens(r.onderdeel, aantallen))}${w ? `<small>t.w.v. ${euro(w.bedrag)} ${w.eenmalig ? 'eenmalig' : 'per maand'}</small>` : ''}`;
  // Met een waarde volgt het vinkje uit de onderdelen van het pakket; een eigen tekst per pakket gaat voor.
  return `<tr><th scope="row">${naam}</th>${pakketten.map((k) => `<td>${cel(r[k.id] ?? (r.waarde ? onderdelenVan(k).includes(r.waarde) : false), k)}</td>`).join('')}</tr>`;
}

function vergelijking() {
  const head = pakketten.map((k) => `<th scope="col">${esc(k.naam)}${k.label ? `<small>${esc(k.label)}</small>` : ''}</th>`).join('');
  const rows = P.vergelijking.map(rij);
  rows.push(`<tr><th scope="row">Waarde samen, per maand</th>${pakketten.map((k) => `<td>${euro(waardePm(k))}</td>`).join('')}</tr>`);
  rows.push(`<tr><th scope="row">Looptijd</th>${pakketten.map((k) => `<td>${esc(k.looptijd)}</td>`).join('')}</tr>`);
  rows.push(`<tr class="som"><th scope="row">Je betaalt per maand</th>${pakketten.map((k) => `<td>${pm(k)}${k.seo ? `<small>${euro(jaarPrijs(k))} bij een jaar</small>` : ''}</td>`).join('')}</tr>`);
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
      <p class="klein" style="margin-top:1rem">Alle bedragen ${esc(BTW)}. Website ${euro(P.website_eenmalig)} eenmalig bij elk pakket. De waarde per onderdeel heb ik zelf bepaald, zodat je ziet wat er in een pakket zit. Los te koop is alleen <a href="#google-ads" class="link">Google Ads-beheer</a>.</p>
  </div>
</section>`;
}

const looptijdKlein = (k) => k.looptijd.replace(/^./, (c) => c.toLowerCase());

const TELWOORD = ['nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes'];
const starterMaanden = TELWOORD[starters.maanden] || String(starters.maanden);
const wa = (t) => `https://wa.me/${config.bedrijf.whatsapp}?text=${encodeURIComponent(t)}`;

function startersEnVastlopers() {
  return `<section class="deel" id="starters">
  <div class="w">
    <div class="scheef gelijk" style="row-gap:4rem">
      <div>
        <h2>Net begonnen?</h2>
        <p class="groot" style="margin-top:1.25rem">Staat je bedrijf korter dan een jaar bij de KvK? Dan betaal je voor ${esc(starterPakket.naam)} de eerste ${starterMaanden} maanden ${euro(starters.prijs_pm)} per maand.</p>
        <p>Daarna is het ${pm(starterPakket)}. De website kost ook voor starters ${euro(P.website_eenmalig)} eenmalig. Je kunt dit niet samen met de jaarkorting gebruiken.</p>
        <div class="knoppen"><a href="/?pakket=${esc(starterPakket.id)}#contact" class="knop">Begin met ${esc(starterPakket.naam)}</a></div>
      </div>
      <div>
        <h2>Loopt het even niet?</h2>
        <p class="groot" style="margin-top:1.25rem"><a href="tel:${config.bedrijf.telefoonIntl}" class="link">Bel</a> of <a href="${wa('Hoi Jeannot, het loopt even niet met mijn bedrijf. Kun je meedenken?')}" target="_blank" rel="noopener" class="link">app me</a>. Dan kijken we samen wat je nu nodig hebt en wat nog kan wachten.</p>
        <h3 style="margin-top:2.5rem">Ken je iemand die vastloopt?</h3>
        <p style="margin-top:1rem">Weet je een ondernemer die goed werk levert en toch te weinig klanten krijgt? Laten we diegene samen helpen. Vraag eerst even of ik contact mag opnemen, en stuur me dan een appje. Zo ben ik al eerder bij een ondernemer terechtgekomen.</p>
        <div class="knoppen"><a href="${wa('Hoi Jeannot, ik ken een ondernemer die wel wat hulp kan gebruiken.')}" target="_blank" rel="noopener" class="knop open">App me over iemand</a></div>
      </div>
    </div>
  </div>
</section>`;
}

function losAds() {
  return `<section class="deel" id="google-ads">
  <div class="w scheef">
    <div class="kop">
      <h2>${esc(los.naam)}, ook zonder pakket</h2>
      <p class="groot">Wil je alleen adverteren in Google? Dat kan los, ook als een ander je website heeft gemaakt.</p>
    </div>
    <div>
      <div class="tabel">
        <table>
          <tbody>
            <tr class="som"><th scope="row">Beheer</th><td>${euro(los.prijs_pm)} per maand</td></tr>
            <tr class="som"><th scope="row">Opzet</th><td>${euro(los.opzet_eenmalig)} eenmalig</td></tr>
            <tr><th scope="row">Looptijd</th><td>${esc(los.looptijd)}</td></tr>
            <tr><th scope="row">Advertentiekosten</th><td>Betaal je rechtstreeks aan Google, in je eigen account</td></tr>
          </tbody>
        </table>
      </div>
      <h3 style="margin-top:2.5rem">Wat ik bij de opzet doe</h3>
      <ul class="vink" style="margin-top:1rem">
        <li>De campagne maken, voor de diensten en plaatsen waar je werk zoekt</li>
        <li>Aanvragen meetbaar maken, zodat je ziet hoe vaak iemand via een advertentie belt, appt of het formulier invult</li>
        <li>De pagina nakijken waar mensen na een klik op uitkomen</li>
      </ul>
      <h3 style="margin-top:2rem">Daarna, elke maand</h3>
      <p style="margin-top:1rem">Ik loop na bij welke zoekopdrachten je advertentie verscheen. Zit daar geen klant achter, dan sluit ik dat woord uit. Je hoort van mij wat ik heb aangepast en waarom.</p>
      <h3 style="margin-top:2rem">Wat ik van jou nodig heb</h3>
      <p style="margin-top:1rem">Een eigen Google Ads-account met je eigen betaalmethode, en toegang tot je website om de aanvragen te kunnen meten. Heb je nog geen account, dan help ik je op weg. Hoeveel aanvragen je krijgt, kan ik vooraf niet zeggen. Dat hangt af van je vak, je budget en je werkgebied.</p>
      <div class="knoppen"><a href="/?pakket=${los.id}#contact" class="knop">Vraag Google Ads-beheer aan</a></div>
    </div>
  </div>
</section>`;
}

function stapOmhoog() {
  const extra = top.paginas_pm - groei.paginas_pm;
  return `<section class="deel">
  <div class="w scheef">
    <div class="kop">
      <h2>${esc(groei.naam)} met Google Ads erbij, of ${esc(top.naam)}?</h2>
    </div>
    <div>
      <div class="tabel" tabindex="0" role="region" aria-label="${esc(groei.naam)} met los Google Ads-beheer naast ${esc(top.naam)}">
        <table>
          <thead><tr><td></td><th scope="col">${esc(groei.naam)} met los Ads-beheer</th><th scope="col">${esc(top.naam)}</th></tr></thead>
          <tbody>
            <tr><th scope="row">Nieuwe pagina's per maand</th><td>tot ${groei.paginas_pm}</td><td>tot ${top.paginas_pm}</td></tr>
            <tr><th scope="row">Kennisartikel met posts</th><td>${cel(false)}</td><td>1 per maand</td></tr>
            <tr><th scope="row">Opzet van Google Ads</th><td>${euro(los.opzet_eenmalig)} eenmalig</td><td>zit erbij</td></tr>
            <tr class="som"><th scope="row">Per maand</th><td>${euro(groeiMetAds)}<small>${pm(groei)} + ${euro(los.prijs_pm)}</small></td><td>${pm(top)}</td></tr>
          </tbody>
        </table>
      </div>
      <p style="margin-top:1.5rem">${esc(top.naam)} kost ${euro(verschilTop)} per maand meer. Daarvoor komen er tot ${extra} extra pagina's per maand bij en een kennisartikel met posts. Heb je die niet nodig, dan betaal je met ${esc(groei.naam)} en los Ads-beheer per maand minder.</p>
    </div>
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
          <li><strong>${esc(jaarNamen)} voor een jaar vastleggen:</strong> ${P.jaarkorting_procent}% korting. ${metKorting.map((k) => `${esc(k.naam)} is dan ${euro(jaarPrijs(k))}`).join(' en ')} per maand.</li>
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
${startersEnVastlopers()}
${vergelijking()}
${losAds()}
${stapOmhoog()}`;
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
    <p>Net begonnen, of ken je een ondernemer die vastloopt? <a href="/prijzen#starters" class="link">Lees wat ik dan voor je kan doen</a>.</p>
    <div class="knoppen"><a href="/prijzen" class="knop open">Bekijk alle details</a></div>`;
}

// ── FAQ homepage ────────────────────────────────────────────────────────────
// Elk antwoord staat ook elders op de site: prijs, planning en eigendom op /website-laten-maken, de bestaande
// website op /website-laten-maken-dongen, de looptijden op /prijzen. Pas je daar iets aan, doe het dan ook hier.
export const HOME_FAQ = [
  { vraag: 'Wat kost een website met lokale SEO voor een zzp\'er of klein bedrijf?', antwoord: `De website kost ${euro(P.website_eenmalig)} eenmalig. Daarna betaal je ${pm(byId.start)} per maand voor hosting en onderhoud. Wil je ook gevonden worden in je regio, dan kies je een pakket met lokale SEO: ${metKorting.map((k) => `${k.naam} voor ${pm(k)}`).join(' of ')} per maand. Bij ${top.naam} zit ook ${los.naam}. Alle bedragen zijn ${BTW}.` },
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
  { vraag: 'Wat is het verschil tussen de pakketten?', antwoord: `${byId.start.naam} (${pm(byId.start)} per maand) houdt je website online en bijgehouden, met een ingericht Google Bedrijfsprofiel. ${groei.naam} (${pm(groei)} per maand) voegt lokale SEO toe en laat je groeien: tot ${groei.paginas_pm} nieuwe plaats- of dienstpagina's per maand, je Bedrijfsprofiel bijgehouden, een reviewlink met QR-code en een maandoverzicht. ${byId.top.naam} (${pm(byId.top)} per maand, ook met lokale SEO) doet dat met tot ${byId.top.paginas_pm} pagina's per maand, plus ${los.naam} en een kennisartikel per maand met kant-en-klare posts. De website kost bij elk pakket ${euro(P.website_eenmalig)} eenmalig. Alle bedragen ${BTW}.` },
  { vraag: 'Kan ik later overstappen?', antwoord: 'Ja. Naar een hoger pakket kan op elk moment. Naar een lager pakket kan na de minimale looptijd.' },
  { vraag: 'Hoe lang zit ik vast?', antwoord: `${pakketten.map((k) => `${k.naam}: ${k.looptijd.replace(/^./, (c) => c.toLowerCase())}`).join('. ')}. Los ${los.naam}: ${looptijdKlein(los)}. Leg je ${jaarNamen} voor een jaar vast, dan krijg je ${P.jaarkorting_procent}% korting: ${metKorting.map((k) => `${k.naam} is dan ${euro(jaarPrijs(k))}`).join(' en ')} per maand.` },
  { vraag: `Kan ik alleen ${los.naam} nemen?`, antwoord: `Ja, je hebt er geen pakket en geen website van mij voor nodig. Het kost ${euro(los.prijs_pm)} per maand, plus ${euro(los.opzet_eenmalig)} eenmalig voor de opzet. Bij ${top.naam} zit het er al bij.` },
  { vraag: 'Zitten de advertentiekosten in de prijs?', antwoord: `Nee. Wat je aan advertenties uitgeeft, betaal je rechtstreeks aan Google. Dat is bij los beheer zo en bij ${top.naam} ook. Je bepaalt zelf hoeveel je per dag uitgeeft.` },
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

/** Los Google Ads-beheer: alleen in het aanbod van /prijzen, niet bij de diensten op de andere pagina's. */
function losOffers() {
  const basis = { '@type': 'Offer', priceCurrency: 'EUR', url: `${SITE}/prijzen` };
  return [
    { ...basis, '@id': `${SITE}/prijzen#ads-beheer`, name: los.naam, price: String(los.prijs_pm),
      priceSpecification: { '@type': 'UnitPriceSpecification', price: String(los.prijs_pm), priceCurrency: 'EUR', unitCode: 'MON', unitText: 'maand', valueAddedTaxIncluded: false },
      description: `Ook zonder pakket. ${los.looptijd}. Advertentiekosten betaal je rechtstreeks aan Google. ${Btw}.` },
    { ...basis, '@id': `${SITE}/prijzen#ads-opzet`, name: 'Google Ads opzetten', price: String(los.opzet_eenmalig),
      priceSpecification: { '@type': 'PriceSpecification', price: String(los.opzet_eenmalig), priceCurrency: 'EUR', valueAddedTaxIncluded: false },
      description: `Eenmalig, bij los ${los.naam}. Campagne opzetten, aanvragen meetbaar maken en de landingspagina controleren. ${Btw}.` },
  ];
}

export function prijzenSchema() {
  const graph = [
    { '@type': 'OfferCatalog', '@id': `${SITE}/prijzen#aanbod`, name: 'Pakketten Stam Core', url: `${SITE}/prijzen`, itemListElement: [...offers(), ...losOffers()] },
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
    ...pakketten.map((k) => `<option value="${esc(k.naam)}" data-pakket="${esc(k.id)}"${k.seo ? ' data-seo' : ''}${heeftAds(k) ? ' data-ads' : ''}>${esc(k.naam)}${k.seo ? ` (${esc(k.label.replace(/^./, (c) => c.toLowerCase()))})` : ''}, ${pm(k)} per maand</option>`),
    `<option value="Los ${esc(los.naam)}" data-pakket="${esc(los.id)}" data-ads data-los>Los ${esc(los.naam)}, ${euro(los.prijs_pm)} per maand</option>`,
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
