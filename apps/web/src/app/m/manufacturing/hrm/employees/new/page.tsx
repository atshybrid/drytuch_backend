'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { EmployeeMobileForm } from '@/features/manufacturing/employees/employee-mobile-form';

export default function NewEmployeeMobilePage() {
  return (
    <MobileShell title="Add employee" backHref="/m/manufacturing/hrm/employees">
      <EmployeeMobileForm
        mode="create"
        cancelHref="/m/manufacturing/hrm/employees"
        successHref="/m/manufacturing/hrm/employees"
      />
    </MobileShell>
  );
}
