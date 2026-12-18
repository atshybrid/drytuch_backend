import { passDaysBetween } from './pass-card-format';

export type PassUiStatus = 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'UPCOMING' | 'INACTIVE';

export type CafePassRow = {
  id: string;
  customerName: string;
  mobile: string;
  planName: string;
  validFrom: string;
  validTo: string;
  status: PassUiStatus;
  daysLeft: number;
  totalDays: number;
  daysUsed: number;
  priceMonthly: number | null;
  rulesSummary: string[];
  isActive: boolean;
};

const EXPIRING_DAYS = 3;

export function derivePassUiStatus(
  apiStatus: string,
  daysLeft: number,
  isActive: boolean,
): PassUiStatus {
  if (!isActive || apiStatus === 'INACTIVE') return 'INACTIVE';
  if (apiStatus === 'EXPIRED') return 'EXPIRED';
  if (apiStatus === 'UPCOMING') return 'UPCOMING';
  if (apiStatus === 'ACTIVE' && daysLeft >= 0 && daysLeft <= EXPIRING_DAYS) return 'EXPIRING';
  return 'ACTIVE';
}

export function formatPassDisplayId(passId: string): string {
  const compact = passId.replace(/-/g, '').toUpperCase();
  if (compact.length <= 12) return compact;
  return `${compact.slice(0, 4)}-${compact.slice(4, 8)}-${compact.slice(8, 12)}`;
}

export function customerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function parsePassRow(raw: Record<string, unknown>): CafePassRow {
  const id = String(raw.id ?? '');
  const customer = raw.customer as { name?: string; mobile?: string } | undefined;
  const plan = raw.plan as { name?: string } | undefined;
  const validFrom = String(raw.validFrom ?? '').slice(0, 10);
  const validTo = String(raw.validTo ?? '').slice(0, 10);
  const daysLeft = Number(raw.daysLeft ?? 0);
  const totalDays = passDaysBetween(validFrom, validTo);
  const daysUsed = Math.max(0, Math.min(totalDays, totalDays - Math.max(0, daysLeft)));
  const isActive = Boolean(raw.isActive ?? true);
  const apiStatus = String(raw.status ?? 'ACTIVE');
  const rulesSummary = Array.isArray(raw.rulesSummary)
    ? (raw.rulesSummary as string[])
    : [];

  return {
    id,
    customerName: String(customer?.name ?? '—'),
    mobile: String(customer?.mobile ?? ''),
    planName: String(plan?.name ?? 'Pass'),
    validFrom,
    validTo,
    status: derivePassUiStatus(apiStatus, daysLeft, isActive),
    daysLeft,
    totalDays,
    daysUsed,
    priceMonthly:
      raw.priceMonthly != null && raw.priceMonthly !== ''
        ? Number(raw.priceMonthly)
        : null,
    rulesSummary,
    isActive,
  };
}

export type PassFilterTab = 'all' | 'active' | 'expiring' | 'expired';

export function filterPassesByTab(passes: CafePassRow[], tab: PassFilterTab): CafePassRow[] {
  if (tab === 'all') return passes;
  if (tab === 'active') return passes.filter((p) => p.status === 'ACTIVE' || p.status === 'UPCOMING');
  if (tab === 'expiring') return passes.filter((p) => p.status === 'EXPIRING');
  return passes.filter((p) => p.status === 'EXPIRED' || p.status === 'INACTIVE');
}

export function searchPasses(passes: CafePassRow[], query: string): CafePassRow[] {
  const t = query.trim().toLowerCase();
  if (!t) return passes;
  return passes.filter((p) => {
    const id = formatPassDisplayId(p.id).toLowerCase();
    return (
      p.customerName.toLowerCase().includes(t) ||
      p.mobile.includes(t) ||
      p.planName.toLowerCase().includes(t) ||
      p.id.toLowerCase().includes(t) ||
      id.includes(t)
    );
  });
}

export type CafePassPlanRow = {
  id: string;
  name: string;
  priceMonthly: number;
  rulesSummary: string[];
  planType?: string;
};

export function parsePassPlan(raw: Record<string, unknown>): CafePassPlanRow {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? 'Plan'),
    priceMonthly: Number(raw.priceMonthly ?? raw.price ?? 0),
    rulesSummary: Array.isArray(raw.rulesSummary) ? (raw.rulesSummary as string[]) : [],
    planType: raw.planType != null ? String(raw.planType) : undefined,
  };
}
