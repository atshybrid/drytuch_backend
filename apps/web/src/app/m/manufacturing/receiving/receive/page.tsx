'use client';

import { Suspense } from 'react';
import { MobileShell } from '@/components/mobile/MobileShell';
import { ReceivingMobileFlow } from '@/features/manufacturing/receiving/receiving-mobile-flow';
import { MfgPageLoader } from '@/components/manufacturing/manufacturing-ui';

export default function ManufacturingMobileReceivingFlowPage() {
  return (
    <MobileShell title="Receive GRN" subtitle="Weigh & submit" backHref="/m/manufacturing/receiving">
      <Suspense fallback={<MfgPageLoader label="Loading…" />}>
        <ReceivingMobileFlow />
      </Suspense>
    </MobileShell>
  );
}
