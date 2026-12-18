'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { HrmSubNav } from '@/components/manufacturing/hrm-sub-nav';
import { MfgBtn, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { HrmIncentiveBranchList, HrmIncentiveFlowGuide } from '@/features/manufacturing/hrm/hrm-incentive-guide';

export default function HrmIncentivesHubPage() {
  return (
    <div className="space-y-6 max-w-3xl">
      <MfgPageHeader
        eyebrow="Pay"
        title="Outlet incentives"
        subtitle="Rules per shop · calculate from sales · pay with payroll"
        action={
          <Link href="/manufacturing/hrm/employees/new?workPlacement=TRADE_BRANCH&staffRole=SALES&roleCode=MFG_EMPLOYEE">
            <MfgBtn variant="secondary">Add biller</MfgBtn>
          </Link>
        }
      />
      <Suspense fallback={null}>
        <HrmSubNav />
      </Suspense>
      <HrmIncentiveFlowGuide />
      <HrmIncentiveBranchList />
      <p className="text-xs text-stone-500">
        After push to payroll, open{' '}
        <Link href="/manufacturing/hrm/payroll" className="underline text-emerald-800">
          Payroll
        </Link>{' '}
        to review net pay and mark paid.
      </p>
    </div>
  );
}
