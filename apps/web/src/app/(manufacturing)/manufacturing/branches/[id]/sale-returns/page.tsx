'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgField, MfgInput, MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';

type ReturnRow = {
  id: string;
  returnNo: string;
  status: string;
  refundTotal: number;
  billNo?: string;
  customerName?: string;
  createdAt: string;
  reason?: string;
  requestedRefundMode?: string | null;
  notes?: string | null;
};

type BillPick = {
  id: string;
  billNo: string;
  customerName?: string;
  grandTotal: number;
  createdAt?: string;
};

export default function BranchSaleReturnsPage() {
  const { id: branchId } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [phone, setPhone] = useState('');
  const [billSearch, setBillSearch] = useState('');
  const [billHits, setBillHits] = useState<BillPick[]>([]);
  const [billSearchBusy, setBillSearchBusy] = useState(false);

  const q = useQuery({
    queryKey: ['mfg-sale-returns', branchId, 'PENDING_REFUND'],
    queryFn: async () => {
      const res = await manufacturingApi.listRetailSaleReturns(branchId, 'PENDING_REFUND');
      return (res.returns ?? []) as ReturnRow[];
    },
  });

  const approveM = useMutation({
    mutationFn: ({ returnId, refundMode }: { returnId: string; refundMode: string }) =>
      manufacturingApi.approveRetailSaleReturn(returnId, { refundMode }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-sale-returns', branchId] }),
  });

  const rejectM = useMutation({
    mutationFn: ({ returnId, reason }: { returnId: string; reason: string }) =>
      manufacturingApi.rejectRetailSaleReturn(returnId, reason),
    onSuccess: () => {
      setRejectId(null);
      setRejectReason('');
      qc.invalidateQueries({ queryKey: ['mfg-sale-returns', branchId] });
    },
  });

  if (q.isLoading) return <MfgLoadingPanel label="Loading returns…" />;

  const rows = q.data ?? [];

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-900">Sale returns</h1>
          <p className="text-sm text-stone-600">
            Manager submits returns from mobile; accounts / owner approves here. Child GST outlets: company admin also approves from{' '}
            <Link href="/manufacturing/trade/child/branches" className="font-semibold text-emerald-800 underline">
              Trade → Child desk → Sale returns
            </Link>
            . Primary outlets: factory admin uses{' '}
            <Link href="/manufacturing/branches/sale-returns" className="font-semibold text-emerald-800 underline">
              Manufacturing → Sale returns
            </Link>
            .
          </p>
        </div>
        <Link href={`/manufacturing/branches/${branchId}/sale`} className="text-sm font-semibold text-emerald-800">
          ← Counter sale
        </Link>
      </div>

      <MfgCard className="p-4 space-y-3">
        <p className="font-semibold text-stone-900">Find invoice (web)</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <MfgField label="Customer phone">
            <MfgInput value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
          </MfgField>
          <MfgField label="Invoice number">
            <MfgInput value={billSearch} onChange={(e) => setBillSearch(e.target.value)} />
          </MfgField>
        </div>
        <MfgBtn
          size="sm"
          disabled={billSearchBusy}
          onClick={() => {
            void (async () => {
              setBillSearchBusy(true);
              try {
                const res = await manufacturingApi.searchRetailBillsForReturn(branchId, {
                  phone: phone.replace(/\D/g, '').length >= 4 ? phone : undefined,
                  billNo: billSearch.trim().length >= 2 ? billSearch.trim() : undefined,
                });
                setBillHits((res.bills ?? []) as BillPick[]);
              } finally {
                setBillSearchBusy(false);
              }
            })();
          }}
        >
          Search bills
        </MfgBtn>
        {billHits.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {billHits.map((b) => (
              <div key={b.id} className="rounded-xl border border-stone-200 p-3 bg-stone-50/80">
                <p className="font-bold text-stone-900">{b.billNo}</p>
                <p className="text-sm text-stone-600">{b.customerName ?? 'Walk-in'}</p>
                <p className="text-emerald-800 font-bold mt-1">{formatInr(b.grandTotal)}</p>
                <p className="text-2xs text-stone-500 mt-2">
                  Open mobile → Sales → New sale return → search this bill to enter return qty.
                </p>
              </div>
            ))}
          </div>
        ) : null}
        <p className="text-xs text-stone-500">
          On mobile, use Sales → New sale return for the full return + refund mode flow.
        </p>
      </MfgCard>

      {!rows.length ? (
        <MfgCard className="p-6 text-center text-stone-500">No pending return requests.</MfgCard>
      ) : (
        rows.map((r) => (
          <MfgCard key={r.id} className="p-4 space-y-3">
            <div className="flex justify-between gap-2">
              <div>
                <p className="font-bold text-stone-900">{r.returnNo}</p>
                <p className="text-sm text-stone-600">
                  Bill {r.billNo ?? '—'} · {r.customerName ?? 'Walk-in'}
                </p>
                {r.reason ? <p className="text-xs text-stone-500 mt-1">{r.reason}</p> : null}
                {r.requestedRefundMode || /Requested refund:/i.test(r.notes ?? '') ? (
                  <p className="text-xs text-amber-800 mt-1">
                    Requested:{' '}
                    {r.requestedRefundMode ??
                      /Requested refund:\s*(CASH|UPI|BANK)/i.exec(r.notes ?? '')?.[1] ??
                      '—'}
                  </p>
                ) : null}
              </div>
              <p className="text-lg font-bold text-emerald-800">{formatInr(r.refundTotal)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <MfgBtn
                size="sm"
                disabled={approveM.isPending}
                onClick={() =>
                  approveM.mutate({
                    returnId: r.id,
                    refundMode:
                      r.requestedRefundMode?.toUpperCase() === 'UPI' ? 'UPI' : 'CASH',
                  })
                }
              >
                Approve refund
              </MfgBtn>
              <MfgBtn
                size="sm"
                variant="secondary"
                disabled={approveM.isPending}
                onClick={() => approveM.mutate({ returnId: r.id, refundMode: 'CASH' })}
              >
                Cash
              </MfgBtn>
              <MfgBtn
                size="sm"
                variant="secondary"
                disabled={approveM.isPending}
                onClick={() => approveM.mutate({ returnId: r.id, refundMode: 'UPI' })}
              >
                UPI
              </MfgBtn>
              <MfgBtn size="sm" variant="ghost" onClick={() => setRejectId(r.id)}>
                Reject
              </MfgBtn>
            </div>
          </MfgCard>
        ))
      )}

      {rejectId ? (
        <MfgCard className="p-4 space-y-3 border-amber-200 bg-amber-50/50">
          <MfgField label="Rejection reason">
            <MfgInput value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
          </MfgField>
          <div className="flex gap-2">
            <MfgBtn variant="ghost" onClick={() => setRejectId(null)}>Cancel</MfgBtn>
            <MfgBtn
              disabled={rejectReason.trim().length < 3 || rejectM.isPending}
              onClick={() => rejectM.mutate({ returnId: rejectId, reason: rejectReason.trim() })}
            >
              Confirm reject
            </MfgBtn>
          </div>
        </MfgCard>
      ) : null}
    </div>
  );
}
