'use client';

import { BranchSaleReturnsDesk } from '@/features/manufacturing/branches/branch-sale-returns-desk';
import { MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';

export default function BranchSaleReturnsHqPage() {
  return (
    <div className="space-y-6 p-4 md:p-6 max-w-4xl">
      <MfgPageHeader
        title="Sale returns (refunds)"
        subtitle="Primary GST outlets — approve customer refunds (stock + cash book). Child company outlets use Trade → Child desk."
      />
      <BranchSaleReturnsDesk variant="factory-hq" />
    </div>
  );
}
