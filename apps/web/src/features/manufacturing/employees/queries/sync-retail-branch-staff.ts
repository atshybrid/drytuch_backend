import { manufacturingApi } from '@/lib/api/manufacturing';
import type { EmployeeFormValues } from '../employee-form.types';

type RetailStaffLink = { retailBranchId: string };

/** Assign or remove retail branch staff after employee save. */
export async function syncRetailBranchStaff(
  employeeId: string,
  values: EmployeeFormValues,
  options?: { isUpdate?: boolean },
) {
  const nextBranchId = values.retailBranchId.trim();

  if (options?.isUpdate) {
    try {
      const emp = await manufacturingApi.getEmployee(employeeId);
      const staff = (emp as { retailBranchStaff?: RetailStaffLink[] }).retailBranchStaff ?? [];
      for (const link of staff) {
        if (link.retailBranchId && link.retailBranchId !== nextBranchId) {
          await manufacturingApi
            .removeRetailBranchStaff(link.retailBranchId, employeeId)
            .catch(() => undefined);
        }
      }
    } catch {
      /* employee fetch failed — still try assign below */
    }
  }

  if (nextBranchId) {
    const staffRole =
      values.roleCode === 'MFG_BRANCH_AUDITOR'
        ? 'ASSISTANT'
        : values.retailBranchStaffRole || 'MANAGER';
    await manufacturingApi.assignRetailBranchStaff(nextBranchId, {
      employeeId,
      staffRole,
      isPrimary: staffRole === 'MANAGER',
    });
  }
}
