'use client';

import { MobileRouteStub } from '../_components/mobile-route-stub';

export default function ManufacturingMobileGatePage() {
  return (
    <MobileRouteStub
      title="Gate pass"
      subtitle="Scan & verify"
      description="Mobile gate scanning is being migrated. Use the desktop gate pass desk for now."
      desktopHref="/manufacturing/gate"
    />
  );
}
