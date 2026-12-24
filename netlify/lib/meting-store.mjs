/* ===========================================================================
   Eigen bezoekmeting in Netlify Blobs, zonder cookies en zonder persoonsgegevens.
   Elke telling is een lege blob; alles staat in de sleutel:
     dag/soort~pagina~binnenkomstpagina~bron~willekeurige code
   Geen %-codering in sleutels: Netlify zet die zelf terug. Een % in een adres wordt daarom een !.
   Zo kunnen tellingen elkaar niet overschrijven. Geen IP-adres, geen tijdstip, geen bezoekerscode.
   Bekijken: npm run meting. Bewaartermijn: 12 maanden (wordt af en toe vanzelf opgeruimd).
=========================================================================== */
import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';

export const SOORTEN = ['bezoek', 'foutpagina', 'bellen', 'mailen', 'whatsapp', 'aanvraag', 'scan-aanvraag'];
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|curl|python|node-fetch/i;

const dagNL = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(d);
const pad = (v) => (typeof v === 'string' && v.length <= 120 && /^\/[A-Za-z0-9/_.%-]*$/.test(v) ? v : null);
const bronNaam = (v) => (typeof v === 'string' && /^[a-z0-9 ._-]{1,60}$/.test(v) ? v : 'onbekend');

/** Zet een ruwe melding om in een nette telling, of null als hij niet klopt. */
export function maakTelling(input, userAgent = '') {
  if (!userAgent || BOT.test(userAgent)) return null;
  const { soort, pagina, binnenkomst, bron } = input || {};
  if (!SOORTEN.includes(soort) || !pad(pagina)) return null;
  return { soort, pagina, binnenkomst: pad(binnenkomst) || pagina, bron: bronNaam(bron) };
}

export function sleutel(t, nu = new Date()) {
  const delen = [t.soort, t.pagina, t.binnenkomst, t.bron, crypto.randomBytes(5).toString('hex')];
  return `${dagNL(nu)}/${delen.join('~').replaceAll('%', '!')}`;
}

export async function bewaar(t, { productie }) {
  // Voorbeeldversies tellen in een aparte bak, zodat testen de echte cijfers niet vervuilt.
  const s = getStore(productie ? 'meting' : 'meting-test');
  await s.set(sleutel(t), '1');
  if (Math.random() < 0.005) await ruimOp(s).catch((e) => console.warn('[meting] opruimen mislukt:', e.message));
}

async function ruimOp(s, nu = new Date()) {
  const grens = dagNL(new Date(Date.UTC(nu.getUTCFullYear(), nu.getUTCMonth() - 12, nu.getUTCDate(), 12)));
  const { directories } = await s.list({ directories: true });
  for (const dag of directories.filter((d) => d < grens).slice(0, 5)) {
    const { blobs } = await s.list({ prefix: `${dag}/` });
    await Promise.all(blobs.map((b) => s.delete(b.key)));
  }
}
