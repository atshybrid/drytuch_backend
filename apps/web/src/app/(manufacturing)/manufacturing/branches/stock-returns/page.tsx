'use client';

import { BranchStockReturnsDesk } from '@/features/manufacturing/branches/branch-stock-returns-desk';
import { MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';

export default function BranchStockReturnsPage() {
  return (
    <div className="space-y-6 p-4 md:p-6 max-w-4xl">
      <MfgPageHeader
        title="Branch stock returns"
        subtitle="Primary GST outlets — approve outlet → depot returns (manufacturing admin)."
      />
      <BranchStockReturnsDesk variant="factory-hq" />
    </div>
  );
}
