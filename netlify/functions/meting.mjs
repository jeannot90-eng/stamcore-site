// Ontvangt tellingen van capture.js (bezoek, klik op bellen/mailen/WhatsApp, verstuurde aanvraag).
// Slaat geen IP-adres, cookie of bezoekerscode op; zie netlify/lib/meting-store.mjs.
import { maakTelling, bewaar } from '../lib/meting-store.mjs';

const leeg = (status) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

export default async (req, context) => {
  if (req.method !== 'POST') return leeg(405);
  const herkomst = req.headers.get('origin');
  if (herkomst !== new URL(req.url).origin) return leeg(403);
  let telling = null;
  try {
    const tekst = await req.text();
    if (tekst.length <= 1000) telling = maakTelling(JSON.parse(tekst), req.headers.get('user-agent') || '');
  } catch { /* ongeldige melding: niet tellen */ }
  if (!telling) return leeg(204);
  try {
    await bewaar(telling, { productie: context?.deploy?.context === 'production' });
  } catch (e) {
    console.warn('[meting] opslaan mislukt:', e.message);
  }
  return leeg(204);
};

export const config = {
  path: '/api/meting',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
