'use client';

import { MobileRouteStub } from '../_components/mobile-route-stub';

export default function ManufacturingMobileProductionPage() {
  return (
    <MobileRouteStub
      title="Production"
      subtitle="Shop floor"
      description="Mobile production screens are being migrated. Use the desktop production desk for now."
      desktopHref="/manufacturing/tanks"
    />
  );
}
