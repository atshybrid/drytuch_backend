'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { LedgerMobilePage } from '@/features/manufacturing/ledger/ledger-mobile-page';

export default function ManufacturingMobileLedgerPage() {
  return (
    <MobileShell title="Ledger" subtitle="Partner balances" backHref="/m/manufacturing">
      <LedgerMobilePage />
    </MobileShell>
  );
}
