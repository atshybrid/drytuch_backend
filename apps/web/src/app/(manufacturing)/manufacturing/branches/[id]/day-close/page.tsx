'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarCheck, Truck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type DayClose = {
  id: string;
  closeDate: string;
  status: string;
  billCount: number;
  salesTotal: number;
  taxTotal: number;
  stockSkuCount: number;
  stockQty: number;
  stockValue: number;
  returnTransferId: string | null;
  notes: string | null;
  closedAt: string | null;
};

export default function BranchDayClosePage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [closeDate, setCloseDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [createReturnTransfer, setCreateReturnTransfer] = useState(true);

  const branchQ = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const closesQ = useQuery({
    queryKey: ['mfg-branch-day-closes', id],
    queryFn: () => manufacturingApi.branchDayCloses(id),
  });

  const branch = branchQ.data?.branch as Record<string, unknown> | undefined;
  const dayCloses = (closesQ.data?.dayCloses ?? []) as DayClose[];
  const isMoving = branch?.branchType === 'MOVING';

  const closeM = useMutation({
    mutationFn: () =>
      manufacturingApi.closeBranchDay(id, {
        closeDate,
        notes: notes.trim() || undefined,
        createReturnTransfer,
      }),
    onSuccess: (data) => {
      const payload = data as { returnTransferId?: string | null };
      toast.success(
        payload.returnTransferId
          ? 'Day closed — return transfer draft created'
          : 'Day closed successfully',
      );
      setNotes('');
      qc.invalidateQueries({ queryKey: ['mfg-branch-day-closes', id] });
      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
      qc.invalidateQueries({ queryKey: ['mfg-retail-branch-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Day close failed'),
  });

  if (branchQ.isLoading) return <MfgLoadingPanel label="Loading…" />;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href={`/manufacturing/branches/${id}`} className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Day close"
          subtitle={`${String(branch?.name ?? 'Branch')} · ${isMoving ? 'Moving stall' : 'Retail counter'}`}
        />
      </div>

      <MfgCard className="p-4 space-y-4">
        <p className="font-semibold flex items-center gap-2">
          <CalendarCheck size={18} /> Close trading day
        </p>
        <p className="text-sm text-stone-600">
          Snapshots today&apos;s sales and remaining stock. For moving stalls, optionally draft a return transfer of unsold FG to factory.
          {isMoving ? ' End-of-event close will mark the branch inactive.' : ''}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 max-w-xl">
          <MfgField label="Close date">
            <MfgInput type="date" value={closeDate} onChange={(e) => setCloseDate(e.target.value)} />
          </MfgField>
          <MfgField label="Notes">
            <MfgInput value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional remarks" />
          </MfgField>
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input
            type="checkbox"
            checked={createReturnTransfer}
            onChange={(e) => setCreateReturnTransfer(e.target.checked)}
            className="rounded border-stone-300"
          />
          <Truck size={14} /> Draft return transfer for unsold stock to factory
        </label>
        <MfgBtn onClick={() => closeM.mutate()} disabled={closeM.isPending}>
          {closeM.isPending ? 'Closing…' : 'Close day'}
        </MfgBtn>
      </MfgCard>

      <MfgCard className="p-0 overflow-hidden">
        <p className="px-4 py-3 font-semibold border-b border-stone-100">Recent day closes</p>
        {closesQ.isLoading ? (
          <p className="p-4 text-sm text-stone-500">Loading history…</p>
        ) : !dayCloses.length ? (
          <p className="p-4 text-sm text-stone-500">No day closes yet.</p>
        ) : (
          <MfgResponsiveTable>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-50 text-left text-xs uppercase text-stone-600">
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Bills</th>
                  <th className="px-3 py-2 text-right">Sales</th>
                  <th className="px-3 py-2 text-right">Stock</th>
                  <th className="px-3 py-2">Return</th>
                </tr>
              </thead>
              <tbody>
                {dayCloses.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="px-3 py-2">{c.closeDate}</td>
                    <td className="px-3 py-2"><MfgStatusChip status={c.status} /></td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.billCount}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(c.salesTotal)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.stockQty} units</td>
                    <td className="px-3 py-2">
                      {c.returnTransferId ? (
                        <Link href={`/manufacturing/stock-transfers/${c.returnTransferId}`} className="text-emerald-800 underline text-xs">
                          Transfer
                        </Link>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgResponsiveTable>
        )}
      </MfgCard>
    </div>
  );
}
