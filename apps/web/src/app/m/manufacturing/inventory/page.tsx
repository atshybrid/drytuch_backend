'use client';

import { MobileRouteStub } from '../_components/mobile-route-stub';

export default function ManufacturingMobileInventoryPage() {
  return (
    <MobileRouteStub
      title="Stock"
      subtitle="Inventory ledger"
      description="Mobile stock views are being migrated. Use the desktop stock ledger for now."
      desktopHref="/manufacturing/inventory"
    />
  );
}
