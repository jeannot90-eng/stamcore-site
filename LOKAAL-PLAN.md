# Lokaal plan Stam Core: dienstpagina's per plaats (ring 1: Oosterhout)

> **Voor Claude Code.** Zet dit bestand in de root van de repo van stam-core.nl als `LOKAAL-PLAN.md`, naast `SEO-PLAN.md` en `KENNIS-WORKFLOW.md`.
> Zeg: *"Lees LOKAAL-PLAN.md en voer §9 uit."*
> Bij tegenstrijdigheid met SEO-PLAN.md geldt de strengste regel.

---

## 0. Doel

Stam Core wordt eerst lokaal goed vindbaar voor ondernemers in en rond Oosterhout, en breidt daarna ring voor ring uit:

| Ring | Plaatsen | Wanneer |
|---|---|---|
| 1 | Oosterhout | Nu |
| 2 | Breda, Tilburg, Dongen, Geertruidenberg (incl. Raamsdonksveer), Made | Als ring 1 geïndexeerd is en vertoningen krijgt |
| 3 | Etten-Leur, Waalwijk, Roosendaal, Bergen op Zoom, Drimmelen | Na evaluatie van ring 2 |

De bestaande glazenwassers-pagina's (`/website-glazenwasser*`) blijven ongewijzigd staan. Dit plan voegt een tweede spoor toe: **Stam Core als lokaal webbureau** voor alle soorten ondernemers.

**Diensten per plaats:**
1. Website laten maken
2. Lokale SEO
3. Google Ads uitbesteden (alleen publiceren als de prijs is ingevuld, zie §5)

---

## 1. Harde regels

1. **Geen verzonnen feiten, klanten, cijfers of resultaten.** Alleen de cases en feiten uit §4. Lokale feiten over een plaats alleen met bron in het JSON-bestand (gemeente, CBS, Wikipedia); niet te verifiëren = weglaten.
2. **Geen beloftes over posities, aantallen klanten of omzet.**
3. **Geen concurrenten** (andere webbureaus) bij naam noemen of afkraken.
4. **Geen schoonmaak- of glazenwassersbedrijven als voorbeeldbranche** op de pagina's voor Oosterhout en ring 2. Jeannot doet in zijn eigen regio geen SEO voor schoonmaakbedrijven. Kies andere voorbeelden: kappers, installateurs, hoveniers, rijscholen, schilders, horeca, winkels, coaches, bouw en klussers.
5. **Reviews:** nooit reviewteksten van Google overnemen of samenvatten zonder toestemming, en geen `aggregateRating` in de structured data voor Stam Core zelf. Link wel naar het Google Bedrijfsprofiel (https://maps.google.com/?cid=17300764218077348729, staat in `seo/lokaal/diensten.json`).
6. **Prijzen** alleen uit `seo/config.json` (pakketten Start, Groei, Top en de website van €350).
7. **Eén echte vestigingsplaats:** Oosterhout, zonder straat en huisnummer. Plaatspagina's buiten Oosterhout gebruiken `areaServed`, nooit een nep-adres.
8. Bronvermeldingen nooit in de paginatekst, alleen in de JSON.
9. Toon: Nederlands, je/jij, van ondernemer tot ondernemer, kort en concreet. Geen bureautaal.

---

## 2. URL's en paginatypes

Controleer eerst welke pagina's er al zijn. Bestaat een algemene dienstpagina al, hergebruik die als pijler en verander de URL niet.

| Type | URL-patroon | Voorbeeld |
|---|---|---|
| Pijler (als die nog niet bestaat) | `/website-laten-maken`, `/lokale-seo`, `/google-ads-uitbesteden` | `/lokale-seo` |
| Dienst × plaats | `/{dienst}-{plaats}` | `/website-laten-maken-oosterhout` |
| Werkgebied (hub) | `/werkgebied` | Alle plaatsen en diensten, gegroepeerd per ring |

Bestaat er al een pagina die op dezelfde zoekintentie mikt (bijvoorbeeld de homepage op "website laten maken Oosterhout")? Meld dat in je plan en stel voor hoe je kannibalisatie voorkomt.

---

## 3. Opbouw van een dienst × plaats-pagina

**Title (≤ 60 tekens):** bijv. `Website laten maken in Oosterhout | Stam Core`
**Meta (120–160 tekens):** dienst, plaats, één concreet voordeel, prijsindicatie uit config.
**H1:** uniek per pagina, bijv. *Een website laten maken in Oosterhout, door een ondernemer uit Oosterhout*.

| # | Blok | Uniek? | Inhoud |
|---|---|---|---|
| 1 | Hero | ✅ | H1, 2–3 zinnen, CTA's: gratis website-scan en WhatsApp |
| 2 | Waarom lokaal | ✅ | Stam Core zit in Oosterhout; Jeannot runt hier ook Kustermans Glas & Gevelreiniging, dus je praat met een ondernemer uit de buurt. Langskomen of afspreken kan. |
| 3 | Ondernemen in {plaats} | ✅ verplicht | 150–250 woorden met geverifieerde feiten over de lokale ondernemersstructuur (centrum en winkelgebieden, bedrijventerreinen, kernen) en wat dat betekent voor gevonden worden. Bronnen in de JSON. |
| 4 | Wat je krijgt | ⚪ per dienst | Website / lokale SEO / Ads: wat het is, in gewone taal |
| 5 | Cases | ⚪ gedeeld | Uit §4, kort, met link naar `/werk` |
| 6 | Prijzen | ⚪ uit config | Compact blok met de drie pakketten, link naar `/prijzen` |
| 7 | FAQ | ✅ deels | 4–5 vragen, waarvan 2 plaatsgebonden (bijv. "Kom je ook langs in {kern}?", "Werk je ook voor bedrijven in {buurplaats}?") |
| 8 | CTA | ✅ | Gratis website-scan + "Even bellen of langskomen?" |
| 9 | Andere diensten en plaatsen | ⚪ automatisch | Links naar de andere diensten in dezelfde plaats en dezelfde dienst in buurplaatsen (alleen live pagina's) |

Minimaal 700 woorden, waarvan ≥ 300 in de unieke blokken. Breadcrumb: Home › {Dienst} › {Plaats}.

**Schema:** `Service` (provider = het bestaande `ProfessionalService` via `@id`, `areaServed` = `City` met `sameAs` naar Wikidata en Wikipedia, opgezocht en gecontroleerd), `FAQPage`, `BreadcrumbList`.

---

## 4. Cases die je mag gebruiken

| Case | Wat je mag zeggen | Status |
|---|---|---|
| Clean up support Nederland | Merk, website, lokale SEO met plaatspagina's, Google Bedrijfsprofiel en reviewlink; Lighthouse SEO 100, Best Practices 100; de eerste aanvraag via het contactformulier kwam binnen op 25 november 2026 | Mag |
| Toilethelden.nl | Nieuw verhuurmerk met website; de eerste aanvraag via het contactformulier kwam binnen op 25 november 2026 | Mag |
| Autorijschool Lisette (Oosterhout) | Website | **Pas na livegang (gepland 1 januari 2027) en na akkoord van de klant.** Tot die tijd niet noemen. Zet in de data `status: "wacht-op-livegang"`. |

Geen andere klanten noemen zonder dat Jeannot ze toevoegt.

---

## 5. Google Ads-pagina

*(2026-12-29: Ads-beheer staat met prijs op `/prijzen`, zie `prijzen.los` in `seo/config.json`. Deze pagina blijft concept tot Jeannot ja zegt op publiceren.)* Google Ads-beheer stond tot dan onder "Binnenkort" op `/prijzen`. Bouw de pagina `/google-ads-uitbesteden-oosterhout` (en zo nodig de pijler) als **concept**, maar **publiceer hem niet** zolang `prijzen.ads_beheer_pm` niet is ingevuld in `seo/config.json`. *(2026-12-12, besluit Jeannot: er komt voorlopig geen prijs bij Ads-beheer; de pagina blijft concept tot Jeannot iets anders besluit, zie `publiceren_zonder_prijs` in `seo/lokaal/diensten.json`.)* Zodra de prijs er staat: verplaats Google Ads-beheer op `/prijzen` van "Binnenkort" naar een echte dienst, en publiceer.

Inhoud: wat Ads-beheer is, waarom het lokaal sneller aanvragen oplevert dan SEO, dat het advertentiebudget apart is en rechtstreeks naar Google gaat, en dat Jeannot er jarenlange ervaring mee heeft voor zijn eigen bedrijf. Geen beloftes over kosten per klik of aantallen aanvragen.

---

## 6. Interne links

- Homepage: nieuw blok "Werkgebied" met link naar `/werkgebied` en de Oosterhout-pagina's.
- Footer: kolom "Werkgebied" met de plaatsen die live zijn.
- Pijlers → alle dienst × plaats-pagina's van die dienst.
- `/werkgebied` → alle pagina's, per ring gegroepeerd.
- Kennisartikelen die over websites, vindbaarheid of Ads gaan: één link naar de passende Oosterhout-pagina.

---

## 7. Datamodel en generator

Hergebruik de bestaande generator en `seo:check`. Voeg toe:
- `seo/lokaal/diensten.json`: per dienst de gedeelde blokken, FAQ-pool en paginapatronen.
- `seo/lokaal/plaatsen/{plaats}.json`: `plaats`, `slug`, `ring`, `kernen`, `ondernemen` (tekst), `buurplaatsen`, `wikidata`, `wikipedia`, `bronnen`, en per dienst `title`, `meta`, `h1`, `intro`, `faq_plaats` (4), `aanpak_titel`, `aanpak`, `voorbeelden_titel`, `voorbeelden`, `zoek_titel`, `zoek`, `kort`, `status`.
- Breid `seo:check` uit met de regels uit §1 (geen schoonmaak- of glazenwassersvoorbeelden op deze pagina's, geen `aggregateRating`, geen Lisette zolang de status `wacht-op-livegang` is, geen Ads-pagina zonder prijs) en de bestaande uniekheidscheck tussen alle dienst × plaats-pagina's.

---

## 8. Meten

Maak `seo/lokaal/AANVRAGEN.md`: een tabel die Jeannot wekelijks bijwerkt met datum, plaats, dienst, en hoe de klant Stam Core vond (Google, Maps, kaartje, via-via, Ads). Doel: 2 lokale aanvragen per week binnen 3 maanden. Voeg een optioneel veld "Hoe heb je ons gevonden?" toe aan het contactformulier.

---

## 9. Eerste opdracht

1. Lees dit plan, `SEO-PLAN.md`, `KENNIS-WORKFLOW.md` en de repo.
2. Laat Jeannot een kort plan zien: welke pagina's er al zijn, welke je toevoegt, en hoe je kannibalisatie met de homepage voorkomt. Wacht op akkoord.
3. Bouw `/werkgebied`, zo nodig de pijlers, `/website-laten-maken-oosterhout` en `/lokale-seo-oosterhout`. De Ads-pagina als concept (§5).
4. Draai `npm run seo:all`, laat het rapport zien, en wacht op Jeannots review voordat je publiceert.
5. Daarna: geef de lijst met URL's voor indexering in Search Console (`npm run seo:aanmelden` geeft die, belangrijkste eerst), en een lijst met alle `[[INVULLEN]]`-punten.
