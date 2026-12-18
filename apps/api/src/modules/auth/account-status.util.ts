import { UnauthorizedException } from '@nestjs/common';
import { EntityStatus } from '@gumasta/database';

/** Statuses that must lose access immediately. PENDING tenants are allowed (new tenants default to PENDING). */
const BLOCKED_STATUSES: ReadonlySet<string> = new Set([
  EntityStatus.INACTIVE,
  EntityStatus.SUSPENDED,
]);

type AccountLike = {
  status?: string | null;
  tenant?: { status?: string | null; deletedAt?: Date | null } | null;
};

/**
 * Blocks deactivated users and suspended/inactive/deleted tenants.
 * Called on login, token refresh and every authenticated request (JwtStrategy).
 */
export function assertAccountActive(user: AccountLike): void {
  if (user.status && BLOCKED_STATUSES.has(user.status)) {
    throw new UnauthorizedException({
      code: 'ACCOUNT_INACTIVE',
      message: 'Your account is deactivated. Contact your administrator.',
    });
  }
  const tenant = user.tenant;
  if (tenant && (tenant.deletedAt || (tenant.status && BLOCKED_STATUSES.has(tenant.status)))) {
    throw new UnauthorizedException({
      code: tenant.status === EntityStatus.SUSPENDED ? 'TENANT_SUSPENDED' : 'TENANT_INACTIVE',
      message:
        tenant.status === EntityStatus.SUSPENDED
          ? 'This business account is suspended. Contact support to restore access.'
          : 'This business account is inactive. Contact support.',
    });
  }
}
