'use client';

import { use } from 'react';
import { MobileShell } from '@/components/mobile/MobileShell';
import { EmployeeMobileDetail } from '@/features/manufacturing/employees/employee-mobile-detail';

export default function ManufacturingMobileEmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  return (
    <MobileShell title="Employee" backHref="/m/manufacturing/hrm/employees">
      <EmployeeMobileDetail id={id} />
    </MobileShell>
  );
}
