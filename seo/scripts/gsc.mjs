// Gedeelde Search Console-toegang voor de seo-scripts.
// De sleutel van het serviceaccount staat buiten de repo (%USERPROFILE%\.stamcore\gsc-key.json,
// of het pad in GSC_KEY) en wordt nooit gecommit.
import { readFileSync, existsSync } from 'node:fs';
import { createSign } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const KEY_PAD = process.env.GSC_KEY || join(homedir(), '.stamcore', 'gsc-key.json');
export const SITES = process.env.GSC_SITE ? [process.env.GSC_SITE] : ['sc-domain:stam-core.nl', 'https://stam-core.nl/'];
export const LEZEN = 'https://www.googleapis.com/auth/webmasters.readonly';
export const SCHRIJVEN = 'https://www.googleapis.com/auth/webmasters';
export const API = 'https://searchconsole.googleapis.com/webmasters/v3';

export function sleutel() {
  if (!existsSync(KEY_PAD)) {
    console.error(`Geen sleutel gevonden op ${KEY_PAD}. Zet GSC_KEY of plaats het JSON-bestand daar.`);
    process.exit(1);
  }
  return JSON.parse(readFileSync(KEY_PAD, 'utf8'));
}

export async function token(key, scope = LEZEN) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: key.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const jwt = `${body}.${createSign('RSA-SHA256').update(body).sign(key.private_key, 'base64url')}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error(`Token mislukt: ${JSON.stringify(j)}`);
  return j.access_token;
}

// Overzicht van de property in Search Console. Een directe link naar URL-inspectie per URL bestaat niet
// (Search Console gebruikt een interne id); plak de URL in de zoekbalk bovenin. "Indexering aanvragen" heeft
// geen API (de Indexing API van Google is alleen voor vacatures en livestreams).
export const consoleLink = (site) => `https://search.google.com/search-console?resource_id=${encodeURIComponent(site)}`;
