'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';
import { BranchSaleForm } from '@/features/manufacturing/branches/branch-sale-form';

export default function BranchSalePage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const branch = q.data?.branch as Record<string, unknown> | undefined;

  if (q.isLoading) return <MfgLoadingPanel label="Loading…" />;
  if (!branch) return <p className="text-stone-500">Branch not found</p>;

  return (
    <BranchSaleForm
      branchId={id}
      warehouseId={String(branch.warehouseId)}
      branchName={String(branch.name)}
    />
  );
}
