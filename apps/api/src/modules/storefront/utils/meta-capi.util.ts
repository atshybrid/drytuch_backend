import { createHash } from 'crypto';

export function metaHashSha256(value: string): string {
  return createHash('sha256').update(value.trim()).digest('hex');
}

export function metaNormalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Meta CAPI: digits only, with country code (91 for 10-digit Indian mobiles). */
export function metaNormalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

export function metaPurchaseEventId(orderId: string): string {
  return `purchase_${orderId}`;
}
