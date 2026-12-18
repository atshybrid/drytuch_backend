#!/usr/bin/env node
/**
 * Quick PeriOne / MasterGST e-way bill sandbox auth test.
 *
 * Usage:
 *   EWAYBILL_MOCK=true node apps/api/scripts/test-eway-bill.mjs
 *   EWAYBILL_CLIENT_ID=... EWAYBILL_CLIENT_SECRET=... node apps/api/scripts/test-eway-bill.mjs --gstin 29AARFB4347G000
 */
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../../..');

function loadEnv() {
  try {
    const text = readFileSync(resolve(root, '.env'), 'utf8');
    for (const line of text.split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!m) continue;
      const val = m[2].replace(/^["']|["']$/g, '').trim();
      if (val === '' || val.startsWith('#')) continue;
      if (process.env[m[1]] === undefined || process.env[m[1]] === '') {
        process.env[m[1]] = val;
      }
    }
  } catch {
    // optional
  }
}

loadEnv();

const args = process.argv.slice(2);
const gstinArg = args.find((a) => a.startsWith('--gstin='))?.split('=')[1]
  ?? (args.includes('--gstin') ? args[args.indexOf('--gstin') + 1] : null);

const gstin = gstinArg ?? '29AARFB4347G000';
const username = process.env.EWAYBILL_USERNAME ?? 'Bluefox';
const password = process.env.EWAYBILL_PASSWORD ?? 'Bluefox@123';
const email = process.env.EWAYBILL_EMAIL ?? '';
const baseUrl = (process.env.EWAYBILL_BASE_URL ?? 'https://api.perione.in').replace(/\/$/, '');
const mock = process.env.EWAYBILL_MOCK === 'true' || !process.env.EWAYBILL_CLIENT_ID;

if (!mock && !email) {
  console.error(JSON.stringify({
    ok: false,
    error: 'EWAYBILL_EMAIL required — use your MasterGST / PeriOne signup email',
  }, null, 2));
  process.exit(1);
}

if (mock) {
  console.log(JSON.stringify({ ok: true, mock: true, gstin, message: 'EWAYBILL_MOCK=true — skipping live API' }, null, 2));
  process.exit(0);
}

const params = new URLSearchParams({ email, username, password });
const url = `${baseUrl}/ewaybillapi/v1.03/authenticate?${params}`;

const res = await fetch(url, {
  method: 'GET',
  headers: {
    Accept: 'application/json',
    ip_address: process.env.EWAYBILL_IP_ADDRESS ?? '127.0.0.1',
    client_id: process.env.EWAYBILL_CLIENT_ID ?? '',
    client_secret: process.env.EWAYBILL_CLIENT_SECRET ?? '',
    gstin,
  },
});

const text = await res.text();
let json = {};
try {
  json = text ? JSON.parse(text) : {};
} catch {
  console.error('Invalid JSON:', text.slice(0, 300));
  process.exit(1);
}

const statusCd = String(json.status_cd ?? json.status ?? '');
const ok = res.ok && (statusCd === '1' || statusCd === 'Success');
console.log(JSON.stringify({
  ok,
  httpStatus: res.status,
  gstin,
  username,
  email,
  response: json,
}, null, 2));
process.exit(ok ? 0 : 1);
