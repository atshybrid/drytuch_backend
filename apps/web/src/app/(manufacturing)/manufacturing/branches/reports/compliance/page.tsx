'use client';

import { useSearchParams } from 'next/navigation';
import { ComplianceOwnerReportDesk } from '@/features/manufacturing/reports/compliance-owner-report-desk';

export default function BranchComplianceReportsPage() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const initialTab =
    tabParam === 'ops' || tabParam === 'ops-logs' || tabParam === 'ops-schedule'
      ? (tabParam === 'ops' ? 'ops-logs' : (tabParam as 'ops-logs' | 'ops-schedule'))
      : tabParam === 'odometer'
        ? 'odometer'
        : tabParam === 'summary'
          ? 'summary'
          : undefined;

  return <ComplianceOwnerReportDesk initialTab={initialTab} />;
}
