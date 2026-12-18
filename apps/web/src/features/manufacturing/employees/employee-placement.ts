/** Where the employee works — separate from payroll type and login role. */
export type WorkPlacement =
  | 'HQ_GROUP'
  | 'UNIT_ADMIN'
  | 'PLANT'
  | 'TRADE_BRANCH'
  | 'WAREHOUSE'
  | 'FIELD';

export type PlacementConfig = {
  value: WorkPlacement;
  label: string;
  description: string;
  requiresCompany: boolean;
  showRetailBranch: boolean;
  showWarehouse: boolean;
  defaultRole?: string;
  defaultStaffRole?: string;
  fieldStaff?: boolean;
};

export const WORK_PLACEMENTS: PlacementConfig[] = [
  {
    value: 'HQ_GROUP',
    label: 'Group HQ',
    description: 'Owner, HR, accounts — all GST companies',
    requiresCompany: false,
    showRetailBranch: false,
    showWarehouse: false,
    defaultRole: 'MFG_OWNER',
  },
  {
    value: 'UNIT_ADMIN',
    label: 'Child company admin',
    description: 'Unit head (TS / KA) — one GST company only',
    requiresCompany: true,
    showRetailBranch: false,
    showWarehouse: false,
    defaultRole: 'MFG_UNIT_TS',
  },
  {
    value: 'PLANT',
    label: 'Plant / factory',
    description: 'Production, QC, store keeper at factory',
    requiresCompany: true,
    showRetailBranch: false,
    showWarehouse: true,
    defaultRole: 'MFG_PLANT_MANAGER',
  },
  {
    value: 'TRADE_BRANCH',
    label: 'Retail outlet',
    description: 'Branch manager or counter sales staff',
    requiresCompany: true,
    showRetailBranch: true,
    showWarehouse: false,
    defaultRole: 'MFG_BRANCH_MANAGER',
    defaultStaffRole: 'MANAGER',
  },
  {
    value: 'WAREHOUSE',
    label: 'Warehouse / logistics',
    description: 'GRN, stock transfer, godown operations',
    requiresCompany: true,
    showRetailBranch: false,
    showWarehouse: true,
    defaultRole: 'MFG_STORE_KEEPER',
  },
  {
    value: 'FIELD',
    label: 'Field / marketing',
    description: 'Territory sales with GPS attendance',
    requiresCompany: true,
    showRetailBranch: false,
    showWarehouse: false,
    defaultRole: 'MFG_SALES_EXEC',
    fieldStaff: true,
  },
];

export function placementConfig(value: string | undefined): PlacementConfig | undefined {
  return WORK_PLACEMENTS.find((p) => p.value === value);
}

export function placementLabel(value: string | undefined): string {
  return placementConfig(value)?.label ?? value ?? '—';
}

export function applyPlacementDefaults(
  placement: WorkPlacement,
  current: { roleCode: string; retailBranchStaffRole: string; isFieldStaff: boolean },
): Partial<{ roleCode: string; retailBranchStaffRole: string; isFieldStaff: boolean; enableLoginAccess: boolean }> {
  const cfg = placementConfig(placement);
  if (!cfg) return {};
  return {
    roleCode: current.roleCode || cfg.defaultRole || '',
    retailBranchStaffRole: cfg.defaultStaffRole ?? current.retailBranchStaffRole,
    isFieldStaff: cfg.fieldStaff ?? false,
    enableLoginAccess: placement === 'TRADE_BRANCH' || placement === 'UNIT_ADMIN' || placement === 'HQ_GROUP',
  };
}
