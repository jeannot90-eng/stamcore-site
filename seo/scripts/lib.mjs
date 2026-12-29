/* Gedeelde helpers voor build.mjs, check.mjs en sitemap.mjs. Geen dependencies. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SEO = path.join(ROOT, 'seo');
export const GENERATOR_MARK = '<meta name="generator" content="stamcore-seo">';
export const PREVIEW_DIR = '_preview';

export const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
export const exists = (p) => fs.existsSync(path.join(ROOT, p));
export const readJson = (p) => JSON.parse(read(p));

export const config = readJson('seo/config.json');
export const SITE = config.site;

// ── Tekst ──────────────────────────────────────────────────────────────────
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const slugify = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const words = (s) => String(s).split(/\s+/).filter(Boolean);
export const asParagraphs = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/\n\s*\n/)).map((s) => s.trim()).filter(Boolean);
export const euro = (n) => `€${n}`;

const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
export const datumLeesbaar = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return `${d} ${MAANDEN[m - 1]} ${y}`; };
export const today = () => new Date().toISOString().slice(0, 10);

// Tokens uit config die in niche-/stadsteksten mogen staan, bijv. {groei_pm}.
// Per pakket: {start_pm}, {groei_pm}, {top_pm} (bedrag) en {start_looptijd} enz. (tekst).
const p = config.prijzen;
/** Prijs per maand als je een jaar vastlegt (alleen pakketten met SEO), afgerond op hele euro's. */
export const jaarPrijs = (k) => Math.round(k.prijs_pm * (1 - p.jaarkorting_procent / 100));
export const TOKENS = {
  website_eenmalig: euro(p.website_eenmalig),
  ...Object.fromEntries(p.pakketten.filter((k) => k.seo).map((k) => [`${k.id}_jaar_pm`, euro(jaarPrijs(k))])),
  vanaf_pm: euro(Math.min(...p.pakketten.map((k) => k.prijs_pm))),
  btw: p.btw,
  starter_pm: euro(p.starters.prijs_pm),
  ads_pm: euro(p.los.prijs_pm),
  ads_opzet: euro(p.los.opzet_eenmalig),
  ...Object.fromEntries(p.pakketten.flatMap((k) => [
    [`${k.id}_pm`, euro(k.prijs_pm)],
    [`${k.id}_looptijd`, k.looptijd.replace(/^./, (c) => c.toLowerCase())],
    ...(k.paginas_pm ? [[`${k.id}_paginas`, `tot ${k.paginas_pm}`]] : []),
  ])),
};
export function fillTokens(s, extra = {}) {
  const all = { ...TOKENS, ...extra };
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (k in all ? all[k] : m));
}

/** {{veld}} = ge-escaped, {{{veld}}} = ruwe HTML. Onbekend veld = fout. */
export function render(tpl, vars) {
  return tpl
    .replace(/\{\{\{(\w+)\}\}\}/g, (_, k) => { if (!(k in vars)) throw new Error(`template: onbekend veld {{{${k}}}}`); return vars[k]; })
    .replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in vars)) throw new Error(`template: onbekend veld {{${k}}}`); return esc(vars[k]); });
}

// ── Data ───────────────────────────────────────────────────────────────────
export function loadNiches() {
  const dir = path.join(SEO, 'niches');
  return Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.json'))
    .map((f) => { const n = readJson(`seo/niches/${f}`); return [n.key, n]; }));
}

export function loadCities() {
  const dir = path.join(SEO, 'cities');
  if (!fs.existsSync(dir)) return []; // sinds december 2026 geen stadspagina's meer
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => ({ ...readJson(`seo/cities/${f}`), _file: `seo/cities/${f}` }));
}

export function cityInfo(c, niche) {
  const slug = `website-${niche.key}-${slugify(c.slug || c.stad)}`;
  return { slug, file: `${slug}.html`, url: `/${slug}`, canonical: `${SITE}/${slug}` };
}

export const isExcluded = (stad) => config.uitgesloten.some((u) => slugify(u) === slugify(stad));

// Eenvoudige frontmatter: key: waarde per regel, waarden mogen JSON zijn (arrays/objecten/strings).
export function parseFrontmatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: src };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const mm = line.match(/^(\w+):\s*(.*)$/);
    if (!mm) continue;
    const v = mm[2].trim();
    try { data[mm[1]] = JSON.parse(v); } catch { data[mm[1]] = v.replace(/^["']|["']$/g, ''); }
  }
  return { data, body: m[2] };
}

export function loadArticles() {
  const dir = path.join(SEO, 'articles');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => {
    const { data, body } = parseFrontmatter(read(`seo/articles/${f}`));
    const slug = data.slug || f.replace(/\.md$/, '');
    return { ...data, slug, body, _file: `seo/articles/${f}`, file: `kennis/${slug}.html`, url: `/kennis/${slug}`, canonical: `${SITE}/kennis/${slug}` };
  });
}

// ── Maps-scan (CSV) ──────────────────────────────────────────────────────────
export function parseScan(relPath) {
  const lines = read(relPath).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const header = lines.shift().split(',').map((h) => h.trim());
  return lines.map((l) => {
    const cells = l.split(',').map((c) => c.trim());
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']));
  });
}

/** Rekent gemiddelden en tellingen uit en bepaalt welke 2–3 kansregels gelden. */
export function analyseScan(rows, stad) {
  const n = rows.length;
  const ja = (k) => rows.filter((r) => r[k]?.toLowerCase() === 'ja').length;
  const reviews = rows.map((r) => Number(r.reviews) || 0);
  const scores = rows.map((r) => Number(String(r.score).replace(',', '.')) || 0).filter((s) => s > 0);
  const gemReviews = Math.round(reviews.reduce((a, b) => a + b, 0) / (n || 1));
  const gemScore = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1).replace('.', ',') : null;
  const fotos = rows.map((r) => Number(r.fotos) || 0);
  const gemFotos = Math.round(fotos.reduce((a, b) => a + b, 0) / (n || 1));
  const t = { website: ja('eigen_website'), plaats: ja('plaatspaginas'), reageert: ja('reageert_op_reviews'), weinigFotos: fotos.filter((f) => f < 10).length };
  // "geen van de 3 heeft", "alle 3 hebben", "2 van de 3 hebben"
  const deel = (k, ev, mv) => (k === 0 ? (n === 2 ? `geen van beide ${ev}` : `geen van de ${n} ${ev}`) : k === n ? (n === 2 ? `allebei ${mv}` : `alle ${n} ${mv}`) : `${k} van de ${n} ${k === 1 ? ev : mv}`);
  const Deel = (...a) => deel(...a).replace(/^./, (c) => c.toUpperCase());
  // Welke kansregels gelden (in volgorde van belang); de formulering kiest kansen.mjs per stad.
  const regels = [];
  if (n - t.plaats >= 2) regels.push({ regel: 'plaats', k: n - t.plaats });
  if (n - t.reageert >= 2) regels.push({ regel: 'reageert', k: n - t.reageert });
  regels.push({ regel: gemReviews < 30 ? 'reviewsLaag' : 'reviewsHoog', k: gemReviews });
  if (regels.length < 3 && t.weinigFotos >= 2) regels.push({ regel: 'fotos', k: t.weinigFotos });
  if (regels.length < 3 && n - t.website >= 1) regels.push({ regel: 'website', k: n - t.website });
  if (regels.length < 2) regels.push({ regel: 'basis', k: 0 });
  const drie = n === 3 ? 'drie' : n === 2 ? 'twee' : String(n);
  // Optionele kolom type_bedrijf (hoofdcategorie in Maps): alleen gebruiken als elke rij hem heeft.
  // Uitspraken over het soort bedrijf bovenaan komen uitsluitend hieruit, nooit uit losse tekst.
  const types = rows.map((r) => (r.type_bedrijf || '').toLowerCase());
  const typeBekend = n > 0 && types.every(Boolean);
  if (typeBekend) t.nietGlazenwasser = types.filter((x) => x !== 'glazenwasser').length;
  const soort = typeBekend && types.filter((x) => x !== 'glazenwasser').every((x) => x === 'schoonmaakbedrijf') ? 'schoonmaakbedrijf' : 'ander soort bedrijf';
  const typeZin = typeBekend && t.nietGlazenwasser ? ` In ${stad} ${t.nietGlazenwasser === 1 ? 'staat' : 'staan'} ${t.nietGlazenwasser === n ? (n === 2 ? 'beide' : `alle ${n}`) : `${t.nietGlazenwasser} van de ${n}`} bedrijven bovenaan in Google Maps niet als glazenwasser ingeschreven, maar als ${soort}.` : '';
  const samenvatting = `De ${drie} bedrijven bovenaan in ${stad} hebben gemiddeld ${gemReviews} reviews${gemScore ? ` en een gemiddelde score van ${gemScore}` : ''}. ${Deel(t.website, 'heeft', 'hebben')} een eigen website, en ${deel(t.plaats, 'heeft', 'hebben')} pagina's per plaats of wijk in ${stad}.${typeZin}`;
  return {
    n, gemReviews, gemScore, gemFotos, tellingen: t, regels: regels.slice(0, 3), samenvatting,
    datum: rows[0]?.datum, zoekterm: rows[0]?.zoekterm,
  };
}

// ── HTML-analyse (voor check en sitemap) ─────────────────────────────────────
export function visibleText(html) {
  return html
    .replace(/<!-- partial:header -->[\s\S]*?<!-- \/partial:header -->/g, ' ')
    .replace(/<!-- partial:footer -->[\s\S]*?<!-- \/partial:footer -->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/i, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z]+;|&#\d+;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
export const uniqueText = (html) => [...html.matchAll(/<!-- uniek -->([\s\S]*?)<!-- \/uniek -->/g)].map((m) => visibleText(`<body>${m[1]}</body>`)).join(' ');

export function trigrams(text) {
  const w = words(text.toLowerCase().replace(/[^a-z0-9à-ÿ\s]/g, ' '));
  const set = new Set();
  for (let i = 0; i + 2 < w.length; i++) set.add(w.slice(i, i + 3).join(' '));
  return set;
}
export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0; for (const t of a) if (b.has(t)) n++;
  return n / (a.size + b.size - n);
}

/** URL (zonder domein) → bestand in de repo, of null als het niet bestaat. */
export function resolveUrl(url) {
  const u = url.split('#')[0].split('?')[0];
  if (u === '' || u === '/') return 'index.html';
  const clean = u.replace(/^\//, '').replace(/\/$/, '');
  for (const cand of [clean, `${clean}.html`, `${clean}/index.html`]) {
    if (cand && exists(cand) && fs.statSync(path.join(ROOT, cand)).isFile()) return cand;
  }
  return null;
}

// ── Lokaal spoor (LOKAAL-PLAN.md) ───────────────────────────────────────────
// Stam Core als lokaal webbureau: pijlers (/website-laten-maken, /lokale-seo), /werkgebied en dienst × plaats.
// Een dienst met vereist_prijs blijft concept zolang die prijs niet in config.prijzen staat (tenzij publiceren_zonder_prijs).
export function loadLokaal() {
  const base = 'seo/lokaal';
  if (!exists(`${base}/diensten.json`)) return null;
  const d = readJson(`${base}/diensten.json`);
  const plaatsDir = path.join(SEO, 'lokaal', 'plaatsen');
  const plaatsen = (fs.existsSync(plaatsDir) ? fs.readdirSync(plaatsDir) : [])
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => ({ ...readJson(`${base}/plaatsen/${f}`), _file: `${base}/plaatsen/${f}` }));
  const page = (slug) => ({ slug, url: `/${slug}`, file: `${slug}.html`, canonical: `${SITE}/${slug}` });
  for (const x of d.diensten) {
    if (x.pijler) { x.pijlerUrl = `/${x.key}`; x.pijlerTitel = x.naam; }
    x.prijsOk = !x.vereist_prijs || config.prijzen[x.vereist_prijs] != null || !!x.publiceren_zonder_prijs;
  }
  const pijlers = d.diensten.filter((x) => x.pijler).map((x) => {
    const { data, body } = parseFrontmatter(read(`${base}/pijlers/${x.key}.md`));
    return { ...data, body, dienst: x, ...page(x.key) };
  });
  const paginas = [];
  for (const p of plaatsen) for (const x of d.diensten) {
    const pd = p.diensten?.[x.key];
    if (!pd) continue;
    const live = pd.status === 'live' && x.prijsOk;
    paginas.push({ ...page(`${x.key}-${p.slug}`), plaats: p, dienst: x, d: pd, status: live ? 'live' : 'concept', geblokkeerd: pd.status === 'live' && !x.prijsOk });
  }
  return { ...d, plaatsen, pijlers, paginas, werkgebied: page('werkgebied') };
}
