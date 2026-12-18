'use client';

import { MobileRouteStub } from '../_components/mobile-route-stub';

export default function ManufacturingMobileProductsPage() {
  return (
    <MobileRouteStub
      title="Products"
      subtitle="Catalog"
      description="Mobile product catalog is being migrated. Use the desktop products desk for now."
      desktopHref="/manufacturing/products"
    />
  );
}
