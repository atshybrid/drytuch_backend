import { AuthenticatedUser } from '@gumasta/types';
import { UserType } from '@gumasta/database';

type UserWithRelations = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: UserType;
  tenantId: string | null;
  businessUnitId: string | null;
  branchId: string | null;
  userRoles: Array<{ role: { id: string; code: string; name: string } }>;
  tenant?: {
    id: string;
    businessName: string;
    status: string;
    industry: { id: string; code: string; name: string };
  } | null;
  businessUnit?: { id: string; name: string; code: string } | null;
  branch?: { id: string; name: string; code: string; legalEntityId?: string | null } | null;
};

function canAccessAllLegalEntities(permissions: string[]): boolean {
  if (permissions.includes('*')) return true;
  return permissions.includes('manufacture.manage');
}

export function mapToAuthenticatedUser(
  user: UserWithRelations,
  permissions: string[],
  roles: Array<{ id: string; code: string; name: string }>,
  opts?: { legalEntityScopeLocked?: boolean },
): AuthenticatedUser {
  const primaryRole = roles[0];
  const legalEntityId = user.branch?.legalEntityId ?? undefined;
  const legalEntityScopeLocked =
    opts?.legalEntityScopeLocked ??
    (Boolean(legalEntityId) && !canAccessAllLegalEntities(permissions));

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: `${user.firstName} ${user.lastName}`.trim(),
    userType: user.userType,
    userTypeLabel: user.userType === UserType.PLATFORM ? 'Platform Admin' : 'Tenant User',
    tenantId: user.tenantId ?? undefined,
    businessUnitId: user.businessUnitId ?? undefined,
    branchId: user.branchId ?? undefined,
    legalEntityId,
    legalEntityScopeLocked,
    permissions,
    roles,
    primaryRole,
    tenant: user.tenant
      ? {
          id: user.tenant.id,
          businessName: user.tenant.businessName,
          status: user.tenant.status,
        }
      : null,
    industry: user.tenant?.industry
      ? {
          id: user.tenant.industry.id,
          code: user.tenant.industry.code,
          name: user.tenant.industry.name,
        }
      : null,
    businessUnit: user.businessUnit
      ? { id: user.businessUnit.id, name: user.businessUnit.name, code: user.businessUnit.code }
      : null,
    branch: user.branch
      ? { id: user.branch.id, name: user.branch.name, code: user.branch.code }
      : null,
  };
}
