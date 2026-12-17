---
status: live
title: PHP-lek: is jouw website nog veilig? | Stam Core
meta: PHP-lek in het nieuws en PHP 8.2 stopt op 31 december. Lees in gewone taal of jouw website risico loopt en hoe je het in een kwartier zelf controleert.
h1: PHP-lek in het nieuws: is jouw website nog veilig?
zoekwoord: php lek
datePublished: 2026-12-17
dateModified: 2026-12-17
og: ["PHP-lek in het nieuws:", "is jouw website veilig?", "PHP 8.2 stopt op 31 december.", "Zo check je het zelf."]
gerelateerd: ["website-traag-op-mobiel", "domeinnaam-kiezen-bedrijf"]
faq: [{"vraag": "Moet ik iets doen als mijn site met Wix, Squarespace of een andere websitebouwer is gemaakt?", "antwoord": "Meestal niet. Bij zo'n websitebouwer regelt de aanbieder de servertechniek, en daarmee ook de updates. Jij hoeft er niets voor in te stellen. Twijfel je, kijk dan in de helppagina's van je websitebouwer."}, {"vraag": "Kost een PHP-upgrade geld?", "antwoord": "Bij de meeste hostingpartijen zet je de nieuwe versie gratis aan in het hostingpaneel. Het kost wel tijd als een oud thema of een oude plugin niet met de nieuwe versie overweg kan. Dan moet dat eerst worden bijgewerkt of vervangen."}, {"vraag": "Is mijn site gehackt als hij op een oude PHP-versie draait?", "antwoord": "Nee, niet automatisch. Een oude versie betekent dat nieuwe lekken niet meer worden gedicht, en dus dat het risico groter wordt naarmate de tijd verstrijkt. Het is een reden om te upgraden, geen reden tot paniek."}, {"vraag": "Wat als mijn webbouwer niet meer te bereiken is?", "antwoord": "Dan heb je twee dingen nodig: de inloggegevens van je hosting en van het beheer van je website. Met die twee kan een andere webbouwer de site overnemen, controleren en bijwerken. Zorg dat je ze altijd zelf hebt, ook als alles goed loopt."}]
bronnen: ["https://www.php.net/supported-versions.php (ondersteunde versies: PHP 8.2 beveiligingsupdates tot 31 december 2026; 8.3 tot 31 december 2027; 8.4 tot 31 december 2028; 8.5 tot 31 december 2029; 8.6 tot 31 december 2030)", "https://www.php.net/archive/2026.php#2026-12-17-1 (17 december 2026: PHP 8.2.37, 8.3.38, 8.4.29, 8.5.14 en 8.6.1 uitgebracht als beveiligingsupdates; alle gebruikers van PHP 8.2 tot en met 8.6 wordt aangeraden bij te werken)", "https://www.php.net/archive/2026.php#2026-12-16-1 (aankondiging 16 december: release op 17 december tussen 14:00 en 14:30 UTC; hoogste beoordeling kritiek; de kritieke problemen vragen een niet-standaard instelling of een ongebruikelijke opzet)", "https://www.php.net/ChangeLog-8.php (changelog 17 december: reparaties onder meer in de Apache-module, OPcache, MySQLnd, PHP-FPM, sessies en SOAP)", "https://thehackernews.com/2026/12/to-me-my-php-admins-get-ready-for.html (aangekondigde kritieke beveiligingsupdate op 17 december 2026 tussen 14:00 en 14:30 UTC voor alle ondersteunde versies; de kritieke problemen vragen volgens PHP een niet-standaard instelling of een ongebruikelijke opzet)", "https://security.utoronto.ca/advisories/security-advisory-critical-php-security-release-session-engine-and-php-fpm-flaws/ (release 19 november 2026: 18 lekken, 7 kritiek; PHP 8.2 tot en met 8.5 getroffen; PHP 8.1 en ouder krijgen geen oplossing; opgelost in 8.2.36, 8.3.37, 8.4.28 en 8.5.13)", "https://wordpress.org/about/requirements/ (WordPress raadt PHP 8.3 of hoger aan)"]
---
Er is een PHP-lek in het nieuws, maar paniek is niet nodig. PHP is de techniek waar veel websites op draaien, waaronder de meeste WordPress-sites, en de makers dichten lekken regelmatig met updates. Het risico zit bij sites die op een verouderde versie draaien of waar niemand naar omkijkt. Met één vraag aan je hostingpartij weet je binnen een kwartier hoe jouw website ervoor staat.

## Wat is PHP, en draait mijn website erop?

Vergelijk je website met een auto. Wat je ziet, de teksten, foto's en knoppen, is de carrosserie. PHP is een deel van de motor: het draait op de server van je hostingpartij en zet bij elk bezoek de pagina in elkaar.

Draait je website op WordPress, dan draait hij vrijwel zeker op PHP. Hetzelfde geldt voor veel webwinkels en oudere maatwerksites. Is je site gemaakt met een websitebouwer zoals Wix of Squarespace, dan regelt de aanbieder de servertechniek en hoef jij hier niets voor te doen.

Weet je niet waarmee je site gemaakt is? Kijk dan of je ooit inlogt via een adres dat eindigt op `/wp-admin`. Dan is het WordPress.

## Wat is er aan de hand met het PHP-lek?

Op 17 december 2026 heeft PHP beveiligingsupdates uitgebracht voor alle versies die nog ondersteund worden: PHP 8.2.37, 8.3.38, 8.4.29, 8.5.14 en 8.6.1. PHP had de release een dag eerder aangekondigd en de zwaarste problemen als kritiek beoordeeld. Het advies van PHP: gebruik je PHP 8.2 tot en met 8.6, werk dan bij naar de nieuwe versie.

De reparaties zitten onder meer in de koppeling met de webserver Apache, in OPcache (het onderdeel dat PHP sneller maakt) en in de verbinding met MySQL-databases. Dat zijn onderdelen op de server, dus het bijwerken ligt bij je hostingpartij of je webbouwer.

Een belangrijke nuance uit de aankondiging: de kritieke problemen spelen volgens PHP alleen bij een niet-standaard instelling of een ongebruikelijke opzet van de server. Een gewone website op een nette hosting loopt dus minder risico dan de koppen doen vermoeden.

Het is ook niet de eerste keer dit najaar. Op 19 november 2026 dichtte PHP 18 lekken, waarvan er zeven als kritiek waren beoordeeld. Die zaten in PHP 8.2 tot en met 8.5 en zijn opgelost in de versies die toen verschenen. Voor PHP 8.1 en ouder kwam er toen geen oplossing, en nu ook niet.

Dat laatste is het eigenlijke verhaal. Een lek dat gedicht wordt, is na de update geen probleem meer. Een lek in een versie die geen updates meer krijgt, blijft openstaan.

## Waarom 31 december belangrijk is voor je website

Elke PHP-versie krijgt een paar jaar beveiligingsupdates. Daarna stopt de ondersteuning en worden nieuwe lekken in die versie niet meer gedicht.

Voor PHP 8.2 is die datum 31 december 2026. Draait jouw site daarop, dan is hij na de jaarwisseling niet ineens onveilig, maar elk nieuw lek dat daarna wordt gevonden, blijft openstaan. Hoe langer je wacht, hoe groter dat risico.

| Versie | Beveiligingsupdates tot |
|---|---|
| PHP 8.1 en ouder | Gestopt |
| PHP 8.2 | 31 december 2026 |
| PHP 8.3 | 31 december 2027 |
| PHP 8.4 | 31 december 2028 |
| PHP 8.5 | 31 december 2029 |
| PHP 8.6 | 31 december 2030 |

WordPress raadt zelf PHP 8.3 of hoger aan. Dat is dus ook een goede ondergrens voor je eigen site.

## Zo check je het zelf: stap voor stap

1. **Zoek uit bij wie je site gehost wordt.** Dat staat meestal op de factuur die je elk jaar voor je hosting krijgt. Heeft je webbouwer alles geregeld, vraag het dan aan hem.
2. **Log in op het hostingpaneel** of stel je hostingpartij één vraag: "Welke PHP-versie gebruikt mijn website, staat de beveiligingsupdate van 17 december erop, en wordt PHP automatisch bijgewerkt?"
3. **Draait je site op 8.2 of ouder?** Vraag dan om een overstap naar 8.3 of hoger. Bij veel hostingpartijen doe je dat zelf met een paar klikken in het paneel.
4. **Werk bij WordPress eerst alles bij.** Maak een back-up, werk daarna het thema en alle plugins bij, en zet pas dan de PHP-versie omhoog. Zo voorkom je dat een oude plugin je site laat crashen.
5. **Test je site daarna.** Open de belangrijkste pagina's op je telefoon en verstuur het contactformulier één keer naar jezelf. Komt het bericht aan, dan werkt het weer.
6. **Ruim op.** Plugins die je niet meer gebruikt, verwijder je helemaal. Elke plugin die er staat, is een deur die je moet blijven onderhouden.

## Dit kun je vandaag nog doen

- [ ] Opzoeken bij wie je website gehost is
- [ ] Je hostingpartij vragen welke PHP-versie je site gebruikt en of de update van 17 december erop staat
- [ ] Een back-up laten maken of zelf maken
- [ ] WordPress, je thema en je plugins bijwerken
- [ ] Een upgrade naar PHP 8.3 of hoger aanvragen als je op 8.2 of ouder zit
- [ ] Je inloggegevens van hosting en website op een veilige plek bewaren

## Wanneer opnieuw beginnen slimmer is

Soms is bijwerken meer werk dan het lijkt. Een site die al jaren niet is aangeraakt, met een thema dat niet meer wordt onderhouden en een rij verouderde plugins, kan bij een PHP-upgrade gaan haperen. Dan betaal je voor uren uitzoekwerk aan een site die daarna nog steeds oud is.

Ook snelheid speelt mee: een site die op elk bezoek de pagina's opnieuw in elkaar zet, met veel plugins, is vaak traag op de telefoon. Waarom dat zo is, lees je in [waarom je website traag is op mobiel](/kennis/website-traag-op-mobiel).

De websites die Stam Core bouwt, draaien niet op PHP en hebben geen plugins. Het zijn vaste pagina's die de server alleen hoeft te versturen, dus een lek als dit speelt daar niet. Wil je weten wat zo'n site kost en wat erbij zit, kijk dan bij [een website laten maken](/website-laten-maken).

## Samengevat

Het PHP-lek klinkt groot, maar met een bijgewerkte site bij een goede hostingpartij is het risico klein. De updates van 17 december zijn uit, dus vraag na of ze op jouw site staan. Let vooral op de datum van 31 december: draait je site op PHP 8.2 of ouder, stap dan over naar 8.3 of hoger, en werk WordPress en je plugins eerst bij.

Weet je niet hoe jouw website ervoor staat? Doe dan de [gratis website-scan](/website-scan) of stuur me je webadres via WhatsApp. Dan kijk ik gratis of je site op WordPress draait en wat er moet gebeuren.
