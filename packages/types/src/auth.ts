export interface JwtPayload {
  sub: string;
  email: string;
  userType: 'PLATFORM' | 'TENANT';
  tenantId?: string;
  businessUnitId?: string;
  branchId?: string;
  permissions: string[];
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  userType: 'PLATFORM' | 'TENANT';
  userTypeLabel: string;
  tenantId?: string;
  businessUnitId?: string;
  branchId?: string;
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
