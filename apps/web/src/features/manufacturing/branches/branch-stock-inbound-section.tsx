'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, PackageCheck, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { MfgBtn, MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { BranchStockReceivePanel } from '@/features/manufacturing/branches/branch-stock-receive-form';

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-violet-100 text-violet-800',
  DISPATCHED: 'bg-sky-100 text-sky-800',
  RECEIVED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-rose-100 text-rose-800',
};

type StockRequestRow = Record<string, unknown> & {
  id: string;
  requestNo: string;
  status: string;
  stockTransferId?: string | null;
  lines?: Array<{ productName?: string; variantName?: string; quantity: number }>;
};

type TransferRow = {
  id: string;
  transferNo: string;
  status: string;
  toWarehouseId?: string;
  fromWarehouse?: { name?: string } | null;
  lines?: Array<{ productName?: string; variantName?: string; quantity?: number }>;
};

export function BranchStockInboundSection({
  branchId,
  warehouseId,
}: {
  branchId: string;
  warehouseId?: string | null;
}) {
  const qc = useQueryClient();

  const requestsQ = useQuery({
    queryKey: ['mfg-branch-stock-requests', branchId],
    queryFn: () => manufacturingApi.listBranchStockRequests({ branchId }),
  });

  const transfersQ = useQuery({
    queryKey: ['mfg-branch-inbound-transfers', warehouseId],
    enabled: Boolean(warehouseId),
    queryFn: () =>
      manufacturingApi.stockTransfers({
        warehouseId: warehouseId!,
        status: 'IN_TRANSIT',
      }),
  });

  const requests = (requestsQ.data?.requests ?? []) as StockRequestRow[];
  const openRequests = requests.filter((r) => !['RECEIVED', 'REJECTED'].includes(String(r.status)));
  const pendingReceive = requests.filter((r) => String(r.status) === 'DISPATCHED');

  const linkedTransferIds = useMemo(
    () =>
      new Set(
        requests
          .map((r) => (r.status === 'DISPATCHED' ? String(r.stockTransferId ?? '') : ''))
          .filter(Boolean),
      ),
    [requests],
  );

  const orphanInbound = useMemo(() => {
    const rows = (transfersQ.data?.transfers ?? []) as TransferRow[];
    return rows.filter(
      (t) =>
        String(t.status) === 'IN_TRANSIT' &&
        (!warehouseId || t.toWarehouseId === warehouseId) &&
        !linkedTransferIds.has(t.id),
    );
  }, [transfersQ.data, linkedTransferIds, warehouseId]);

  const receiveTransferM = useMutation({
    mutationFn: (transferId: string) => manufacturingApi.receiveStockTransfer(transferId),
    onSuccess: () => {
      toast.success('Transfer received into branch warehouse');
      qc.invalidateQueries({ queryKey: ['mfg-branch-stock', branchId] });
      qc.invalidateQueries({ queryKey: ['mfg-branch-inbound-transfers', warehouseId] });
      qc.invalidateQueries({ queryKey: ['mfg-stock-transfers'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Receive failed'),
  });

  if (requestsQ.isLoading) return null;

  const hasActivity = openRequests.length > 0 || orphanInbound.length > 0;

  if (!hasActivity) {
    return (
      <MfgCard className="p-4 border-dashed border-stone-200 bg-stone-50/50">
        <p className="text-sm text-stone-600">
          <strong className="font-medium text-stone-800">Stock in / out</strong> — Request from HQ shows as{' '}
          <span className="text-amber-800">Pending</span>. After HQ dispatches, confirm{' '}
          <span className="text-sky-800">Receive</span> here — then units appear in On hand below.
        </p>
      </MfgCard>
    );
  }

  return (
    <div className="space-y-4">
      {pendingReceive.length > 0 && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 flex flex-wrap items-center gap-3">
          <Truck size={20} className="text-sky-700 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-sky-900">
              {pendingReceive.length} HQ shipment(s) waiting for branch receive
            </p>
            <p className="text-xs text-sky-800/90">Confirm quantities below to add stock to this outlet.</p>
          </div>
        </div>
      )}

      <BranchStockReceivePanel branchId={branchId} requests={requests as never} />

      {orphanInbound.length > 0 && (
        <MfgCard className="p-4 space-y-3 border-indigo-100 bg-indigo-50/40">
          <div className="flex items-center gap-2">
            <PackageCheck size={18} className="text-indigo-700" />
            <h3 className="text-sm font-semibold text-stone-900">Factory transfer in transit (no request link)</h3>
          </div>
          <ul className="space-y-2">
            {orphanInbound.map((t) => {
              const lineCount = t.lines?.length ?? 0;
              const units = (t.lines ?? []).reduce((s, l) => s + Number(l.quantity ?? 0), 0);
              return (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold text-stone-900">{t.transferNo}</p>
                    <p className="text-xs text-stone-500">
                      From {t.fromWarehouse?.name ?? 'Factory'} · {lineCount} line(s) · {units} units
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/manufacturing/stock-transfers/${t.id}`}>
                      <MfgBtn size="sm" variant="secondary">Open</MfgBtn>
                    </Link>
                    <MfgBtn
                      size="sm"
                      disabled={receiveTransferM.isPending}
                      onClick={() => receiveTransferM.mutate(t.id)}
                    >
                      <CheckCircle2 size={14} className="mr-1" />
                      Receive all
                    </MfgBtn>
                  </div>
                </li>
              );
            })}
          </ul>
        </MfgCard>
      )}

      {openRequests.length > 0 && (
        <MfgCard className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Clock size={18} className="text-stone-500" />
            <h3 className="text-sm font-semibold text-stone-900">Your stock requests</h3>
          </div>
          <ul className="space-y-2">
            {openRequests.map((r) => {
              const status = String(r.status);
              const lines = r.lines ?? [];
              const units = lines.reduce((s, l) => s + Number(l.quantity ?? 0), 0);
              return (
                <li
                  key={String(r.id)}
                  className="rounded-lg border border-stone-100 bg-stone-50/80 px-3 py-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-semibold text-stone-900">{String(r.requestNo)}</p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {lines.length} item{lines.length !== 1 ? 's' : ''} · {units} units asked
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-0.5 text-2xs font-bold uppercase',
                        STATUS_STYLE[status] ?? 'bg-stone-100 text-stone-700',
                      )}
                    >
                      {status === 'DISPATCHED'
                        ? 'In transit — receive above'
                        : status === 'APPROVED'
                          ? 'Approved — awaiting dispatch'
                          : status}
                    </span>
                  </div>
                  {lines.length > 0 && (
                    <ul className="mt-2 text-xs text-stone-600 space-y-0.5">
                      {lines.slice(0, 4).map((l, i) => (
                        <li key={i} className="truncate">
                          {l.variantName ? `${l.productName} (${l.variantName})` : l.productName} × {l.quantity}
                        </li>
                      ))}
                      {lines.length > 4 ? <li className="text-stone-400">+{lines.length - 4} more</li> : null}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </MfgCard>
      )}
    </div>
  );
}
