'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Truck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { MobileShell } from '@/components/mobile/MobileShell';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { MfgPageLoader } from '@/components/manufacturing/manufacturing-ui';

type DayClose = {
  id: string;
  closeDate: string;
  status: string;
  billCount: number;
  salesTotal: number;
  stockQty: number;
  returnTransferId: string | null;
};

export default function MobileBranchDayClosePage() {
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
  const isMoving = branch?.branchType === 'MOVING';
  const dayCloses = (closesQ.data?.dayCloses ?? []) as DayClose[];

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
      if (payload.returnTransferId) {
        window.location.href = `/manufacturing/stock-transfers/${payload.returnTransferId}`;
      }
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Day close failed'),
  });

  if (branchQ.isLoading) {
    return (
      <MobileShell title="Day close" backHref={`/m/manufacturing/branches/${id}/sale`}>
        <MfgPageLoader label="Loading…" />
      </MobileShell>
    );
  }

  return (
    <MobileShell
      title="Day close"
      subtitle={String(branch?.name ?? 'Branch')}
      backHref={`/m/manufacturing/branches/${id}/sale`}
    >
      <div className="p-4 space-y-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
          <p className="font-semibold text-sm flex items-center gap-2">
            <CalendarCheck size={16} /> Close trading day
          </p>
          <p className="text-xs text-stone-600">
            Snapshots sales and remaining stock.
            {isMoving ? ' End-of-event close may mark this stall inactive.' : ''}
          </p>
          <label className="block text-xs text-stone-600">
            Close date
            <input
              type="date"
              value={closeDate}
              onChange={(e) => setCloseDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs text-stone-600">
            Notes
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional remarks"
              className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-stone-700">
            <input
              type="checkbox"
              checked={createReturnTransfer}
              onChange={(e) => setCreateReturnTransfer(e.target.checked)}
            />
            <Truck size={14} /> Draft return transfer to factory
          </label>
          <button
            type="button"
            disabled={closeM.isPending}
            onClick={() => closeM.mutate()}
            className="w-full rounded-lg bg-emerald-700 py-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {closeM.isPending ? 'Closing…' : 'Close day'}
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-stone-500">Recent closes</p>
          {!dayCloses.length ? (
            <p className="text-sm text-stone-500">No day closes yet.</p>
          ) : (
            dayCloses.slice(0, 10).map((c) => (
              <div key={c.id} className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm">
                <p className="font-medium">{c.closeDate}</p>
                <p className="text-xs text-stone-500">
                  {c.billCount} bills · {formatInr(c.salesTotal)} · {c.stockQty} units left
                </p>
                {c.returnTransferId ? (
                  <Link
                    href={`/manufacturing/stock-transfers/${c.returnTransferId}`}
                    className="text-xs text-emerald-800 underline"
                  >
                    View return transfer
                  </Link>
                ) : null}
              </div>
            ))
          )}
        </div>
      </div>
    </MobileShell>
  );
}
