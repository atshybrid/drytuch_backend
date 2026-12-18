import type { AuthenticatedUser } from '@gumasta/types';

/** Roles/permissions slice for handover approval (DB user or JWT). */
export type CafeHandoverActor = Pick<AuthenticatedUser, 'id'> & {
  roles?: AuthenticatedUser['roles'];
  permissions?: string[];
};

export function cafeRoleCodes(user: CafeHandoverActor): string[] {
  return (user.roles ?? []).map((r) => (typeof r === 'string' ? r : r.code));
}

type DbUserRoleRow = {
  role: {
    id: string;
    code: string;
    name: string;
    rolePermissions: Array<{ permission: { code: string } }>;
  };
};

/** Build actor from Prisma userRoles (handover list / approve). */
export function cafeHandoverActorFromDbRoles(
  userId: string,
  userRoles: DbUserRoleRow[],
): CafeHandoverActor {
  const permissions = new Set<string>();
  for (const ur of userRoles) {
    for (const rp of ur.role.rolePermissions) {
      permissions.add(rp.permission.code);
    }
  }
  return {
    id: userId,
    permissions: Array.from(permissions),
    roles: userRoles.map((r) => ({
      id: r.role.id,
      code: r.role.code,
      name: r.role.name,
    })),
  };
}

export function isCafeOwnerUser(user: CafeHandoverActor): boolean {
  return cafeRoleCodes(user).includes('TENANT_ADMIN');
}

/** Shift manager (not owner) — approves biller counter settlement. */
export function isCafeManagerUser(user: CafeHandoverActor): boolean {
  const roles = cafeRoleCodes(user);
  const perms = user.permissions ?? [];
  if (roles.includes('CAFE_MANAGER')) return true;
  if (roles.includes('TENANT_ADMIN')) return false;
  return perms.includes('cafe.manage') || perms.includes('cafe.cash.manage');
}

export function isCafeCounterStaff(user: AuthenticatedUser): boolean {
  const roles = cafeRoleCodes(user);
  return roles.includes('CAFE_COUNTER') && !isCafeManagerUser(user) && !isCafeOwnerUser(user);
}

/** Who may approve this handover (submitter = session operator). */
export function canApproveCafeHandover(
  approver: CafeHandoverActor,
  submitterUserId: string,
): { ok: boolean; reason?: string } {
  if (approver.id === submitterUserId) {
    return { ok: false, reason: 'You cannot approve your own counter settlement' };
  }
  const perms = approver.permissions ?? [];
  if (!perms.includes('cafe.cash.approve') && !isCafeOwnerUser(approver) && !isCafeManagerUser(approver)) {
    return { ok: false, reason: 'Missing cafe.cash.approve permission' };
  }
  if (isCafeOwnerUser(approver)) return { ok: true };
  if (isCafeManagerUser(approver)) return { ok: true };
  if (perms.includes('cafe.cash.approve')) return { ok: true };
  return { ok: false, reason: 'Only manager or owner can approve settlements' };
}

/** True when submitter is cafe shift manager role (not permission-inferred). */
export function isCafeShiftManagerRole(submitter: CafeHandoverActor): boolean {
  return cafeRoleCodes(submitter).includes('CAFE_MANAGER');
}

/** Manager settlement must be approved by owner; biller/counter by manager or owner. */
export function requiredHandoverApproverRole(submitter: CafeHandoverActor): 'owner' | 'manager_or_owner' {
  if (isCafeShiftManagerRole(submitter) && !isCafeOwnerUser(submitter)) return 'owner';
  return 'manager_or_owner';
}

export function approverMeetsHandoverRule(
  approver: CafeHandoverActor,
  submitter: CafeHandoverActor,
): { ok: boolean; reason?: string } {
  const base = canApproveCafeHandover(approver, submitter.id);
  if (!base.ok) return base;
  const need = requiredHandoverApproverRole(submitter);
  if (need === 'owner' && !isCafeOwnerUser(approver)) {
    return { ok: false, reason: 'Manager cash must be approved by owner before office cash updates' };
  }
  return { ok: true };
}
