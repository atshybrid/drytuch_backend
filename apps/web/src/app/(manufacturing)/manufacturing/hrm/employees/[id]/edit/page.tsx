'use client';

import Link from 'next/link';
import { Suspense, use } from 'react';
import { HrmSubNav } from '@/components/manufacturing/hrm-sub-nav';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { EmployeeWebForm } from '@/features/manufacturing/employees/employee-web-form';
import { EmployeeExitPanel } from '@/features/manufacturing/employees/employee-exit-panel';
import { EmployeeIdCardButton } from '@/features/manufacturing/employees/employee-id-card-button';
import { MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';
import { HrmPageBackdrop } from '@/features/manufacturing/hrm/hrm-glass-ui';
import { formatInr } from '@/lib/utils';

export default function EditEmployeeWebPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const detailQ = useQuery({
    queryKey: ['mfg-employee', id],
    queryFn: () => manufacturingApi.getEmployee(id),
    placeholderData: (prev) => prev,
  });

  const employee = (detailQ.data as { employee?: Record<string, unknown> })?.employee;

  if (detailQ.isPending && !employee) return <MfgLoadingPanel label="Loading employee…" />;
  if (!employee && detailQ.isError) return <p className="text-sm text-stone-500">Employee not found.</p>;
  if (!employee) return <MfgLoadingPanel label="Loading employee…" />;

  const primaryBranch = (employee.primaryRetailBranch as { id?: string; name?: string } | null | undefined);
  const monthly = employee.monthlySalary != null ? Number(employee.monthlySalary) : null;

  return (
    <div className="relative pb-10">
      <HrmPageBackdrop />
      <Suspense fallback={null}>
        <HrmSubNav />
      </Suspense>
      <div className="mb-4 mt-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/manufacturing/hrm/employees"
          className="inline-flex items-center gap-2 text-sm font-semibold text-stone-600 hover:text-emerald-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to People
        </Link>
        <EmployeeIdCardButton
          variant="button"
          employeeId={id}
          employeeName={String(employee.fullName ?? 'Employee')}
          retailBranchId={primaryBranch?.id}
        />
      </div>
      <EmployeeExitPanel
        employeeId={id}
        fullName={String(employee.fullName ?? 'Employee')}
        isActive={employee.isActive as boolean | undefined}
        resignedAt={employee.resignedAt as string | null | undefined}
        lastWorkingDate={employee.lastWorkingDate as string | null | undefined}
      />
      <EmployeeWebForm
        mode="edit"
        employeeId={id}
        initial={employee}
        cancelHref="/manufacturing/hrm/employees"
        successHref="/manufacturing/hrm/employees"
        profileSummary={{
          outletName: primaryBranch?.name,
          ctcLabel: monthly != null ? formatInr(monthly) : undefined,
        }}
      />
    </div>
  );
}
