import { ConflictException } from '@nestjs/common';

export type MobileLoginScope = {
  industryCode?: string;
  tenantId?: string;
};

export type MobileAccountHint = {
  industryCode: string;
  industryName: string;
  tenantId: string | null;
  businessName: string | null;
};

type TenantIndustry = {
  businessName?: string | null;
  industry?: { code?: string | null; name?: string | null } | null;
} | null;

export type UserWithTenantIndustry = {
  tenantId: string | null;
  tenant?: TenantIndustry;
  mpinHash?: string | null;
};

export function mapMobileAccountHints(users: UserWithTenantIndustry[]): MobileAccountHint[] {
  const seen = new Set<string>();
  const hints: MobileAccountHint[] = [];
  for (const u of users) {
    const industryCode = u.tenant?.industry?.code ?? (u.tenantId ? 'UNKNOWN' : 'PLATFORM');
    const key = `${u.tenantId ?? 'platform'}:${industryCode}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hints.push({
      industryCode,
      industryName: u.tenant?.industry?.name ?? (u.tenantId ? 'Tenant' : 'Platform'),
      tenantId: u.tenantId,
      businessName: u.tenant?.businessName ?? null,
    });
  }
  return hints;
}

export class AmbiguousMobileLoginError extends Error {
  constructor(public readonly accounts: MobileAccountHint[]) {
    super('Multiple accounts use this mobile number. Select your company or industry.');
    this.name = 'AmbiguousMobileLoginError';
  }
}

export function resolveUserForMobileLogin<T extends UserWithTenantIndustry>(
  users: T[],
  scope?: MobileLoginScope,
): T | null {
  if (!users.length) return null;

  let pool = users;
  if (scope?.tenantId) {
    pool = pool.filter((u) => u.tenantId === scope.tenantId);
  } else if (scope?.industryCode) {
    pool = pool.filter((u) => u.tenant?.industry?.code === scope.industryCode);
  }

  if (!pool.length) return null;
  if (pool.length === 1) return pool[0];

  throw new AmbiguousMobileLoginError(mapMobileAccountHints(pool));
}

export function throwIfAmbiguousMobile(users: UserWithTenantIndustry[], scope?: MobileLoginScope): void {
  if (!users.length) return;
  if (scope?.tenantId || scope?.industryCode) return;
  if (users.length === 1) return;
  const hints = mapMobileAccountHints(users);
  if (hints.length <= 1) return;
  throw new ConflictException({
    code: 'MOBILE_AMBIGUOUS',
    message: 'This mobile is registered in more than one industry. Pass industryCode or use the industry app login.',
    accounts: hints,
  });
}
