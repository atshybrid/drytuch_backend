import { randomBytes } from 'crypto';

/** Letters/digits without ambiguous O/0/I/1 for readable codes. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function slugCodeToken(value: string, max = 8): string {
  const token = value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '');
  return (token || 'X').slice(0, max);
}

export function randomCodeSuffix(length = 4): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return out;
}

/** e.g. B2C-RAMESH-K7M2 — not zero-padded 0001 sequences. */
export function buildReadableEntityCode(prefix: string, nameToken: string, suffix?: string): string {
  const tag = slugCodeToken(nameToken, 10);
  const rand = suffix ?? randomCodeSuffix(4);
  return `${prefix}-${tag}-${rand}`.replace(/[^A-Z0-9-]/g, '').slice(0, 40);
}

export async function allocateUniqueEntityCode(
  exists: (code: string) => Promise<boolean>,
  prefix: string,
  nameToken: string,
): Promise<string> {
  for (let attempt = 0; attempt < 24; attempt++) {
    const code = buildReadableEntityCode(
      prefix,
      nameToken,
      attempt > 12 ? randomCodeSuffix(6) : undefined,
    );
    if (!(await exists(code))) return code;
  }
  return buildReadableEntityCode(prefix, nameToken, randomCodeSuffix(8));
}
