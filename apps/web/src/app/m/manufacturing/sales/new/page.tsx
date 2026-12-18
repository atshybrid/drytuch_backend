'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { SalesMobileForm } from '@/features/manufacturing/sales/sales-mobile-form';

export default function ManufacturingMobileNewSalePage() {
  return (
    <MobileShell title="New sale" subtitle="Step-by-step invoice" backHref="/m/manufacturing/sales">
      <SalesMobileForm basePath="/m/manufacturing" />
    </MobileShell>
  );
}
