'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { DiscountReportDesk } from '@/features/manufacturing/reports/discount-report-desk';

export default function BranchDiscountReportPage() {
  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches-discount-report'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const employeesQ = useQuery({
    queryKey: ['mfg-employees-discount-report'],
    queryFn: () => manufacturingApi.employees(true),
  });

  const branches =
    (branchesQ.data as { branches?: { id: string; name: string; code?: string }[] })?.branches ?? [];
  const employees =
    (employeesQ.data?.employees as { id: string; fullName: string; employeeCode?: string }[]) ?? [];

  return (
    <div className="space-y-4 pb-10">
      <Link
        href="/manufacturing/branches/reports"
        className="inline-flex items-center gap-2 text-sm font-semibold text-stone-600 hover:text-emerald-900"
      >
        <ArrowLeft className="h-4 w-4" /> Sales reports
      </Link>
      <DiscountReportDesk branchOptions={branches} employeeOptions={employees} />
    </div>
  );
}
