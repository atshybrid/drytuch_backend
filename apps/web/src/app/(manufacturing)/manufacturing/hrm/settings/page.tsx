'use client';

import { Suspense } from 'react';
import { HrmSubNav } from '@/components/manufacturing/hrm-sub-nav';
import { MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { mfgCanManageHrm } from '@/lib/mfg-permissions';
import {
  HrmBranchAttendanceOverview,
  HrmCompanyShiftsPanel,
  HrmPlantGeoPanel,
} from '@/features/manufacturing/hrm/hrm-settings-panels';
import { HrmFieldShopsPanel } from '@/features/manufacturing/hrm/hrm-field-shops-panel';
import { HrmTeamSetupPanel } from '@/features/manufacturing/hrm/hrm-team-setup-panel';
import { HrmIdCardSettingsPanel } from '@/features/manufacturing/hrm/hrm-id-card-settings-panel';
import { HrmPayCycleSettingsPanel } from '@/features/manufacturing/hrm/hrm-pay-cycle-settings-panel';

export default function HrmSettingsPage() {
  const canManage = mfgCanManageHrm();

  return (
    <div className="space-y-6 max-w-6xl">
      <MfgPageHeader
        eyebrow="People"
        title="HR settings"
        subtitle="Shifts, outlet GPS, face attendance & work hours — in one place"
      />
      <Suspense fallback={null}>
        <HrmSubNav />
      </Suspense>

      <div className="rounded-xl border border-sky-100 bg-sky-50/60 px-4 py-3 text-sm text-stone-700">
        <strong>Easy order:</strong> (1) Add company shifts here → (2) Set each outlet GPS & face below → (3) Add
        employees and pick company + outlet → (4) Month-end incentives on{' '}
        <a href="/manufacturing/hrm/incentives" className="text-emerald-800 font-semibold underline">
          Incentives
        </a>
        .
      </div>

      <HrmIdCardSettingsPanel canManage={canManage} />
      <HrmPayCycleSettingsPanel canManage={canManage} />
      <HrmTeamSetupPanel canManage={canManage} />
      <HrmCompanyShiftsPanel canManage={canManage} />
      <HrmBranchAttendanceOverview />
      <HrmFieldShopsPanel canManage={canManage} />
      <HrmPlantGeoPanel canManage={canManage} />
    </div>
  );
}
