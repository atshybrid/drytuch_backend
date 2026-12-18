'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { MobileShell } from '@/components/mobile/MobileShell';
import { BranchSaleForm } from '@/features/manufacturing/branches/branch-sale-form';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MfgPageLoader } from '@/components/manufacturing/manufacturing-ui';

export default function MobileBranchSalePage() {
  const { id } = useParams<{ id: string }>();

  const q = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const branch = q.data?.branch as Record<string, unknown> | undefined;
  const warehouseId = String(branch?.warehouseId ?? (branch?.warehouse as { id?: string } | null)?.id ?? '');

  if (q.isLoading) {
    return (
      <MobileShell title="Branch sale" backHref="/m/manufacturing/branches">
        <MfgPageLoader label="Loading…" />
      </MobileShell>
    );
  }

  if (!branch || !warehouseId) {
    return (
      <MobileShell title="Branch sale" backHref="/m/manufacturing/branches">
        <p className="p-4 text-sm text-stone-500">Branch not found.</p>
      </MobileShell>
    );
  }

  return (
    <MobileShell
      title={String(branch.name)}
      subtitle="Counter sale"
      backHref="/m/manufacturing/branches"
    >
      <div className="p-4 space-y-3">
        <div className="flex justify-center gap-4 text-sm">
          <a href={`/m/manufacturing/branches/${id}/audits`} className="text-emerald-800 underline">
            Stock audits
          </a>
          {branch.branchType === 'MOVING' ? (
            <a href={`/m/manufacturing/branches/${id}/day-close`} className="text-emerald-800 underline">
              Day close
            </a>
          ) : null}
        </div>
        <BranchSaleForm
          branchId={id}
          warehouseId={warehouseId}
          branchName={String(branch.name)}
          forceMobile
        />
      </div>
    </MobileShell>
  );
}
