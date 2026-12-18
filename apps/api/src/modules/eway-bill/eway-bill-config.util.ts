import type { Prisma } from '@gumasta/database';

export type EwayBillTenantConfig = {
  enabled: boolean;
  sandbox: boolean;
  email?: string | null;
  username?: string | null;
  password?: string | null;
};

export type EwayBillSession = {
  gstin: string;
  username: string;
  authTokenEnc: string;
  expiresAt: string;
  connectedAt: string;
  mock?: boolean;
};

export type EwayBillStore = {
  config?: EwayBillTenantConfig;
  session?: EwayBillSession | null;
};

const DEFAULT_CONFIG: EwayBillTenantConfig = {
  enabled: false,
  sandbox: true,
};

export function readEwayBillStore(financeConfig: unknown): EwayBillStore {
  const root = financeConfig && typeof financeConfig === 'object'
    ? (financeConfig as Record<string, unknown>)
    : {};
  const raw = root.ewayBill;
  if (!raw || typeof raw !== 'object') return {};
  const o = raw as Record<string, unknown>;
  const cfg = o.config;
  return {
    config: cfg && typeof cfg === 'object' ? parseEwayBillConfig(cfg) : undefined,
    session: (o.session as EwayBillSession | null | undefined) ?? undefined,
  };
}

export function parseEwayBillConfig(raw: unknown): EwayBillTenantConfig {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: o.enabled === true,
    sandbox: o.sandbox !== false,
    email: typeof o.email === 'string' ? o.email.trim() || null : null,
    username: typeof o.username === 'string' ? o.username.trim() || null : null,
    password: typeof o.password === 'string' ? o.password || null : null,
  };
}

export function mergeEwayBillStore(
  financeConfig: unknown,
  patch: Partial<EwayBillStore>,
): Prisma.InputJsonValue {
  const root = financeConfig && typeof financeConfig === 'object'
    ? { ...(financeConfig as Record<string, unknown>) }
    : {};
  const current = readEwayBillStore(financeConfig);
  root.ewayBill = { ...current, ...patch };
  return root as Prisma.InputJsonValue;
}

export function mergeEwayBillConfig(
  financeConfig: unknown,
  patch: Partial<EwayBillTenantConfig>,
): Prisma.InputJsonValue {
  const current = readEwayBillStore(financeConfig);
  const config = parseEwayBillConfig({ ...DEFAULT_CONFIG, ...current.config, ...patch });
  return mergeEwayBillStore(financeConfig, { config });
}

export function isEwayBillSessionActive(session: EwayBillSession | null | undefined): boolean {
  if (!session?.expiresAt) return false;
  return new Date(session.expiresAt).getTime() > Date.now();
}
