import type { WorkPlacement } from '../employees/employee-placement';

export type DesignationRoleDefaults = {
  roleCode: string;
  workPlacement: WorkPlacement;
  retailBranchStaffRole?: string;
  isFieldStaff?: boolean;
  enableLoginAccess?: boolean;
};

/** Match designation / department label → suggested login & placement (admin can override). */
export function defaultsFromDesignationLabel(label: string, departmentLabel?: string): DesignationRoleDefaults | null {
  const designation = label.toLowerCase();
  if (designation.includes('branch manager')) {
    return {
      roleCode: 'MFG_BRANCH_MANAGER',
      workPlacement: 'TRADE_BRANCH',
      retailBranchStaffRole: 'MANAGER',
      enableLoginAccess: true,
    };
  }
  const t = `${departmentLabel ?? ''} ${label}`.toLowerCase();
  if (t.includes('branch manager')) {
    return {
      roleCode: 'MFG_BRANCH_MANAGER',
      workPlacement: 'TRADE_BRANCH',
      retailBranchStaffRole: 'MANAGER',
      enableLoginAccess: true,
    };
  }
  if (t.includes('counter') || t.includes('biller') || (t.includes('sales') && t.includes('retail'))) {
    return {
      roleCode: 'MFG_EMPLOYEE',
      workPlacement: 'TRADE_BRANCH',
      retailBranchStaffRole: 'SALES',
      enableLoginAccess: true,
    };
  }
  if (t.includes('marketing') || t.includes('promotion') || t.includes('field rep')) {
    return {
      roleCode: 'MFG_FIELD_REP',
      workPlacement: 'FIELD',
      isFieldStaff: true,
      enableLoginAccess: true,
    };
  }
  if (t.includes('sales exec') || (t.includes('sales') && t.includes('field'))) {
    return {
      roleCode: 'MFG_FIELD_REP',
      workPlacement: 'FIELD',
      isFieldStaff: true,
      enableLoginAccess: true,
    };
  }
  if (t.includes('hr') || t.includes('human resource')) {
    return { roleCode: 'MFG_HR_MANAGER', workPlacement: 'HQ_GROUP', enableLoginAccess: true };
  }
  if (t.includes('account')) {
    return { roleCode: 'MFG_ACCOUNTANT', workPlacement: 'HQ_GROUP', enableLoginAccess: true };
  }
  if (t.includes('owner') || t.includes('director')) {
    return { roleCode: 'MFG_OWNER', workPlacement: 'HQ_GROUP', enableLoginAccess: true };
  }
  if (t.includes('plant manager') || t.includes('factory manager')) {
    return { roleCode: 'MFG_PLANT_MANAGER', workPlacement: 'PLANT', enableLoginAccess: true };
  }
  if (t.includes('store keeper') || t.includes('storekeeper')) {
    return { roleCode: 'MFG_STORE_KEEPER', workPlacement: 'PLANT', enableLoginAccess: true };
  }
  if (t.includes('qc') || t.includes('quality')) {
    return { roleCode: 'MFG_QC_INSPECTOR', workPlacement: 'PLANT', enableLoginAccess: true };
  }
  if (t.includes('procurement') || t.includes('purchase')) {
    return { roleCode: 'MFG_PROCUREMENT_MANAGER', workPlacement: 'PLANT', enableLoginAccess: true };
  }
  if (t.includes('warehouse') || t.includes('supervisor')) {
    return { roleCode: 'MFG_WAREHOUSE_SUPERVISOR', workPlacement: 'WAREHOUSE', enableLoginAccess: true };
  }
  if (t.includes('unit head') || t.includes('company admin')) {
    return { roleCode: 'MFG_UNIT_TS', workPlacement: 'UNIT_ADMIN', enableLoginAccess: true };
  }
  return null;
}
