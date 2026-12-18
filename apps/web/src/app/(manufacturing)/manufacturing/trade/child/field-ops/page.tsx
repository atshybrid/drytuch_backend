'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gauge, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { MfgBtn, MfgCard, MfgLoadingPanel, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { formatInr } from '@/lib/utils';

export default function ChildFieldOpsPage() {
  const qc = useQueryClient();
  const { desk, loading: deskLoading } = useTradeDepotDesk();

  const opsQ = useQuery({
    queryKey: ['mfg-child-ops-monitor'],
    queryFn: () => manufacturingApi.tradeDepotDeskOpsMonitor(),
    enabled: Boolean(desk),
  });

  const reviewM = useMutation({
    mutationFn: (args: { logId: string; action: 'approve' | 'reject' }) =>
      manufacturingApi.tradeDepotDeskReviewOdometer(args.logId, { action: args.action }),
    onSuccess: async () => {
      toast.success('Odometer updated');
      await qc.invalidateQueries({ queryKey: ['mfg-child-ops-monitor'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (deskLoading && !desk) return <MfgLoadingPanel label="Loading…" />;

  const odometer = opsQ.data?.pendingOdometerLogs ?? [];
  const hygiene = opsQ.data?.recentHygieneLogs ?? [];

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        title="Field operations"
        subtitle="Vehicle odometer on branch transfers · outlet hygiene logs"
      />

      <MfgCard className="p-4 space-y-3">
        <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
          <Gauge size={16} /> Pending odometer readings
        </h2>
        {opsQ.isLoading ? (
          <p className="text-sm text-stone-600">Loading…</p>
        ) : odometer.length === 0 ? (
          <p className="text-sm text-stone-600">No readings waiting for approval.</p>
        ) : (
          <ul className="space-y-2">
            {odometer.map((log) => (
              <li
                key={log.id}
                className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 flex flex-wrap items-start justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-semibold text-stone-900">
                    {log.vehicle?.registrationNo ?? 'Vehicle'} · {Number(log.odometerKm)} km
                  </p>
                  <p className="text-xs text-stone-600">
                    {log.retailBranch?.name} ({log.retailBranch?.code}) · {String(log.logDate).slice(0, 10)} ·{' '}
                    {log.readingType} · {log.status}
                  </p>
                </div>
                <div className="flex gap-2">
                  <MfgBtn
                    size="sm"
                    disabled={reviewM.isPending}
                    onClick={() => reviewM.mutate({ logId: log.id, action: 'approve' })}
                  >
                    Approve
                  </MfgBtn>
                  <MfgBtn
                    size="sm"
                    variant="ghost"
                    disabled={reviewM.isPending}
                    onClick={() => reviewM.mutate({ logId: log.id, action: 'reject' })}
                  >
                    Reject
                  </MfgBtn>
                </div>
              </li>
            ))}
          </ul>
        )}
      </MfgCard>

      <MfgCard className="p-4 space-y-3">
        <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
          <Sparkles size={16} /> Recent hygiene logs
        </h2>
        {hygiene.length === 0 ? (
          <p className="text-sm text-stone-600">No hygiene entries yet from outlets.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {hygiene.map((h) => (
              <li key={h.id} className="border-b border-stone-100 pb-2">
                <p className="font-medium text-stone-900">
                  {h.catalogItem?.name ?? 'Hygiene'} — {h.retailBranch?.name}
                </p>
                <p className="text-xs text-stone-600">
                  {String(h.eventDate).slice(0, 10)}
                  {h.vendorName ? ` · ${h.vendorName}` : ''}
                  {h.amountInr != null ? ` · ${formatInr(h.amountInr)}` : ''}
                </p>
                {h.description ? <p className="text-xs text-stone-500 mt-0.5">{h.description}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </MfgCard>
    </div>
  );
}
