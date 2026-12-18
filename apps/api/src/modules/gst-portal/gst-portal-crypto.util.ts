import { createCipheriv, createDecipheriv, createPublicKey, publicEncrypt, randomBytes } from 'crypto';

/** 32-byte AES app key for GSTN session (base64 for storage). */
export function generateAppKey(): Buffer {
  return randomBytes(32);
}

export function appKeyToBase64(key: Buffer): string {
  return key.toString('base64');
}

export function appKeyFromBase64(b64: string): Buffer {
  return Buffer.from(b64, 'base64');
}

/** RSA encrypt app_key with GSTN/GSP public certificate (PKCS#1 v1.5). */
export function encryptWithGstPublicKey(plain: Buffer, publicKeyPem: string): string {
  const key = createPublicKey(publicKeyPem);
  const encrypted = publicEncrypt(
    { key, padding: 1 /* RSA_PKCS1_PADDING */ },
    plain,
  );
  return encrypted.toString('base64');
}

/** AES-256-ECB encrypt (GSTN taxpayer API OTP encryption). */
export function aes256EcbEncrypt(plain: string, key: Buffer): string {
  const cipher = createCipheriv('aes-256-ecb', key, null);
  cipher.setAutoPadding(true);
  return Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]).toString('base64');
}

export function aes256EcbDecrypt(cipherB64: string, key: Buffer): string {
  const decipher = createDecipheriv('aes-256-ecb', key, null);
  decipher.setAutoPadding(true);
  const buf = Buffer.from(cipherB64, 'base64');
  return Buffer.concat([decipher.update(buf), decipher.final()]).toString('utf8');
}

export function generateTxnId(): string {
  return `GUM${Date.now()}${randomBytes(4).toString('hex').slice(0, 8)}`.slice(0, 32);
}
