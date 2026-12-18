'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { EmployeeMobilePage } from '@/features/manufacturing/employees/employee-mobile-page';

export default function ManufacturingMobileEmployeesPage() {
  return (
    <MobileShell title="Employees" subtitle="Workforce directory" backHref="/m/manufacturing">
      <EmployeeMobilePage />
    </MobileShell>
  );
}
