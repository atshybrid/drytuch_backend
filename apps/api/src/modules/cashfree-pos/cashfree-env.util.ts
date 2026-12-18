import type { CashfreePgCredentials } from '../manufacturing/manufacturing-payment-collect-config.util';

export type CashfreeEnvConfig = {
  clientId: string;
  clientSecret: string;
  sandbox: boolean;
  publicBaseUrl: string;
};

export function readCashfreeEnvFromProcess(): CashfreeEnvConfig | null {
  const clientId = process.env.CF_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.CF_CLIENT_SECRET?.trim() || '';
  if (!clientId || !clientSecret) return null;
  const env = (process.env.CF_ENV ?? 'production').toLowerCase();
  const sandbox = env === 'sandbox' || env === 'test';
  const publicBaseUrl = (
    process.env.PUBLIC_BASE_URL ??
    process.env.PUBLIC_API_URL ??
    'https://api.gumasta.amoghnya.in'
  ).replace(/\/$/, '');
  return { clientId, clientSecret, sandbox, publicBaseUrl };
}

export function credFromEnv(): CashfreePgCredentials | null {
  const cfg = readCashfreeEnvFromProcess();
  if (!cfg) return null;
  return {
    clientId: cfg.clientId,
    clientSecret: cfg.clientSecret,
    sandbox: cfg.sandbox,
  };
}

export function cashfreePgBaseUrl(sandbox: boolean) {
  return sandbox ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg';
}

export function parsePosLinkBillId(linkId: string): string | null {
  const m = /^POS_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_\d+$/i.exec(
    linkId.trim(),
  );
  return m?.[1] ?? null;
}
