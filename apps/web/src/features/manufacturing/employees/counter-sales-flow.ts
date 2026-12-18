import type { EmployeeFormValues } from './employee-form.types';

export function counterSalesFormDefaults(retailBranchId = ''): Partial<EmployeeFormValues> {
  return {
    workPlacement: 'TRADE_BRANCH',
    roleCode: 'MFG_EMPLOYEE',
    retailBranchStaffRole: 'SALES',
    retailBranchId,
    enableLoginAccess: true,
  };
}

export function isCounterSalesFlow(input: {
  staffRole?: string | null;
  workPlacement?: string | null;
}) {
  return input.staffRole === 'SALES' || input.workPlacement === 'TRADE_BRANCH';
}
