#!/usr/bin/env node
/* ===========================================================================
   Overlapmeting (npm run seo:overlap). Laat de build falen als een plaatspagina te veel op een andere pagina lijkt.

   Maat: welk deel van de reeksen van 6 opeenvolgende woorden op de pagina staat ook op een andere pagina?
   - alleen <main>: zonder header, footer en formulieren;
   - plaatsnaam gemaskeerd (de eigen plaats van elke pagina wordt "PLAATS"), zodat een sjabloon met een
     andere plaatsnaam gewoon meetelt als overlap;
   - elke plaatspagina tegen ALLE andere live pagina's van de site; het hoogste percentage telt.
   Grens: config.overlap.max (0.25).
   Gebruik: node seo/scripts/overlap.mjs [--kort] [--paar /url-a /url-b]  (--paar toont de gedeelde reeksen)
=========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, config, read, exists, loadNiches, loadCities, cityInfo, loadLokaal } from './lib.mjs';

const N = 6;
export const MAX = config.overlap?.max ?? 0.25;

const ENT = { '&nbsp;': ' ', '&amp;': '&', '&euro;': '€', '&rsquo;': "'", '&#39;': "'" };
/** Tekst van de hoofdcontent: <main> (of body) zonder header, footer, nav en formulieren. */
export function hoofdtekst(html) {
  let h = html.replace(/<!-- partial:(header|footer|scripts) -->[\s\S]*?<!-- \/partial:\1 -->/g, ' ');
  const main = h.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  h = main ? main[1] : (h.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [, h])[1];
  return h
    .replace(/<(script|style|form|header|footer|nav|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, (e) => ENT[e] ?? ' ').replace(/\s+/g, ' ').trim();
}
const woorden = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').match(/[a-z0-9€]+/g) || [];
const maskeer = (t, namen) => namen.reduce((s, n) => s.replace(new RegExp(`(?<![\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'giu'), ' plaatsnaam '), t);
export function reeksen(tekst, namen = []) {
  const w = woorden(maskeer(tekst, namen));
  const s = new Set();
  for (let i = 0; i + N <= w.length; i++) s.add(w.slice(i, i + N).join(' '));
  return s;
}
export const aandeel = (a, b) => { let n = 0; for (const r of a) if (b.has(r)) n++; return a.size ? n / a.size : 0; };

/** Alle live pagina's; plaatspagina's hebben een groep en worden getoetst, de rest is alleen vergelijkingsmateriaal. */
export function verzamel() {
  const plaats = new Map();
  const niches = loadNiches();
  for (const c of loadCities().filter((x) => x.status === 'live')) plaats.set(cityInfo(c, niches[c.niche]).file, { groep: `website-${c.niche}`, namen: [c.stad, c.stad.replace(/^'s-/, 's-')] });
  const L = loadLokaal();
  if (L) for (const p of L.paginas.filter((x) => x.status === 'live')) plaats.set(p.file, { groep: p.dienst.key, namen: [p.plaats.plaats] });
  const files = [...fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')),
    ...(exists('kennis') ? fs.readdirSync(path.join(ROOT, 'kennis')).filter((f) => f.endsWith('.html')).map((f) => `kennis/${f}`) : [])];
  return files.map((file) => {
    const p = plaats.get(file);
    const tekst = hoofdtekst(read(file));
    return { file, url: `/${file.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '')}`, groep: p?.groep || null, set: reeksen(tekst, p?.namen || []) };
  });
}
export function meet(paginas = verzamel()) {
  return paginas.filter((p) => p.groep).map((p) => {
    const rij = paginas.filter((q) => q !== p).map((q) => ({ url: q.url, groep: q.groep, pct: aandeel(p.set, q.set) })).sort((a, b) => b.pct - a.pct);
    const elders = new Set(paginas.filter((q) => q !== p).flatMap((q) => [...q.set]));
    return { url: p.url, groep: p.groep, n: p.set.size, hoogste: rij[0], binnen: rij.filter((r) => r.groep === p.groep), rij, elders: aandeel(p.set, elders) };
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const paginas = verzamel();
  const i = process.argv.indexOf('--paar');
  if (i > 0) {
    const [a, b] = [process.argv[i + 1], process.argv[i + 2]].map((u) => paginas.find((p) => p.url === u));
    const w = [...a.set].filter((r) => b.set.has(r));
    console.log(`${a.url} → ${b.url}: ${(aandeel(a.set, b.set) * 100).toFixed(1)}%\n${w.join('\n')}`);
    process.exit(0);
  }
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  const res = meet(paginas);
  const kort = process.argv.includes('--kort'); // in de build: alleen het hoogste percentage per groep, plus alles boven de grens
  let fout = 0;
  for (const groep of [...new Set(res.map((r) => r.groep))]) {
    const g = res.filter((r) => r.groep === groep);
    console.log(`\n${groep} (${g.length} pagina's)`);
    for (const r of g.sort((a, b) => b.hoogste.pct - a.hoogste.pct)) {
      const te = r.hoogste.pct > MAX; if (te) fout++;
      if (kort && !te && r !== g[0]) continue;
      console.log(`  ${te ? '✗' : '✓'} ${r.url.padEnd(44)} hoogste ${pct(r.hoogste.pct).padStart(6)} (${r.hoogste.url}) · binnen de groep ${pct(r.binnen.at(-1)?.pct || 0)}–${pct(r.binnen[0]?.pct || 0)} · ergens op de site ${pct(r.elders)}`);
    }
  }
  console.log(`\nGrens ${pct(MAX)} per paar: ${fout ? `${fout} pagina('s) erboven` : 'alles eronder'}.`);
  process.exit(fout ? 1 : 0);
}
