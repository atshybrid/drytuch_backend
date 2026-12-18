'use client';

import { Suspense } from 'react';
import { PayrollDeskPage } from '@/features/manufacturing/payroll/payroll-desk-page';

export default function HrmPayrollPage() {
  return (
    <Suspense fallback={<div className="text-sm text-stone-500 p-6">Loading payroll…</div>}>
      <PayrollDeskPage />
    </Suspense>
  );
}
