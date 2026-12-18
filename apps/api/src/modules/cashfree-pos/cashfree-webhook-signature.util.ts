import { createHmac, timingSafeEqual } from 'crypto';

const MAX_SKEW_MS = 5 * 60 * 1000;

export function verifyCashfreeWebhookSignature(
  rawBody: string,
  timestampHeader: string | undefined,
  signatureHeader: string | undefined,
  secret: string,
): { ok: true } | { ok: false; reason: string } {
  if (!signatureHeader?.trim()) {
    return { ok: false, reason: 'missing x-webhook-signature' };
  }
  if (!timestampHeader?.trim()) {
    return { ok: false, reason: 'missing x-webhook-timestamp' };
  }
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts)) {
    return { ok: false, reason: 'invalid x-webhook-timestamp' };
  }
  const ageMs = Math.abs(Date.now() - ts * 1000);
  if (ageMs > MAX_SKEW_MS) {
    return { ok: false, reason: 'webhook timestamp outside 5 minute window' };
  }
  const expected = createHmac('sha256', secret)
    .update(`${timestampHeader}${rawBody}`)
    .digest('base64');
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader.trim());
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: 'signature mismatch' };
  }
  return { ok: true };
}
