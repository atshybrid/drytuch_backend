import type { WorkPlacement } from './employee-placement';

export type EmployeeLoginPreset = {
  id: string;
  label: string;
  hint: string;
  workPlacement: WorkPlacement;
  roleCode: string;
  retailBranchStaffRole: string;
  isFieldStaff?: boolean;
  enableLoginAccess: boolean;
};

/** Quick picks on employee form — each creates one employee record with the right role. */
export const EMPLOYEE_LOGIN_PRESETS: EmployeeLoginPreset[] = [
  {
    id: 'branch_manager',
    label: 'Branch manager',
    hint: 'Outlet desk — team, stock, sales',
    workPlacement: 'TRADE_BRANCH',
    roleCode: 'MFG_BRANCH_MANAGER',
    retailBranchStaffRole: 'MANAGER',
    enableLoginAccess: true,
  },
  {
    id: 'counter_biller',
    label: 'Counter / biller',
    hint: 'Mobile billing + attendance at shop',
    workPlacement: 'TRADE_BRANCH',
    roleCode: 'MFG_EMPLOYEE',
    retailBranchStaffRole: 'SALES',
    enableLoginAccess: true,
  },
  {
    id: 'field_sales',
    label: 'Field sales',
    hint: 'Distributor routes · shop visit GPS punch',
    workPlacement: 'FIELD',
    roleCode: 'MFG_SALES_EXEC',
    retailBranchStaffRole: 'SALES',
    isFieldStaff: true,
    enableLoginAccess: true,
  },
  {
    id: 'marketing',
    label: 'Marketing / events',
    hint: 'Stalls & shops · face + visit punch',
    workPlacement: 'FIELD',
    roleCode: 'MFG_MARKETING_EXEC',
    retailBranchStaffRole: 'SALES',
    isFieldStaff: true,
    enableLoginAccess: true,
  },
  {
    id: 'branch_auditor',
    label: 'Branch stock auditor',
    hint: 'Visit outlets · stock count vs system · TA/DA',
    workPlacement: 'FIELD',
    roleCode: 'MFG_BRANCH_AUDITOR',
    retailBranchStaffRole: 'SALES',
    isFieldStaff: true,
    enableLoginAccess: true,
  },
  {
    id: 'hr',
    label: 'HR',
    hint: 'Employees, payroll, leave',
    workPlacement: 'HQ_GROUP',
    roleCode: 'MFG_HR_MANAGER',
    retailBranchStaffRole: 'MANAGER',
    enableLoginAccess: true,
  },
  {
    id: 'accounts',
    label: 'Accounts',
    hint: 'Ledger, GST, collections',
    workPlacement: 'HQ_GROUP',
    roleCode: 'MFG_ACCOUNTANT',
    retailBranchStaffRole: 'MANAGER',
    enableLoginAccess: true,
  },
  {
    id: 'plant',
    label: 'Plant manager',
    hint: 'Factory production & store',
    workPlacement: 'PLANT',
    roleCode: 'MFG_PLANT_MANAGER',
    retailBranchStaffRole: 'MANAGER',
    enableLoginAccess: true,
  },
  {
    id: 'owner',
    label: 'Owner / HQ',
    hint: 'Full company access',
    workPlacement: 'HQ_GROUP',
    roleCode: 'MFG_OWNER',
    retailBranchStaffRole: 'MANAGER',
    enableLoginAccess: true,
  },
  {
    id: 'child_unit_admin',
    label: 'Child company admin',
    hint: 'Web trade desk — branch requests, factory PO, sales',
    workPlacement: 'UNIT_ADMIN',
    roleCode: 'MFG_UNIT_TS',
    retailBranchStaffRole: 'MANAGER',
    enableLoginAccess: true,
  },
  {
    id: 'child_depot_admin',
    label: 'Child depot stock admin',
    hint: 'Mobile depot desk — stock, transfers, factory replenishment',
    workPlacement: 'UNIT_ADMIN',
    roleCode: 'MFG_TRADE_DEPOT_STOCK_ADMIN',
    retailBranchStaffRole: 'MANAGER',
    enableLoginAccess: true,
  },
  {
    id: 'hrm_only',
    label: 'No app login',
    hint: 'HRM record only — payroll & docs',
    workPlacement: 'TRADE_BRANCH',
    roleCode: '',
    retailBranchStaffRole: 'SALES',
    enableLoginAccess: false,
  },
];
