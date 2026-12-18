'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, History } from 'lucide-react';
import { useMemo, useState } from 'react';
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
} from '@/components/manufacturing/manufacturing-ui';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import { cn } from '@/lib/utils';

export type BranchOpsDeskItem = {
  id: string;
  kind: 'MAINTENANCE' | 'HYGIENE';
  name: string;
  description?: string | null;
  status: 'NEVER' | 'OK' | 'DUE' | 'OVERDUE';
  dueDate?: string | null;
  daysUntilDue?: number | null;
  intervalDays?: number | null;
  requiresAmount?: boolean;
  requiresPhoto?: boolean;
  lastLog?: {
    eventDate: string;
    vendorName?: string | null;
    amountInr?: number | null;
  } | null;
};

type KindFilter = 'ALL' | 'MAINTENANCE' | 'HYGIENE';

function statusLabel(status: BranchOpsDeskItem['status']) {
  switch (status) {
    case 'OVERDUE':
      return { text: 'Overdue', className: 'bg-red-100 text-red-800' };
    case 'DUE':
      return { text: 'Due soon', className: 'bg-amber-100 text-amber-900' };
    case 'OK':
      return { text: 'On track', className: 'bg-emerald-100 text-emerald-900' };
    default:
      return { text: 'Not logged', className: 'bg-stone-100 text-stone-600' };
  }
}

function todayIst() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function BranchOperationsDesk({ retailBranchId }: { retailBranchId: string }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<KindFilter>('ALL');
  const [logItem, setLogItem] = useState<BranchOpsDeskItem | null>(null);
  const [historyItem, setHistoryItem] = useState<BranchOpsDeskItem | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [form, setForm] = useState({
    vendorName: '',
    description: '',
    amount: '',
    eventDate: todayIst(),
  });

  const deskQ = useQuery({
    queryKey: ['branch-ops-desk', retailBranchId, filter],
    queryFn: () =>
      manufacturingApi.branchOpsDesk(
        retailBranchId,
        filter === 'ALL' ? undefined : filter,
      ),
  });

  const data = deskQ.data as {
    items?: BranchOpsDeskItem[];
    counts?: { overdue: number; due: number; total: number };
  };
  const items = data?.items ?? [];
  const counts = data?.counts ?? { overdue: 0, due: 0, total: items.length };

  const sortedItems = useMemo(() => {
    const rank = (s: BranchOpsDeskItem['status']) =>
      s === 'OVERDUE' ? 0 : s === 'DUE' ? 1 : s === 'NEVER' ? 2 : 3;
    return [...items].sort((a, b) => rank(a.status) - rank(b.status));
  }, [items]);

  const historyQ = useQuery({
    queryKey: ['branch-ops-logs', retailBranchId, historyItem?.id],
    queryFn: () =>
      manufacturingApi.branchOpsLogs({
        retailBranchId,
        catalogItemId: historyItem!.id,
        limit: 20,
      }),
    enabled: Boolean(historyItem?.id),
  });
  const historyLogs = (historyQ.data?.logs ?? []) as Array<{
    eventDate: string;
    vendorName?: string | null;
    amountInr?: number | null;
    description?: string | null;
  }>;

  const saveM = useMutation({
    mutationFn: async () => {
      if (!logItem) throw new Error('No task selected');
      if (logItem.requiresPhoto && photos.length === 0) {
        throw new Error('Add at least one photo for this task');
      }
      if (logItem.requiresAmount && (!form.amount.trim() || Number(form.amount) < 0)) {
        throw new Error('Enter amount in ₹');
      }
      const photoUrls: string[] = [];
      for (const file of photos) {
        const up = await manufacturingApi.uploadExpenseReceipt(file);
        if (up.url) photoUrls.push(up.url);
      }
      return manufacturingApi.branchOpsCreateLog({
        retailBranchId,
        catalogItemId: logItem.id,
        eventDate: form.eventDate,
        vendorName: form.vendorName.trim() || undefined,
        description: form.description.trim() || undefined,
        amountInr: form.amount.trim() ? Number(form.amount) : undefined,
        invoiceDocUrl: photoUrls[0],
        photoUrls,
      });
    },
    onSuccess: () => {
      toast.success('Work logged');
      setLogItem(null);
      setPhotos([]);
      setForm({ vendorName: '', description: '', amount: '', eventDate: todayIst() });
      qc.invalidateQueries({ queryKey: ['branch-ops-desk', retailBranchId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Save failed'),
  });

  const openLog = (item: BranchOpsDeskItem) => {
    setLogItem(item);
    setPhotos([]);
    setForm({ vendorName: '', description: '', amount: '', eventDate: todayIst() });
  };

  if (deskQ.isLoading) return <MfgLoadingPanel label="Loading tools & hygiene…" />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-stone-600">
        Log generator service, SIM recharge, deep cleaning, etc. Overdue items show first — tap a card to record today&apos;s work.
      </p>

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'MAINTENANCE', 'HYGIENE'] as KindFilter[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={cn(
              'rounded-full px-3 py-1.5 text-sm font-medium transition',
              filter === k ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200',
            )}
          >
            {k === 'ALL' ? 'All' : k === 'MAINTENANCE' ? 'Tools & service' : 'Hygiene'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <MfgCard className="p-3 text-center">
          <p className="text-xl font-bold text-stone-900">{counts.total}</p>
          <p className="text-xs text-stone-500">Items</p>
        </MfgCard>
        <MfgCard className={cn('p-3 text-center', counts.overdue > 0 && 'border-red-200 bg-red-50/50')}>
          <p className={cn('text-xl font-bold', counts.overdue > 0 ? 'text-red-800' : 'text-stone-900')}>
            {counts.overdue}
          </p>
          <p className="text-xs text-stone-500">Overdue</p>
        </MfgCard>
        <MfgCard className={cn('p-3 text-center', counts.due > 0 && 'border-amber-200 bg-amber-50/50')}>
          <p className={cn('text-xl font-bold', counts.due > 0 ? 'text-amber-900' : 'text-stone-900')}>
            {counts.due}
          </p>
          <p className="text-xs text-stone-500">Due</p>
        </MfgCard>
      </div>

      {sortedItems.length === 0 ? (
        <MfgCard className="p-6 text-sm text-stone-600 text-center">
          No tasks in this filter. HQ can add items under{' '}
          <span className="font-medium">Settings → Branch tools & hygiene</span>.
        </MfgCard>
      ) : (
        <ul className="space-y-2">
          {sortedItems.map((item) => {
            const st = statusLabel(item.status);
            return (
              <li key={item.id}>
                <div className="rounded-2xl border border-stone-200 bg-white p-4 hover:border-emerald-400 transition">
                  <button
                    type="button"
                    onClick={() => openLog(item)}
                    className="w-full text-left active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-stone-900">{item.name}</p>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {item.kind === 'HYGIENE' ? 'Hygiene' : 'Tools & service'}
                          {item.dueDate && item.intervalDays ? ` · next ${item.dueDate}` : ''}
                        </p>
                        {item.lastLog ? (
                          <p className="text-xs text-stone-500 mt-1">
                            Last {item.lastLog.eventDate}
                            {item.lastLog.amountInr != null ? ` · ${formatInr(item.lastLog.amountInr)}` : ''}
                          </p>
                        ) : (
                          <p className="text-xs text-stone-400 mt-1">No record yet — tap to log</p>
                        )}
                      </div>
                      <span className={cn('shrink-0 rounded-md px-2 py-0.5 text-2xs font-bold uppercase', st.className)}>
                        {st.text}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryItem(item)}
                    className="mt-2 inline-flex items-center gap-1 text-xs text-emerald-800 font-medium"
                  >
                    <History size={14} />
                    History
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <MfgSheet
        open={Boolean(logItem)}
        onClose={() => setLogItem(null)}
        title={logItem?.name ?? 'Log work'}
      >
        {logItem && (
          <div className="space-y-4 p-4">
            <p className="text-sm text-stone-500">Date: {form.eventDate}</p>
            <MfgField label="Vendor / maintainer (optional)">
              <MfgInput
                value={form.vendorName}
                onChange={(e) => setForm((f) => ({ ...f, vendorName: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Notes">
              <MfgInput
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </MfgField>
            {logItem.requiresAmount && (
              <MfgField label="Amount (₹)">
                <MfgInput
                  inputMode="decimal"
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </MfgField>
            )}
            <div>
              <p className="text-sm font-medium text-stone-800 mb-2">
                Photos {logItem.requiresPhoto ? '(required)' : '(optional)'}
              </p>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm">
                <Camera size={16} />
                Add photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setPhotos((p) => [...p, f]);
                    e.target.value = '';
                  }}
                />
              </label>
              {photos.length > 0 && (
                <p className="text-xs text-stone-500 mt-2">{photos.length} file(s) selected</p>
              )}
            </div>
            <MfgBtn onClick={() => saveM.mutate()} disabled={saveM.isPending}>
              {saveM.isPending ? 'Saving…' : 'Save log'}
            </MfgBtn>
          </div>
        )}
      </MfgSheet>

      <MfgSheet
        open={Boolean(historyItem)}
        onClose={() => setHistoryItem(null)}
        title={historyItem ? `${historyItem.name} — history` : 'History'}
      >
        <div className="p-4 space-y-2 max-h-[60vh] overflow-y-auto">
          {historyQ.isLoading && <p className="text-sm text-stone-500">Loading…</p>}
          {!historyQ.isLoading && historyLogs.length === 0 && (
            <p className="text-sm text-stone-500">No past logs.</p>
          )}
          {historyLogs.map((log, i) => (
            <div key={i} className="rounded-lg border border-stone-100 px-3 py-2 text-sm">
              <p className="font-medium">{log.eventDate}</p>
              <p className="text-stone-600 text-xs">
                {[log.vendorName, log.description, log.amountInr != null ? formatInr(log.amountInr) : null]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          ))}
        </div>
      </MfgSheet>
    </div>
  );
}
