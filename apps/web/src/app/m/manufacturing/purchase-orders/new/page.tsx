'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { PoMobileForm } from '@/features/manufacturing/purchase-orders/po-mobile-form';

export default function ManufacturingMobilePurchaseOrderNewPage() {
  return (
    <MobileShell title="New PO" subtitle="Step-by-step purchase order" backHref="/m/manufacturing/purchase-orders">
      <PoMobileForm />
    </MobileShell>
  );
}
