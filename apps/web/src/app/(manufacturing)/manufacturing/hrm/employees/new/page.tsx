'use client';

import { useSearchParams } from 'next/navigation';
import { EmployeeWebForm } from '@/features/manufacturing/employees/employee-web-form';
import {
  branchManagerFormDefaults,
  isBranchManagerHrmFlow,
} from '@/features/manufacturing/employees/branch-manager-flow';
import {
  counterSalesFormDefaults,
} from '@/features/manufacturing/employees/counter-sales-flow';
import type { EmployeeFormValues } from '@/features/manufacturing/employees/employee-form.types';
import type { WorkPlacement } from '@/features/manufacturing/employees/employee-placement';

export default function NewEmployeeWebPage() {
  const searchParams = useSearchParams();
  const returnBranchId = searchParams.get('returnBranchId');
  const retailBranchId = searchParams.get('retailBranchId') ?? returnBranchId ?? '';
  const branchManager = searchParams.get('branchManager');
  const roleCode = searchParams.get('roleCode') ?? (branchManager ? 'MFG_BRANCH_MANAGER' : '');
  const staffRole = searchParams.get('staffRole') ?? (branchManager ? 'MANAGER' : '');
  const workPlacementParam = searchParams.get('workPlacement');
  const returnHref = returnBranchId
    ? `/manufacturing/branches/${returnBranchId}/team`
    : '/manufacturing/hrm/employees';

  const branchManagerFlow = isBranchManagerHrmFlow({ roleCode, branchManager, workPlacement: workPlacementParam });
  const counterSalesFlow =
    staffRole === 'SALES' && (workPlacementParam === 'TRADE_BRANCH' || Boolean(retailBranchId));

  const defaultPlacement = (workPlacementParam ||
    (retailBranchId ? 'TRADE_BRANCH' : roleCode?.includes('UNIT') ? 'UNIT_ADMIN' : '')) as WorkPlacement;

  const formDefaults: Partial<EmployeeFormValues> = branchManagerFlow
    ? { ...branchManagerFormDefaults(retailBranchId), retailBranchStaffRole: staffRole }
    : counterSalesFlow
      ? counterSalesFormDefaults(retailBranchId)
      : {
          workPlacement: defaultPlacement,
          legalEntityId: '',
          retailBranchId,
          ...(staffRole ? { retailBranchStaffRole: staffRole } : {}),
          roleCode,
          enableLoginAccess:
            roleCode === 'MFG_BRANCH_MANAGER' || staffRole === 'SALES' || roleCode?.includes('UNIT') || !roleCode,
        };

  return (
    <EmployeeWebForm
      mode="create"
      cancelHref={returnHref}
      successHref={returnHref}
      formDefaults={formDefaults}
    />
  );
}
