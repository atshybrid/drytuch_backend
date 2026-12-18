import type { Prisma } from '@gumasta/database';

export type MfgDealerKind = 'DEALER' | 'DISTRIBUTOR';

export type MfgFinanceConfig = {
  enableOverdueInterest: boolean;
  enableCashDiscount: boolean;
  defaultAnnualRate: number;
  graceDaysAfterDue: number;
  minInterestAmount: number;
  creditNoteValidityDays: number;
};

export type MfgPartnerFinance = {
  interestSlabId: string | null;
  interestEnabled: boolean;
  dealerKind: MfgDealerKind | null;
  /** Bonus trust points from interest settlements & good payment behaviour */
  trustBonusPoints: number;
};

const DEFAULT_FINANCE_CONFIG: MfgFinanceConfig = {
  enableOverdueInterest: false,
  enableCashDiscount: true,
  defaultAnnualRate: 18,
  graceDaysAfterDue: 0,
  minInterestAmount: 1,
  creditNoteValidityDays: 90,
};

const DEALER_KINDS = new Set<MfgDealerKind>(['DEALER', 'DISTRIBUTOR']);

function pickNumber(v: unknown, fallback: number, min = 0, max?: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, n);
  return max != null ? Math.min(max, clamped) : clamped;
}

export function parseFinanceConfig(raw: unknown): MfgFinanceConfig {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enableOverdueInterest: o.enableOverdueInterest === true,
    enableCashDiscount: o.enableCashDiscount !== false,
    defaultAnnualRate: pickNumber(o.defaultAnnualRate, DEFAULT_FINANCE_CONFIG.defaultAnnualRate, 0, 100),
    graceDaysAfterDue: Math.round(
      pickNumber(o.graceDaysAfterDue, DEFAULT_FINANCE_CONFIG.graceDaysAfterDue, 0, 365),
    ),
    minInterestAmount: pickNumber(
      o.minInterestAmount,
      DEFAULT_FINANCE_CONFIG.minInterestAmount,
      0,
    ),
    creditNoteValidityDays: Math.round(
      pickNumber(
        o.creditNoteValidityDays,
        DEFAULT_FINANCE_CONFIG.creditNoteValidityDays,
        1,
        3650,
      ),
    ),
  };
}

export function mergeFinanceConfig(
  existing: unknown,
  patch: Partial<MfgFinanceConfig>,
): Record<string, unknown> {
  const root =
    existing && typeof existing === 'object'
      ? { ...(existing as Record<string, unknown>) }
      : {};
  const base = parseFinanceConfig(root);
  const next = parseFinanceConfig({ ...base, ...patch });
  return {
    ...root,
    ...next,
  };
}

export function parsePartnerFinance(customProfile: unknown): MfgPartnerFinance {
  const root =
    customProfile && typeof customProfile === 'object'
      ? (customProfile as Record<string, unknown>)
      : {};
  const o =
    root.mfgFinance && typeof root.mfgFinance === 'object'
      ? (root.mfgFinance as Record<string, unknown>)
      : {};

  const dealerKind =
    typeof o.dealerKind === 'string' && DEALER_KINDS.has(o.dealerKind as MfgDealerKind)
      ? (o.dealerKind as MfgDealerKind)
      : null;

  return {
    interestSlabId: typeof o.interestSlabId === 'string' && o.interestSlabId.trim()
      ? o.interestSlabId.trim()
      : null,
    interestEnabled: o.interestEnabled !== false,
    dealerKind,
    trustBonusPoints: Math.round(
      pickNumber(o.trustBonusPoints, 0, -50, 50),
    ),
  };
}

export function mergePartnerFinanceTrustBonus(
  customProfile: unknown,
  bonusDelta: number,
): Prisma.InputJsonValue {
  const root =
    customProfile && typeof customProfile === 'object'
      ? { ...(customProfile as Record<string, unknown>) }
      : {};
  const mfg =
    root.mfgFinance && typeof root.mfgFinance === 'object'
      ? { ...(root.mfgFinance as Record<string, unknown>) }
      : {};
  const current = pickNumber(mfg.trustBonusPoints, 0, -50, 50);
  mfg.trustBonusPoints = Math.max(-50, Math.min(50, Math.round(current + bonusDelta)));
  root.mfgFinance = mfg;
  return root as Prisma.InputJsonValue;
}

export function partnerKindForScheme(
  dealerKind: MfgDealerKind | null,
): string | null {
  return dealerKind;
}

/** When partner has no dealer/distributor tag, schemes still apply (set kind on partner to restrict). */
export function schemeMatchesPartnerKind(
  schemePartnerKinds: string[],
  partnerKind: string | null,
): boolean {
  if (!schemePartnerKinds.length) return true;
  if (!partnerKind) return true;
  return schemePartnerKinds.includes(partnerKind);
}
