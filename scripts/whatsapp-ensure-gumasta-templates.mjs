#!/usr/bin/env node
/**
 * Request missing Gumasta Meta templates on the global WABA (no API login).
 * Usage: node scripts/whatsapp-ensure-gumasta-templates.mjs [INDUSTRY|ALL]
 */
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  const root = resolve(__dirname, '../.env');
  if (!existsSync(root)) throw new Error('Missing .env');
  for (const raw of readFileSync(root, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    process.env[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
}

const TEMPLATES = [
  {
    key: 'mobile_otp',
    name: 'gumasta_app_otp',
    language: 'en_US',
    category: 'AUTHENTICATION',
    body: 'Your Gumasta verification code is {{1}}. Purpose: {{2}}. Valid for {{3}}. Support: {{4}}',
    example: ['4829', 'login', '10 minutes', '7013395028'],
  },
  { key: 'account_ready', name: 'hello_test', language: 'en', category: 'UTILITY', body: 'Hello {{1}}, your Gumasta account is ready.', example: ['nani'] },
  { key: 'order_confirm', name: 'gumasta_order_confirm', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, your order {{2}} at {{3}} is confirmed. Total: INR {{4}}. We will notify you when it ships.', example: ['Ravi', 'ORD-1', 'DryTuch', '899'] },
  { key: 'order_shipped', name: 'gumasta_order_shipped', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, your order {{2}} from {{3}} has shipped. Tracking: {{4}}.', example: ['Ravi', 'ORD-1', 'DryTuch', 'AWB1'] },
  { key: 'order_checkout_pending', name: 'gumasta_checkout_pending', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, your order {{2}} at {{3}} is awaiting payment. Items: {{4}}. Total: INR {{5}}. Complete payment: {{6}}. Reply HELP if you need assistance.', example: ['Ravi', 'NC-1', 'Nish', 'Bouquet x1', '999', 'https://nishcrafts.in/track'] },
  { key: 'order_delivered', name: 'gumasta_order_delivered', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, your order {{2}} from {{3}} was delivered. Thank you for shopping with us!', example: ['Ravi', 'NC-1', 'Nish'] },
  { key: 'order_cod_collected', name: 'gumasta_order_cod_collected', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, we received INR {{4}} for your COD order {{2}} at {{3}}. Your order is fully paid. Thank you!', example: ['Ravi', 'NC-1', 'Nish', '899'] },
  { key: 'order_refund', name: 'gumasta_order_refund', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, refund for order {{2}} at {{3}} is processed. Amount: INR {{4}}. It may take 5-7 business days to reflect.', example: ['Ravi', 'NC-1', 'Nish', '1499'] },
  { key: 'staff_new_order', name: 'gumasta_staff_new_order', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, new store order {{2}} at {{3}}. Customer {{4}}. Total INR {{5}}. Payment: {{6}}. Action: {{7}}. Reply DESK for your queue.', example: ['Ops', 'NC-1', 'Nish', 'Ravi', '1499', 'PENDING', 'Collect payment'] },
  { key: 'staff_pack_ready', name: 'gumasta_staff_pack_ready', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, order {{2}} at {{3}} is ready to pack. Items: {{4}}. Total INR {{5}}. Reply DESK for pack queue.', example: ['Raju', 'NC-1', 'Nish', 'Bouquet x1', '1499'] },
  { key: 'appointment_confirm', name: 'gumasta_appointment_confirm', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, your appointment at {{2}} is confirmed for {{3}} ({{4}}). Service: {{5}}. See you soon!', example: ['Priya', 'GlowSpa', '21 Jul', '11 AM', 'Haircut'] },
  { key: 'salon_invoice', name: 'gumasta_salon_invoice', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, thank you for visiting {{2}}. Invoice {{3}} dated {{4}}. Total: INR {{5}}. Payment: {{6}}.', example: ['Priya', 'GlowSpa', 'INV-1', '21 Jul', '1499', 'UPI'] },
  { key: 'rent_invoice', name: 'gumasta_rent_invoice', language: 'en', category: 'UTILITY', body: 'Hi {{1}}, rent invoice {{2}} from {{3}} for {{4}} is ready. Amount: INR {{5}}. Due: {{6}}. Unit: {{7}}.', example: ['TechNova', 'WR-1', 'Workspace', 'Aug', '45000', '05 Sep', 'A-101'] },
];

const BY_INDUSTRY = {
  ALL: TEMPLATES.map((t) => t.key),
  AUTH: ['mobile_otp', 'account_ready'],
  ECOMMERCE: [
    'mobile_otp',
    'account_ready',
    'order_confirm',
    'order_shipped',
    'order_checkout_pending',
    'order_delivered',
    'order_cod_collected',
    'order_refund',
    'staff_new_order',
    'staff_pack_ready',
  ],
  SPA_SALON: ['mobile_otp', 'account_ready', 'appointment_confirm', 'salon_invoice'],
  WORKSPACE_RENT: ['mobile_otp', 'account_ready', 'rent_invoice'],
  MANUFACTURING: ['mobile_otp', 'account_ready'],
  CAFE_OFFICE: ['mobile_otp', 'account_ready'],
};

loadEnv();

const industry = (process.argv[2] || 'ALL').toUpperCase();
const keys = BY_INDUSTRY[industry] || BY_INDUSTRY.ALL;
const defs = keys.map((k) => TEMPLATES.find((t) => t.key === k)).filter(Boolean);

const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
const ver = process.env.WHATSAPP_API_VERSION?.trim() || 'v22.0';
if (!token || !waba) {
  console.error('Need WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID in .env');
  process.exit(1);
}

const base = `https://graph.facebook.com/${ver}/${waba}`;
const listRes = await fetch(`${base}/message_templates?limit=100`, {
  headers: { Authorization: `Bearer ${token}` },
});
const list = (await listRes.json()).data ?? [];

for (const def of defs) {
  const exists = list.find(
    (t) => t.name === def.name && (t.language === def.language || t.language?.startsWith(def.language)),
  );
  const st = exists?.status?.toUpperCase() ?? 'MISSING';
  if (st === 'APPROVED' || st === 'PENDING' || st === 'IN_APPEAL') {
    console.log(`✓ ${def.name} (${def.language}) — ${st}`);
    continue;
  }
  const components =
    def.category === 'AUTHENTICATION'
      ? [
          { type: 'BODY', text: def.body, example: { body_text: [def.example] } },
          { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }] },
        ]
      : [{ type: 'BODY', text: def.body, example: { body_text: [def.example] } }];
  const res = await fetch(`${base}/message_templates`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: def.name,
      language: def.language,
      category: def.category,
      components,
    }),
  });
  const body = await res.json();
  if (!res.ok) {
    console.error(`✗ ${def.name}: ${body.error?.message ?? res.status}`);
  } else {
    console.log(`→ ${def.name} submitted — status ${body.status ?? 'PENDING'}`);
  }
}

console.log('\nRefresh Meta WhatsApp Manager → Message templates. APPROVED = live send OK.');
