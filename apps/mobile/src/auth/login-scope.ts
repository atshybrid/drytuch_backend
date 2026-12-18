import type { MobileAccountHint } from '@gumasta/mobile-api';

export type LoginScope = { industryCode?: string; tenantId?: string };

export function accountCardTitle(opt: MobileAccountHint): string {
  return opt.businessName?.trim() || opt.industryName;
}

export function accountCardSubtitle(opt: MobileAccountHint): string | null {
  if (opt.businessName?.trim()) return opt.industryName;
  return null;
}

export function scopeBusinessLabel(scope: LoginScope | null, accounts: MobileAccountHint[]): string | null {
  if (!scope) return null;
  const match = accounts.find(
    (a) =>
      (scope.tenantId ? a.tenantId === scope.tenantId : true) &&
      (scope.industryCode ? a.industryCode === scope.industryCode : true),
  );
  if (match) return accountCardTitle(match);
  return scope.industryCode ?? null;
}

/** Same mobile on multiple companies (or industries) — must pick tenant before MPIN. */
export function needsBusinessPick(accounts: MobileAccountHint[], scope?: LoginScope | null): boolean {
  if (accounts.length <= 1) return false;
  if (scope?.tenantId) {
    return !accounts.some((a) => a.tenantId === scope.tenantId);
  }
  const keys = new Set(accounts.map((a) => `${a.tenantId ?? 'platform'}:${a.industryCode}`));
  return keys.size > 1;
}

export function resolveScopeFromSaved(
  accounts: MobileAccountHint[],
  saved: LoginScope | null,
): LoginScope | null {
  if (!saved) return null;
  const match = accounts.find(
    (a) =>
      (saved.tenantId ? a.tenantId === saved.tenantId : true) &&
      (saved.industryCode ? a.industryCode === saved.industryCode : true),
  );
  if (!match) return null;
  return {
    industryCode: match.industryCode,
    tenantId: match.tenantId ?? undefined,
  };
}
