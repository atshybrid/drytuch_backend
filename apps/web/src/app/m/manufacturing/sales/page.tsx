'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { SalesMobileList } from '@/features/manufacturing/sales/sales-mobile-list';

export default function ManufacturingMobileSalesPage() {
  return (
    <MobileShell>
      <div className="mb-4">
        <h1 className="text-lg font-bold text-stone-900">Sales</h1>
        <p className="text-sm text-stone-500">Supply bills & collections</p>
      </div>
      <SalesMobileList basePath="/m/manufacturing" />
    </MobileShell>
  );
}
