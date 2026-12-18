export interface JwtPayload {
  sub: string;
  email: string;
  userType: 'PLATFORM' | 'TENANT';
  tenantId?: string;
  businessUnitId?: string;
  branchId?: string;
  /** Set when user is mapped to a branch with a legal entity — unit-scoped admin */
  legalEntityId?: string;
  /** Child GST company — desk locked even when user has manufacture.manage */
  legalEntityScopeLocked?: boolean;
  permissions: string[];
  roleCodes?: string[];
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export type AppLanguage = 'te' | 'hi' | 'en';

export interface AuthenticatedUser {
  id: string;
  email: string;
  userType: 'PLATFORM' | 'TENANT';
  userTypeLabel: string;
  tenantId?: string;
  businessUnitId?: string;
  branchId?: string;
  /** GST company scope from identity branch — child-unit admins see only this entity */
  legalEntityId?: string;
  legalEntityScopeLocked?: boolean;
  permissions: string[];
  roles: UserRoleSummary[];
  primaryRole?: UserRoleSummary;
  firstName: string;
  lastName: string;
  fullName: string;
  tenant?: TenantContextSummary | null;
  industry?: IndustrySummary | null;
  businessUnit?: OrgUnitSummary | null;
  branch?: OrgUnitSummary | null;
  mpinMustChange?: boolean;
  /** Voice / app language — persisted on user record */
  preferredLanguage?: AppLanguage | null;
}

export interface UserRoleSummary {
  id: string;
  code: string;
  name: string;
}

export interface TenantContextSummary {
  id: string;
  businessName: string;
  status: string;
}

export interface IndustrySummary {
  id: string;
  code: string;
  name: string;
}

export interface OrgUnitSummary {
  id: string;
  name: string;
  code: string;
}
