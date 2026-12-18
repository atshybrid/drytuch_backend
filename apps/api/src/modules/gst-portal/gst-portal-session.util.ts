import type { Prisma } from '@gumasta/database';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

export type GstPortalPending = {
  username: string;
  appKeyB64: string;
  txn: string;
  requestedAt: string;
  mock?: boolean;
};

export type GstPortalSession = {
  username: string;
  gstin?: string;
  authTokenEnc: string;
  sekEnc: string;
  appKeyB64: string;
  expiresAt: string;
  connectedAt: string;
  mock?: boolean;
};

export type GstPortalStore = {
  pending?: GstPortalPending | null;
  session?: GstPortalSession | null;
};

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

export function readGstPortalStore(financeConfig: unknown): GstPortalStore {
  const root = financeConfig && typeof financeConfig === 'object'
    ? (financeConfig as Record<string, unknown>)
    : {};
  const raw = root.gstPortal;
  if (!raw || typeof raw !== 'object') return {};
  const o = raw as Record<string, unknown>;
  return {
    pending: (o.pending as GstPortalPending | null | undefined) ?? undefined,
    session: (o.session as GstPortalSession | null | undefined) ?? undefined,
  };
}

export function mergeGstPortalStore(
  financeConfig: unknown,
  patch: Partial<GstPortalStore>,
): Prisma.InputJsonValue {
  const root = financeConfig && typeof financeConfig === 'object'
    ? { ...(financeConfig as Record<string, unknown>) }
    : {};
  const current = readGstPortalStore(financeConfig);
  root.gstPortal = { ...current, ...patch };
  return root as Prisma.InputJsonValue;
}

export function sealSessionSecrets(
  session: Omit<GstPortalSession, 'authTokenEnc' | 'sekEnc'> & {
    authToken: string;
    sek: string;
  },
  secret: string,
): GstPortalSession {
  return {
    username: session.username,
    gstin: session.gstin,
    appKeyB64: session.appKeyB64,
    expiresAt: session.expiresAt,
    connectedAt: session.connectedAt,
    mock: session.mock,
    authTokenEnc: encryptField(session.authToken, secret),
    sekEnc: encryptField(session.sek, secret),
  };
}

export function openSessionSecrets(
  session: GstPortalSession,
  secret: string,
): { authToken: string; sek: string } {
  return {
    authToken: decryptField(session.authTokenEnc, secret),
    sek: decryptField(session.sekEnc, secret),
  };
}

export function isSessionActive(session: GstPortalSession | null | undefined): boolean {
  if (!session?.expiresAt) return false;
  return new Date(session.expiresAt).getTime() > Date.now();
}
