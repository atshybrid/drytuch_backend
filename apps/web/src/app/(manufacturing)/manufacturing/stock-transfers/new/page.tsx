'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { StockTransferForm } from '@/features/manufacturing/stock-transfer/stock-transfer-form';
import { MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';
import { icPoPlantDeskHref } from '@/features/manufacturing/ic-po-plant-workflow';

/** Cross-GST child POs use bill + gate only — never manual stock transfer. */
function NewStockTransferGate() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const icPoId = searchParams.get('icPoId')?.trim();

  useEffect(() => {
    if (icPoId) {
      router.replace(icPoPlantDeskHref({ id: icPoId }));
    }
  }, [icPoId, router]);

  if (icPoId) {
    return <MfgLoadingPanel label="Child company orders use Bill to child + gate — opening fulfilment desk…" />;
  }

  return <StockTransferForm />;
}

export default function NewStockTransferPage() {
  return (
    <Suspense fallback={<MfgLoadingPanel label="Loading…" />}>
      <NewStockTransferGate />
    </Suspense>
  );
}
