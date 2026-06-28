export interface TenantContext {
  tenantId: string;
  businessUnitId?: string;
  branchId?: string;
}

export interface TenantHierarchy {
  tenantId: string;
  businessUnitId: string;
  branchId: string;
  warehouseId?: string;
}
