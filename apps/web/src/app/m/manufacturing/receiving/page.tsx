'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { ReceivingMobileHome } from '@/features/manufacturing/receiving/receiving-mobile-home';

export default function ManufacturingMobileReceivingPage() {
  return (
    <MobileShell title="Receiving" subtitle="GRN & inbound">
      <ReceivingMobileHome />
    </MobileShell>
  );
}
