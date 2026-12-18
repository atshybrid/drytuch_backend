'use client';

import { useParams } from 'next/navigation';
import { MobileShell } from '@/components/mobile/MobileShell';
import { BranchStockRequestForm } from '@/features/manufacturing/branches/branch-stock-request-form';

export default function MobileBranchStockRequestPage() {
  const { id } = useParams<{ id: string }>();

  return (
    <MobileShell title="Request stock" backHref={`/m/manufacturing/branches/${id}`}>
      <BranchStockRequestForm branchId={id} />
    </MobileShell>
  );
}
