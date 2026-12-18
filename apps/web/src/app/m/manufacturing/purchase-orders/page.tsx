'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { PoMobileList } from '@/features/manufacturing/purchase-orders/po-mobile-list';

export default function ManufacturingMobilePurchaseOrdersPage() {
  return (
    <MobileShell title="Purchase orders" subtitle="Procurement">
      <PoMobileList />
    </MobileShell>
  );
}
