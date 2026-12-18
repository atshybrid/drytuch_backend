'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MFG_EMPLOYEES_QUERY_KEY } from '@/features/manufacturing/employees/queries/use-employees';
import { MfgLoadingPanel, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { HrmSubNav } from '@/components/manufacturing/hrm-sub-nav';
import { HrmExitDesk } from '@/features/manufacturing/hrm/hrm-exit-desk';

function HrmExitPageInner() {
  const searchParams = useSearchParams();
  const prefillEmployeeId = searchParams.get('employeeId')?.trim() || undefined;

  const empQ = useQuery({
    queryKey: MFG_EMPLOYEES_QUERY_KEY(),
    queryFn: () => manufacturingApi.employees(false),
  });

  const employees = (empQ.data?.employees ?? []) as Array<{ id: string; fullName: string; isActive?: boolean }>;

  if (empQ.isLoading) return <MfgLoadingPanel label="Loading employees…" />;

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        title="Resignation & full & final"
        subtitle="Checklist, settlement amount, and automatic mobile login cutoff after last working day or clearance."
      />
      <HrmSubNav />
      <HrmExitDesk employees={employees} prefillEmployeeId={prefillEmployeeId} />
    </div>
  );
}

export default function HrmExitPage() {
  return (
    <Suspense fallback={<MfgLoadingPanel label="Loading exit desk…" />}>
      <HrmExitPageInner />
    </Suspense>
  );
}
