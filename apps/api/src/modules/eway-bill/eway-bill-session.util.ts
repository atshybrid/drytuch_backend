import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import type { EwayBillSession } from './eway-bill-config.util';

function sessionSecret(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}

function encryptField(value: string, secret: string): string {
  const iv = randomBytes(12);
  const key = sessionSecret(secret);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

function decryptField(payload: string, secret: string): string {
  const buf = Buffer.from(payload, 'base64');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const key = sessionSecret(secret);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function sealEwayAuthToken(
  session: Omit<EwayBillSession, 'authTokenEnc'> & { authToken: string },
  secret: string,
): EwayBillSession {
  return {
    gstin: session.gstin,
    username: session.username,
    expiresAt: session.expiresAt,
    connectedAt: session.connectedAt,
    mock: session.mock,
    authTokenEnc: encryptField(session.authToken, secret),
  };
}

export function openEwayAuthToken(session: EwayBillSession, secret: string): string {
  return decryptField(session.authTokenEnc, secret);
}
