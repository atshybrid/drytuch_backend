#!/usr/bin/env npx ts-node
/**
 * Local Cashfree webhook signature smoke test.
 *
 * Usage:
 *   CF_CLIENT_SECRET=your_secret API=http://localhost:3000 npx ts-node scripts/test-cashfree-webhook.ts
 *   CF_CLIENT_SECRET=your_secret API=http://localhost:3000 npx ts-node scripts/test-cashfree-webhook.ts --bad-sig
 */
import { createHmac } from 'crypto';

const secret = process.env.CF_CLIENT_SECRET?.trim();
const apiBase = (process.env.API ?? 'http://localhost:3000').replace(/\/$/, '');
const badSig = process.argv.includes('--bad-sig');

if (!secret) {
  console.error('Set CF_CLIENT_SECRET');
  process.exit(1);
}

const payload = {
  type: 'PAYMENT_LINK_EVENT',
  data: {
    link_id: 'POS_00000000-0000-4000-8000-000000000001_1730000000000',
    link_status: 'PAID',
    link_amount_paid: 100,
  },
};

const rawBody = JSON.stringify(payload);
const timestamp = String(Math.floor(Date.now() / 1000));
const signature = createHmac('sha256', secret).update(`${timestamp}${rawBody}`).digest('base64');

async function post(sig: string) {
  const res = await fetch(`${apiBase}/webhooks/cashfree`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-timestamp': timestamp,
      'x-webhook-signature': sig,
    },
    body: rawBody,
  });
  const text = await res.text();
  console.log(`HTTP ${res.status}`, text);
  return res.status;
}

(async () => {
  console.log('→ Valid signature (expect 200)');
  await post(signature);
  if (badSig) {
    console.log('→ Invalid signature (expect 401)');
    await post('invalid-signature-base64==');
  }
})();
