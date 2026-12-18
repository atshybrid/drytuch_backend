'use client';

import { MobileRouteStub } from '../_components/mobile-route-stub';

export default function ManufacturingMobileExpensesPage() {
  return (
    <MobileRouteStub
      title="Expenses"
      subtitle="Spend tracking"
      description="Mobile expense entry is being migrated. Use the desktop expenses desk for now."
      desktopHref="/manufacturing/expenses"
    />
  );
}
