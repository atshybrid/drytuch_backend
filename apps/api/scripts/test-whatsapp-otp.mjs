/**
 * Send a test OTP WhatsApp message to a mobile number.
 * Usage: node apps/api/scripts/test-whatsapp-otp.mjs 9502337775
 */
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  const root = resolve(__dirname, '../../../.env');
  if (!existsSync(root)) {
    console.error('Missing .env at', root);
    process.exit(1);
  }
  for (const raw of readFileSync(root, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function normalizeWa(mobile) {
  const d = String(mobile).replace(/\D/g, '');
  if (d.length === 10) return `91${d}`;
  if (d.length === 12 && d.startsWith('91')) return d;
  return d;
}

loadEnv();

const toMobile = process.argv[2] || '9502337775';
const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || 'v22.0';
const templateName =
  process.env.WHATSAPP_OTP_TEMPLATE_NAME?.trim() ||
  process.env.WHATSAPP_TEMPLATE_NAME?.trim() ||
  'kaburlu_app_otp';
const templateLang = process.env.WHATSAPP_OTP_TEMPLATE_LANG?.trim() || 'en_US';
const ttlMinutes = process.env.WHATSAPP_OTP_TTL_MINUTES?.trim();
const ttlText = process.env.WHATSAPP_OTP_TTL_TEXT?.trim() || (ttlMinutes ? `${ttlMinutes} minutes` : '10 minutes');
const supportMobile = (process.env.WHATSAPP_SUPPORT_MOBILE?.trim() || '9392010248').replace(/\D/g, '').slice(-10);
const otp = String(Math.floor(1000 + Math.random() * 9000));
const to = normalizeWa(toMobile);

if (!token || !phoneId) {
  console.error('WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID required in .env');
  process.exit(1);
}

const url = `https://graph.facebook.com/${apiVersion}/${phoneId}/messages`;
const payload = {
  messaging_product: 'whatsapp',
  recipient_type: 'individual',
  to,
  type: 'template',
  template: {
    name: templateName,
    language: { code: templateLang },
    components: [
      {
        type: 'body',
        parameters: [
          { type: 'text', text: otp },
          { type: 'text', text: 'login test' },
          { type: 'text', text: ttlText },
          { type: 'text', text: supportMobile },
        ],
      },
      {
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [{ type: 'text', text: otp }],
      },
    ],
  },
};

console.log(`Sending OTP ${otp} via template "${templateName}" to ${to}…`);

const res = await fetch(url, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(payload),
});

const body = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error('FAILED', res.status, JSON.stringify(body, null, 2));
  process.exit(1);
}

console.log('SUCCESS');
console.log('messageId:', body.messages?.[0]?.id ?? '(none)');
console.log('otp (dev):', otp);
