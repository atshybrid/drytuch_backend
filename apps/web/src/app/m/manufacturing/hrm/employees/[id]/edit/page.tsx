'use client';

import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MobileShell } from '@/components/mobile/MobileShell';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { EmployeeMobileForm } from '@/features/manufacturing/employees/employee-mobile-form';
import { MfgPageLoader } from '@/components/manufacturing/manufacturing-ui';

export default function EditEmployeeMobilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const detailQ = useQuery({
    queryKey: ['mfg-employee', id],
    queryFn: () => manufacturingApi.getEmployee(id),
    placeholderData: (prev) => prev,
  });
  const employee = (detailQ.data as { employee?: Record<string, unknown> })?.employee;

  return (
    <MobileShell title="Edit employee" backHref={`/m/manufacturing/hrm/employees/${id}`}>
      {detailQ.isPending && !employee ? (
        <MfgPageLoader label="Loading…" />
      ) : employee ? (
        <EmployeeMobileForm
          mode="edit"
          employeeId={id}
          initial={employee}
          cancelHref={`/m/manufacturing/hrm/employees/${id}`}
          successHref={`/m/manufacturing/hrm/employees/${id}`}
        />
      ) : (
        <p className="text-sm text-stone-500">Employee not found.</p>
      )}
    </MobileShell>
  );
}
