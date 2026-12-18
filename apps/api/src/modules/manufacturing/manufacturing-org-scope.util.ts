import { ForbiddenException } from '@nestjs/common';

/** HQ / owner — all legal entities */
export function canAccessAllLegalEntities(permissions?: string[]): boolean {
  if (!permissions?.length) return true;
  if (permissions.includes('*')) return true;
  return permissions.includes('manufacture.manage');
}

/**
 * Resolves effective legal-entity filter for reports and finance.
 * Unit-scoped users (branch mapped to one GST company) cannot query other entities.
 */
export function resolveLegalEntityScope(
  user: { legalEntityId?: string; permissions?: string[] },
  requested?: string | null,
): string | undefined {
  const req = requested?.trim() || undefined;
  const assigned = user.legalEntityId;

  if (canAccessAllLegalEntities(user.permissions)) {
    return req;
  }

  if (assigned) {
    if (req && req !== assigned) {
      throw new ForbiddenException(
        'Access limited to your assigned company (GST unit). Contact HQ admin for other entities.',
      );
    }
    return assigned;
  }

  return req;
}

export function isLegalEntityScopeLocked(user: {
  legalEntityId?: string;
  permissions?: string[];
}): boolean {
  return Boolean(user.legalEntityId) && !canAccessAllLegalEntities(user.permissions);
}

/**
 * HRM employee roster (web + mobile People). HQ HR users often have an org branch tied to one
 * GST company — that must NOT shrink the default list to that entity only. They still pick a
 * company filter explicitly; unit-scoped users without hrm.manage keep auto-scope.
 */
export function resolveHrmEmployeeListLegalEntityScope(
  user: { legalEntityId?: string; permissions?: string[] },
  requested?: string | null,
): string | undefined {
  const req = requested?.trim() || undefined;
  if (req) return resolveLegalEntityScope(user, req);
  const perms = user.permissions ?? [];
  if (perms.includes('manufacture.hrm.manage') || canAccessAllLegalEntities(perms)) {
    return undefined;
  }
  return resolveLegalEntityScope(user, undefined);
}
