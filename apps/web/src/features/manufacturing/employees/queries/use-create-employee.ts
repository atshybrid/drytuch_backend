'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { employeeFormToApiBody } from '../employee-form-schema';
import type { EmployeeFormValues } from '../employee-form.types';
import { syncRetailBranchStaff } from './sync-retail-branch-staff';

export function useCreateEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: EmployeeFormValues) => {
      const data = await manufacturingApi.createEmployee(employeeFormToApiBody(values));
      const employeeId = (data as { employee?: { id: string } }).employee?.id;
      if (employeeId && values.retailBranchId) {
        await syncRetailBranchStaff(employeeId, values);
      }
      if (employeeId) {
        try {
          await manufacturingApi.initHrmLeaveBalances({ employeeId });
        } catch {
          /* leave types may not be configured yet */
        }
      }
      return data;
    },
    onSuccess: (data) => {
      const login = (data as { loginProvision?: { message?: string; defaultMpin?: string } })?.loginProvision;
      if (login?.defaultMpin) {
        toast.success(`Employee created · login MPIN: ${login.defaultMpin} (change on first login)`, { duration: 8000 });
      } else if (login?.message) {
        toast.success(login.message, { duration: 6000 });
      } else if ((login as { error?: string })?.error) {
        toast.warning(`Employee saved but login not created: ${(login as { error: string }).error}`);
      } else {
        toast.success('Employee onboarded');
      }
      qc.invalidateQueries({ queryKey: ['mfg-employees'] });
      qc.invalidateQueries({ queryKey: ['mfg-employees-all-stats'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-depts'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-desigs'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-shifts'] });
    },
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.message : 'Could not save employee');
    },
  });
}
