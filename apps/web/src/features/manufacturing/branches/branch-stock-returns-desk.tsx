'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn, MfgCard } from '@/components/manufacturing/manufacturing-ui';

export type BranchStockReturnsDeskVariant = 'factory-hq' | 'child-depot';

type ReturnRow = {
  id: string;
  returnNo: string;
  status: string;
  branchName?: string;
  branchCode?: string;
  lines?: Array<{ productName?: string; quantity: number }>;
  notes?: string | null;
  valuationTotal?: number | null;
};

export function BranchStockReturnsDesk({ variant }: { variant: BranchStockReturnsDeskVariant }) {
  const isChildDepot = variant === 'child-depot';
  const qc = useQueryClient();
  const [status, setStatus] = useState('PENDING');

  const q = useQuery({
    queryKey: ['mfg-branch-stock-returns', variant, status],
    queryFn: () =>
      isChildDepot
        ? manufacturingApi.tradeDepotDeskBranchStockReturns(status)
        : manufacturingApi.listBranchStockReturns({ status }),
  });

  const approveM = useMutation({
    mutationFn: (id: string) =>
      isChildDepot
        ? manufacturingApi.tradeDepotDeskApproveBranchStockReturn(id)
        : manufacturingApi.approveBranchStockReturn(id),
    onSuccess: () => {
      toast.success('Return approved — transfer dispatched to depot');
      qc.invalidateQueries({ queryKey: ['mfg-branch-stock-returns'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approve failed'),
  });

  const rejectM = useMutation({
    mutationFn: (id: string) =>
      isChildDepot
        ? manufacturingApi.tradeDepotDeskRejectBranchStockReturn(id, 'Rejected by admin')
        : manufacturingApi.rejectBranchStockReturn(id, 'Rejected by admin'),
    onSuccess: () => {
      toast.success('Return rejected');
      qc.invalidateQueries({ queryKey: ['mfg-branch-stock-returns'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reject failed'),
  });

  const rows = (q.data?.returns ?? []) as ReturnRow[];

  return (
    <div className="space-y-4">
      <p className="text-sm text-stone-600 max-w-2xl">
        Branch outlet returns to company depot. Stock leaves the outlet on approve (dispatch); depot books
        value on receive.{' '}
        {isChildDepot
          ? 'Child company admin approves outlet returns here.'
          : 'Manufacturing admin (factory owner) approves primary-company outlet returns.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {['PENDING', 'DISPATCHED', 'RECEIVED', 'REJECTED'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              status === s ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            {s}
          </button>
        ))}
      </div>
      {!rows.length ? (
        <MfgCard className="p-6 text-sm text-stone-500">No {status.toLowerCase()} returns.</MfgCard>
      ) : (
        rows.map((r) => {
          const qty = (r.lines ?? []).reduce((s, l) => s + Number(l.quantity ?? 0), 0);
          return (
            <MfgCard key={r.id} className="p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-stone-900">{r.returnNo}</p>
                  <p className="text-sm text-stone-600">
                    {r.branchName ?? r.branchCode} · {(r.lines ?? []).length} SKU · {qty} pcs
                    {r.valuationTotal != null ? ` · ₹${r.valuationTotal.toLocaleString('en-IN')}` : ''}
                  </p>
                </div>
                <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold">{r.status}</span>
              </div>
              {r.notes ? <p className="text-sm text-stone-500">{r.notes}</p> : null}
              {r.status === 'PENDING' ? (
                <div className="flex gap-2 pt-2">
                  <MfgBtn
                    size="sm"
                    onClick={() => approveM.mutate(r.id)}
                    disabled={approveM.isPending}
                  >
                    Approve & dispatch
                  </MfgBtn>
                  <MfgBtn
                    size="sm"
                    variant="outline"
                    onClick={() => rejectM.mutate(r.id)}
                    disabled={rejectM.isPending}
                  >
                    Reject
                  </MfgBtn>
                </div>
              ) : null}
            </MfgCard>
          );
        })
      )}
    </div>
  );
}
