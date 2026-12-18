'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { MfgDashboardMobile } from '@/features/manufacturing/dashboard/mfg-dashboard-mobile';

export default function ManufacturingMobileHomePage() {
  return (
    <MobileShell>
      <MfgDashboardMobile />
    </MobileShell>
  );
}
