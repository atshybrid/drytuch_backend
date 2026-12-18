'use client';

import Link from 'next/link';
import { Suspense, useEffect } from 'react';
import { HrmSubNav } from '@/components/manufacturing/hrm-sub-nav';
import { MfgBtn, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { getManufacturingToken } from '@/lib/api/manufacturing';
import { mfgCanManageHrm, mfgCanReviewFaceEnrollment, syncMfgPermissionsFromToken } from '@/lib/mfg-permissions';
import { WebTableSkeleton } from '@/components/web/WebTableSkeleton';
import { AttendanceFaceApprovalsPanel } from '../attendance/attendance-face-approvals-panel';
import { PeopleSetupEmpty } from './people-setup-empty';
import { EmployeeWebTable } from './employee-web-table';
import { PeopleDesignationMatrix } from './people-designation-matrix';
import { HrmPageBackdrop } from '../hrm/hrm-glass-ui';
import { useEmployees } from './queries/use-employees';

export function EmployeeWebPage() {
  const canManage = mfgCanManageHrm();
  const canReviewFace = mfgCanReviewFaceEnrollment();
  const empQ = useEmployees({ status: 'all' });
  const totalEmployees = empQ.employees.length;
  const listBootstrapping = empQ.isLoading && totalEmployees === 0;

  useEffect(() => {
    syncMfgPermissionsFromToken(getManufacturingToken());
  }, []);

  return (
    <div className="relative space-y-6 pb-8">
      <HrmPageBackdrop />
      <MfgPageHeader
        eyebrow="People"
        title="HR & workforce"
        subtitle="Command desk · filters, Face ID, ID cards, payroll view"
        action={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Link
                href="/manufacturing/hrm/employees/new?branchManager=1&workPlacement=TRADE_BRANCH&roleCode=MFG_BRANCH_MANAGER&staffRole=MANAGER"
              >
                <MfgBtn variant="secondary">Add branch manager</MfgBtn>
              </Link>
              <Link
                href="/manufacturing/hrm/employees/new?workPlacement=TRADE_BRANCH&staffRole=SALES&roleCode=MFG_EMPLOYEE"
              >
                <MfgBtn variant="secondary">Add counter / sales</MfgBtn>
              </Link>
              <Link href="/manufacturing/hrm/settings">
                <MfgBtn variant="secondary">HR settings</MfgBtn>
              </Link>
              <Link href="/manufacturing/hrm/employees/new">
                <MfgBtn>Add employee</MfgBtn>
              </Link>
            </div>
          ) : null
        }
      />
      <Suspense fallback={<div className="h-10" />}>
        <HrmSubNav />
      </Suspense>
      {totalEmployees === 0 && !listBootstrapping && !empQ.isError ? <PeopleSetupEmpty /> : null}
      {totalEmployees > 0 ? <PeopleDesignationMatrix /> : null}
      {canReviewFace ? <AttendanceFaceApprovalsPanel /> : null}
      <div className="min-w-0 w-full">
        <Suspense fallback={<WebTableSkeleton cols={10} />}>
          <EmployeeWebTable />
        </Suspense>
      </div>
    </div>
  );
}
