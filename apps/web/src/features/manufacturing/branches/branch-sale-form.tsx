'use client';

import { useBranchSale } from '@/features/manufacturing/branches/use-branch-sale';
import { BranchSaleMobile } from '@/features/manufacturing/branches/branch-sale-mobile';
import { BranchSaleDesktop } from '@/features/manufacturing/branches/branch-sale-desktop';
import { BranchUpiCollectDialog } from '@/features/manufacturing/branches/branch-upi-collect-dialog';
import { useMobileViewport } from '@/lib/use-mobile-viewport';

export function BranchSaleForm({
  branchId,
  warehouseId,
  branchName,
  forceMobile,
}: {
  branchId: string;
  warehouseId: string;
  branchName: string;
  /** Set on /m/ routes */
  forceMobile?: boolean;
}) {
  const mobileLayout = forceMobile ?? useMobileViewport();
  const sale = useBranchSale({ branchId, warehouseId, branchName });

  const customerMobile =
    typeof sale.customer.mobile === 'string'
      ? sale.customer.mobile.replace(/\D/g, '').slice(-10)
      : undefined;

  const shell = mobileLayout ? (
    <BranchSaleMobile sale={sale} />
  ) : (
    <BranchSaleDesktop sale={sale} />
  );

  return (
    <>
      {shell}
      <BranchUpiCollectDialog
        open={sale.upiCollectOpen}
        onClose={() => sale.setUpiCollectOpen(false)}
        retailBranchId={branchId}
        amountInr={sale.totals.grand}
        customerName={sale.customer.customerName}
        customerMobile={customerMobile}
        dynamicQrEnabled={sale.upiDynamicQrEnabled}
        razorpayCheckoutEnabled={sale.razorpayCheckoutEnabled}
        onCollected={sale.onUpiCollected}
      />
    </>
  );
}
