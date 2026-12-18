import type { EmployeeFormValues } from './employee-form.types';

export function isBranchManagerHrmFlow(input: {
  roleCode?: string | null;
  branchManager?: string | null;
  workPlacement?: string | null;
}) {
  if (input.branchManager === '1' || input.roleCode === 'MFG_BRANCH_MANAGER') return true;
  return input.workPlacement === 'TRADE_BRANCH' && input.roleCode === 'MFG_BRANCH_MANAGER';
}

/** Defaults for “Add branch manager” — manager is still an employee with outlet link + login role. */
export function branchManagerFormDefaults(retailBranchId = ''): Partial<EmployeeFormValues> {
  return {
    workPlacement: 'TRADE_BRANCH',
    roleCode: 'MFG_BRANCH_MANAGER',
    retailBranchStaffRole: 'MANAGER',
    retailBranchId,
    enableLoginAccess: true,
  };
}

export function findBranchManagerDesignationId(
  options: Array<{ value: string; label: string }>,
): string | undefined {
  const match = options.find((o) => {
    const n = o.label.toLowerCase();
    return n.includes('branch manager') || n === 'branch mgr' || n.includes('branch mgr');
  });
  return match?.value;
}
