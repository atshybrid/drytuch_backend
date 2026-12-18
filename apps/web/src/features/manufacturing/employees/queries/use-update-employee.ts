'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { employeeFormToApiBody } from '../employee-form-schema';
import type { EmployeeFormValues } from '../employee-form.types';
import { syncRetailBranchStaff } from './sync-retail-branch-staff';

export function useUpdateEmployee(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: EmployeeFormValues) => {
      const data = await manufacturingApi.updateEmployee(id, employeeFormToApiBody(values));
      await syncRetailBranchStaff(id, values, { isUpdate: true });
      return data;
    },
    onSuccess: (data) => {
      const login = (data as { loginProvision?: { message?: string; defaultMpin?: string; error?: string } })
        ?.loginProvision;
      if (login?.defaultMpin) {
        toast.success(`Employee updated · app MPIN: ${login.defaultMpin} (last 4 of mobile)`, {
          duration: 10000,
        });
      } else if (login?.message) {
        toast.success(login.message, { duration: 8000 });
      } else if (login?.error) {
        toast.error(`Saved, but mobile login failed: ${login.error}`, { duration: 12000 });
      } else {
        toast.success('Employee updated');
      }
      qc.invalidateQueries({ queryKey: ['mfg-employees'] });
      qc.invalidateQueries({ queryKey: ['mfg-employee', id] });
    },
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.message : 'Could not update employee');
    },
  });
}
