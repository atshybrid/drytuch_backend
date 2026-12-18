'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use } from 'react';
import { toast } from 'sonner';
import { MfgLoadingPanel, MfgPageHeader, MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { manufacturingApi } from '@/lib/api/manufacturing';

export default function BranchFleetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: branchId } = use(params);
  const qc = useQueryClient();

  const branchQ = useQuery({
    queryKey: ['mfg-retail-branch', branchId],
    queryFn: () => manufacturingApi.getRetailBranch(branchId),
  });
  const branch = (branchQ.data as { branch?: { name?: string; code?: string } })?.branch;

  const dashQ = useQuery({
    queryKey: ['mfg-fleet-dash', branchId],
    queryFn: () => manufacturingApi.fleetDashboard(branchId),
  });
  const dash = dashQ.data as {
    vehicles?: Array<Record<string, unknown>>;
    pendingReview?: number;
  };

  const allVehiclesQ = useQuery({
    queryKey: ['mfg-fleet-vehicles-all'],
    queryFn: () => manufacturingApi.fleetListVehicles(),
  });
  const allVehicles =
    (allVehiclesQ.data as { vehicles?: Array<{ id: string; registrationNo: string }> })?.vehicles ?? [];

  const linkM = useMutation({
    mutationFn: (vehicleId: string) =>
      manufacturingApi.fleetUpdateVehicle(vehicleId, {
        primaryRetailBranchId: branchId,
        retailBranchIds: [branchId],
      }),
    onSuccess: () => {
      toast.success('Vehicle linked to this outlet');
      qc.invalidateQueries({ queryKey: ['mfg-fleet-dash', branchId] });
      qc.invalidateQueries({ queryKey: ['mfg-fleet-vehicles'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (branchQ.isLoading) return <MfgLoadingPanel label="Loading…" />;

  return (
    <div className="space-y-6">
      <MfgPageHeader
        title={`Fleet — ${branch?.name ?? 'Outlet'}`}
        subtitle="Today’s start/end readings · assign company vehicles"
        breadcrumb={[
          { label: 'Branches', href: '/manufacturing/branches' },
          { label: branch?.name ?? 'Outlet', href: `/manufacturing/branches/${branchId}` },
          { label: 'Vehicles' },
        ]}
      />

      {dash?.pendingReview ? (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {dash.pendingReview} reading(s) need admin review (flagged).
        </p>
      ) : null}

      <MfgCard>
        <h2 className="font-bold mb-3">Today</h2>
        <ul className="space-y-2 text-sm">
          {(dash?.vehicles ?? []).map((v) => (
            <li key={String(v.id)} className="flex justify-between border-b py-2">
              <span className="font-medium">{String(v.registrationNo)}</span>
              <span className="text-stone-600">
                {v.needsStart ? 'Needs start' : v.needsEnd ? 'Needs end' : v.kmToday != null ? `${v.kmToday} km` : 'OK'}
              </span>
            </li>
          ))}
          {!dash?.vehicles?.length ? <li className="text-stone-500">No vehicles linked — assign below.</li> : null}
        </ul>
      </MfgCard>

      <MfgCard>
        <h2 className="font-bold mb-3">Link existing vehicle</h2>
        <ul className="space-y-2">
          {allVehicles
            .filter((v) => !(dash?.vehicles ?? []).some((d) => d.id === v.id))
            .map((v) => (
              <li key={v.id} className="flex justify-between items-center">
                <span className="font-mono text-sm">{v.registrationNo}</span>
                <button
                  type="button"
                  className="text-sm font-semibold text-emerald-800"
                  onClick={() => linkM.mutate(v.id)}
                >
                  Assign here
                </button>
              </li>
            ))}
        </ul>
        <p className="text-xs text-stone-500 mt-4">
          Or add new vehicles on{' '}
          <Link href="/manufacturing/fleet" className="underline">Fleet admin</Link>.
        </p>
      </MfgCard>
    </div>
  );
}
