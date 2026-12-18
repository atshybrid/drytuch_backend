'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';
import { isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';

/** Outlet / branch requests are child-company only. Plant uses Bill to child + Child orders (plant). */
function BranchStockRequestsRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const q = searchParams.toString();
    const suffix = q ? `?${q}` : '';
    if (isMfgLegalEntityScopeLocked()) {
      router.replace(`/manufacturing/trade/child/branches${suffix}`);
    } else {
      router.replace(`/manufacturing/trade/internal-orders${suffix}`);
    }
  }, [router, searchParams]);

  return <MfgLoadingPanel label="Redirecting…" />;
}

export default function BranchStockRequestsPage() {
  return (
    <Suspense fallback={<MfgLoadingPanel label="Loading…" />}>
      <BranchStockRequestsRedirect />
    </Suspense>
  );
}
