/** EAN-13 check digit for the first 12 digits. */
export function ean13CheckDigit(base12: string): number {
  if (!/^\d{12}$/.test(base12)) {
    throw new Error('EAN-13 base must be exactly 12 digits');
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const n = Number(base12[i]);
    sum += i % 2 === 0 ? n : n * 3;
  }
  return (10 - (sum % 10)) % 10;
}

/** Build a valid 13-digit EAN from a fixed prefix + sequence number. */
export function buildEan13(prefix: string, sequence: number): string {
  const cleanPrefix = prefix.replace(/\D/g, '');
  if (cleanPrefix.length < 3 || cleanPrefix.length > 11) {
    throw new Error('EAN-13 prefix must be 3–11 digits');
  }
  const seqWidth = 12 - cleanPrefix.length;
  const seq = String(sequence).padStart(seqWidth, '0');
  if (seq.length > seqWidth) {
    throw new Error('EAN-13 sequence overflow for prefix');
  }
  const base12 = `${cleanPrefix}${seq}`;
  return `${base12}${ean13CheckDigit(base12)}`;
}

/** Default India-style internal prefix for Vedic Hivery raw honey cans. */
export const DEFAULT_HONEY_CAN_EAN_PREFIX = '8906201';
