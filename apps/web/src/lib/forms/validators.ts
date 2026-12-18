import type { FieldErrors } from './form-types';

const PHONE_RE = /^[6-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export function required(value: unknown, message = 'This field is required') {
  if (value == null) return message;
  if (typeof value === 'string' && !value.trim()) return message;
  return undefined;
}

export function optionalPhone(value: unknown) {
  if (!value || (typeof value === 'string' && !value.trim())) return undefined;
  const digits = String(value).replace(/\D/g, '');
  if (!PHONE_RE.test(digits)) return 'Enter a valid 10-digit mobile number';
  return undefined;
}

export function requiredPhone(value: unknown) {
  const req = required(value, 'Phone number is required');
  if (req) return req;
  return optionalPhone(value);
}

export function optionalEmail(value: unknown) {
  if (!value || (typeof value === 'string' && !value.trim())) return undefined;
  if (!EMAIL_RE.test(String(value).trim())) return 'Enter a valid email address';
  return undefined;
}

export function optionalPan(value: unknown) {
  if (!value || (typeof value === 'string' && !value.trim())) return undefined;
  if (!PAN_RE.test(String(value).trim().toUpperCase())) return 'Enter a valid PAN (e.g. ABCDE1234F)';
  return undefined;
}

export function optionalGstin(value: unknown) {
  if (!value || (typeof value === 'string' && !value.trim())) return undefined;
  if (!GSTIN_RE.test(String(value).trim().toUpperCase())) return 'Enter a valid 15-character GSTIN';
  return undefined;
}

export function positiveNumber(value: unknown, message = 'Enter a valid amount') {
  if (value == null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return message;
  return undefined;
}

export function requiredPositiveNumber(value: unknown, message = 'Enter a valid amount') {
  if (value == null || value === '') return 'This field is required';
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return message;
  return undefined;
}

export function mergeErrors<T extends Record<string, unknown>>(
  ...maps: Array<FieldErrors<T> | undefined>
): FieldErrors<T> {
  return maps.reduce<FieldErrors<T>>((acc, map) => ({ ...acc, ...(map ?? {}) }), {});
}
