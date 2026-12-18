'use client';

import { MobileRouteStub } from '../_components/mobile-route-stub';

export default function ManufacturingMobileQualityPage() {
  return (
    <MobileRouteStub
      title="QC"
      subtitle="Quality release"
      description="Mobile QC screens are being migrated. Use the desktop quality desk for now."
      desktopHref="/manufacturing/quality"
    />
  );
}
