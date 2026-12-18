'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgCard } from '@/components/manufacturing/manufacturing-ui';

export type BranchSaleReturnsDeskVariant = 'factory-hq' | 'child-depot';

type ReturnRow = {
  id: string;
  returnNo: string;
  status: string;
  refundTotal: number;
  billNo?: string;
  customerName?: string;
  branchName?: string;
  branchCode?: string;
  reason?: string;
};

export function BranchSaleReturnsDesk({ variant }: { variant: BranchSaleReturnsDeskVariant }) {
  const isChildDepot = variant === 'child-depot';
  const qc = useQueryClient();
  const [status, setStatus] = useState('PENDING_REFUND');

  const q = useQuery({
    queryKey: ['mfg-branch-sale-returns', variant, status],
    queryFn: () =>
      isChildDepot
        ? manufacturingApi.tradeDepotDeskBranchSaleReturns(status)
        : manufacturingApi.listManufacturingHqSaleReturns(status),
  });

  const approveM = useMutation({
    mutationFn: ({ returnId, refundMode }: { returnId: string; refundMode: string }) =>
      isChildDepot
        ? manufacturingApi.tradeDepotDeskApproveBranchSaleReturn(returnId, { refundMode })
        : manufacturingApi.approveManufacturingHqSaleReturn(returnId, { refundMode }),
    onSuccess: () => {
      toast.success('Refund approved — stock restored and cash book updated');
      qc.invalidateQueries({ queryKey: ['mfg-branch-sale-returns'] });
      qc.invalidateQueries({ queryKey: ['mfg-sale-returns'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approve failed'),
  });

  const rejectM = useMutation({
    mutationFn: (returnId: string) =>
      isChildDepot
        ? manufacturingApi.tradeDepotDeskRejectBranchSaleReturn(returnId, 'Rejected by admin')
        : manufacturingApi.rejectManufacturingHqSaleReturn(returnId, 'Rejected by admin'),
    onSuccess: () => {
      toast.success('Return rejected');
      qc.invalidateQueries({ queryKey: ['mfg-branch-sale-returns'] });
      qc.invalidateQueries({ queryKey: ['mfg-sale-returns'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reject failed'),
  });

  const rows = (q.data?.returns ?? []) as ReturnRow[];

  return (
    <div className="space-y-4">
      <p className="text-sm text-stone-600 max-w-2xl">
        Customer sale returns — on approve, outlet stock is increased and the branch cash book posts money OUT
        (cash / UPI refund).{' '}
        {isChildDepot
          ? 'Child company admin approves refunds for child GST outlets here.'
          : 'Manufacturing admin approves refunds for primary-company outlets only.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {['PENDING_REFUND', 'REFUNDED', 'REJECTED'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              status === s ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            {s === 'PENDING_REFUND' ? 'Pending' : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {!rows.length ? (
        <MfgCard className="p-6 text-center text-stone-500">No sale returns in this status.</MfgCard>
      ) : (
        rows.map((r) => (
          <MfgCard key={r.id} className="p-4 space-y-3">
            <div className="flex justify-between gap-2">
              <div>
                <p className="font-bold text-stone-900">{r.returnNo}</p>
                <p className="text-sm text-stone-600">
                  {r.branchName ? `${r.branchName} · ` : ''}
                  Bill {r.billNo ?? '—'} · {r.customerName ?? 'Walk-in'}
                </p>
                {r.reason ? <p className="text-xs text-stone-500 mt-1">{r.reason}</p> : null}
              </div>
              <p className="text-lg font-bold text-emerald-800">{formatInr(r.refundTotal)}</p>
            </div>
            {status === 'PENDING_REFUND' ? (
              <div className="flex flex-wrap gap-2">
                <MfgBtn
                  size="sm"
                  disabled={approveM.isPending}
                  onClick={() => approveM.mutate({ returnId: r.id, refundMode: 'CASH' })}
                >
                  Refund cash
                </MfgBtn>
                <MfgBtn
                  size="sm"
                  variant="secondary"
                  disabled={approveM.isPending}
                  onClick={() => approveM.mutate({ returnId: r.id, refundMode: 'UPI' })}
                >
                  Refund UPI
                </MfgBtn>
                <MfgBtn size="sm" variant="ghost" onClick={() => rejectM.mutate(r.id)}>
                  Reject
                </MfgBtn>
              </div>
            ) : null}
          </MfgCard>
        ))
      )}
    </div>
  );
}
