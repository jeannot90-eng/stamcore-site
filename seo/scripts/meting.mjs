#!/usr/bin/env node
/* Overzicht van de eigen bezoekmeting (netlify/functions/meting.mjs).
   npm run meting                  laatste 30 dagen
   npm run meting -- --dagen 7     andere periode
   npm run meting -- --test        tellingen van voorbeeldversies
   Leest met de ingelogde Netlify CLI op deze pc; er staat geen sleutel in de repo. */
import { execSync } from 'node:child_process';
import { ROOT } from './lib.mjs';

const args = process.argv.slice(2);
const i = args.indexOf('--dagen');
const dagen = i >= 0 ? Number(args[i + 1]) : 30;
if (!Number.isInteger(dagen) || dagen < 1) { console.error('Geef bij --dagen een heel getal, bijvoorbeeld --dagen 7.'); process.exit(1); }
const bak = args.includes('--test') ? 'meting-test' : 'meting';
const vanaf = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date(Date.now() - (dagen - 1) * 864e5));

let blobs;
try {
  const uit = execSync(`netlify blobs:list ${bak} --json`, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256e6, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NETLIFY_SITE_ID: '5d6426d2-063a-40cf-b793-509010c7f61b' } });
  blobs = JSON.parse(uit.slice(uit.indexOf('{'))).blobs || [];
} catch (e) {
  console.error('Ophalen bij Netlify lukte niet:', String(e.stderr || e.message).trim().split('\n').pop());
  process.exit(1);
}
// Sleutel: dag/soort~pagina~binnenkomstpagina~bron~code (zie netlify/lib/meting-store.mjs)
const rijen = blobs.map((b) => [b.key.slice(0, 10), ...b.key.slice(11).split('~')])
  .filter((k) => k.length === 6 && k[0] >= vanaf)
  .map(([dag, soort, pagina, binnenkomst, bron]) => ({ dag, soort, pagina, binnenkomst, bron }));

const tel = (lijst, sleutel) => [...lijst.reduce((m, r) => m.set(r[sleutel], (m.get(r[sleutel]) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
const toon = (kop, lijst, max = 15) => {
  console.log(`\n${kop}`);
  if (!lijst.length) return console.log('  nog niets');
  for (const [naam, n] of lijst.slice(0, max)) console.log(`  ${String(n).padStart(5)}  ${naam}`);
  if (lijst.length > max) console.log(`         en nog ${lijst.length - max} andere`);
};
const CONTACT = { bellen: 'klik op bellen', mailen: 'klik op mailen', whatsapp: 'klik op WhatsApp', aanvraag: 'contactformulier verstuurd', 'scan-aanvraag': 'formulier na website-scan verstuurd' };
const bezoek = rijen.filter((r) => r.soort === 'bezoek');
const contact = rijen.filter((r) => CONTACT[r.soort]);

console.log(`Stam Core, ${vanaf} tot en met vandaag${bak === 'meting-test' ? ' (TEST)' : ''}`);
console.log(`${bezoek.length} paginaweergaven, ${contact.length} contactmomenten`);
toon('Meest bekeken pagina\'s', tel(bezoek, 'pagina'));
toon('Waar kwamen ze vandaan (per paginaweergave)', tel(bezoek, 'bron'));
toon('Contactmomenten', tel(contact.map((r) => ({ s: CONTACT[r.soort] })), 's'));
toon('Contactmomenten per binnenkomstpagina', tel(contact, 'binnenkomst'));
toon('Niet-bestaande adressen die zijn geopend', tel(rijen.filter((r) => r.soort === 'foutpagina').map((r) => ({ p: r.pagina.replaceAll('!', '%') })), 'p'));
