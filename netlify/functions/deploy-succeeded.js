// Netlify roept deze functie AUTOMATISCH aan na elke geslaagde deploy (de functienaam
// 'deploy-succeeded' is een Netlify-trigger, net als 'submission-created').
// Hij meldt de nieuwe en gewijzigde pagina's uit sitemap.xml aan via IndexNow: Bing, Yandex,
// Seznam, Naver en andere zoekmachines die het protocol volgen. Google doet niet mee met
// IndexNow; voor Google draait na de deploy `npm run seo:aanmelden` (zie seo/README.md).
// "Nieuw of gewijzigd" = lastmod in de sitemap is vandaag of gisteren (lastmod komt uit git).
// De sleutel is volgens het protocol openbaar: hij staat ook als /{sleutel}.txt in de root.
const SITE = "https://stam-core.nl";
const SLEUTEL = "a1f14571a25201b8646193a0348edf99";
const VENSTER_DAGEN = 1;

const vandaag = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());
function dagenTerug(iso, n) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

async function sitemap(payload) {
  for (const bron of [payload.deploy_ssl_url, SITE].filter(Boolean)) {
    try {
      const res = await fetch(bron.replace(/\/$/, "") + "/sitemap.xml");
      if (res.ok) return await res.text();
    } catch (e) { /* volgende bron proberen */ }
  }
  throw new Error("sitemap.xml niet bereikbaar");
}

exports.handler = async (event) => {
  let payload = {};
  try { payload = JSON.parse(event.body || "{}").payload || {}; } catch (e) { /* lege payload */ }
  if (payload.context && payload.context !== "production") return { statusCode: 200, body: "geen productie-deploy" };
  try {
    const grens = dagenTerug(vandaag(), VENSTER_DAGEN);
    const xml = await sitemap(payload);
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)]
      .filter((m) => m[2].slice(0, 10) >= grens && m[1].startsWith(SITE + "/"))
      .map((m) => m[1]);
    if (!urls.length) {
      console.log("IndexNow: geen nieuwe of gewijzigde pagina's in deze deploy");
      return { statusCode: 200, body: "niets aan te melden" };
    }
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: "stam-core.nl", key: SLEUTEL, keyLocation: SITE + "/" + SLEUTEL + ".txt", urlList: urls.slice(0, 10000) }),
    });
    console.log("IndexNow: " + urls.length + " URL('s) aangemeld, status " + res.status);
    return { statusCode: 200, body: "indexnow " + res.status + " (" + urls.length + ")" };
  } catch (e) {
    console.log("IndexNow-fout: " + (e && e.message));
    return { statusCode: 200, body: "fout" };
  }
};
