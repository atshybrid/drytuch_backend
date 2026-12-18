'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, PackageCheck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';

type DispatchLine = {
  variantId: string;
  productName?: string;
  quantity?: number;
  dispatchQty?: number;
  requestedQty?: number;
};

type StockRequest = {
  id: string;
  requestNo: string;
  status: string;
  dispatchLines?: DispatchLine[] | null;
  lines?: Array<{ variantId: string; productName?: string; quantity: number }>;
  receiveReceipt?: {
    lines?: Array<{
      productName?: string;
      dispatchedQty: number;
      receivedQty: number;
      damageQty: number;
      goodQty: number;
    }>;
    receivedAt?: string;
  } | null;
};

type ReceiveLineState = {
  variantId: string;
  productName: string;
  dispatchedQty: number;
  receivedQty: number;
  damageQty: number;
  damageNote: string;
};

function parseDispatchedQty(line: DispatchLine | { variantId: string; productName?: string; quantity?: number }): number {
  const raw = line as Record<string, unknown>;
  return Number(
    raw.dispatchQty ??
      raw.quantity ??
      raw.dispatchedQty ??
      raw.qty ??
      0,
  );
}

function buildReceiveLines(req: StockRequest): ReceiveLineState[] {
  let dispatch: Array<{ variantId: string; productName: string; dispatchedQty: number }> = [];

  if (req.dispatchLines?.length) {
    dispatch = req.dispatchLines.map((l) => ({
      variantId: l.variantId,
      productName: l.productName ?? 'Product',
      dispatchedQty: parseDispatchedQty(l),
    }));
  }

  const hasPositive = dispatch.some((l) => l.dispatchedQty > 0);
  if (!hasPositive && req.lines?.length) {
    dispatch = req.lines.map((l) => ({
      variantId: l.variantId,
      productName: l.productName ?? 'Product',
      dispatchedQty: Number(l.quantity ?? 0),
    }));
  }

  return dispatch
    .filter((l) => l.dispatchedQty > 0)
    .map((l) => ({
      ...l,
      receivedQty: l.dispatchedQty,
      damageQty: 0,
      damageNote: '',
    }));
}

export function BranchStockReceivePanel({
  branchId,
  requests,
}: {
  branchId: string;
  requests: StockRequest[];
}) {
  const qc = useQueryClient();
  const pending = useMemo(() => requests.filter((r) => r.status === 'DISPATCHED'), [requests]);
  const received = useMemo(() => requests.filter((r) => r.status === 'RECEIVED'), [requests]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [lines, setLines] = useState<ReceiveLineState[]>([]);
  const [notes, setNotes] = useState('');

  const active = pending.find((r) => r.id === activeId) ?? pending[0] ?? null;

  useEffect(() => {
    if (!pending.length) {
      setActiveId(null);
      setLines([]);
      return;
    }
    const stillValid = activeId && pending.some((r) => r.id === activeId);
    if (!stillValid) {
      setActiveId(pending[0].id);
    }
  }, [pending, activeId]);

  useEffect(() => {
    if (!active) {
      setLines([]);
      return;
    }
    setLines(buildReceiveLines(active));
    setNotes('');
  }, [active?.id]);

  const resetFor = (req: StockRequest) => {
    setActiveId(req.id);
  };

  const receiveM = useMutation({
    mutationFn: () => {
      if (!active) throw new Error('No request selected');
      return manufacturingApi.receiveBranchStockRequest(branchId, active.id, {
        lines: lines.map((l) => ({
          variantId: l.variantId,
          receivedQty: l.receivedQty,
          damageQty: l.damageQty > 0 ? l.damageQty : undefined,
          damageNote: l.damageNote.trim() || undefined,
        })),
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Stock received into branch');
      qc.invalidateQueries({ queryKey: ['mfg-branch-stock-requests', branchId] });
      qc.invalidateQueries({ queryKey: ['mfg-branch-stock', branchId] });
      qc.invalidateQueries({ queryKey: ['mfg-branch-overview', branchId] });
      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', branchId] });
      setNotes('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Receive failed'),
  });

  const goodTotal = useMemo(
    () => lines.reduce((s, l) => s + Math.max(l.receivedQty - l.damageQty, 0), 0),
    [lines],
  );
  const damageTotal = useMemo(() => lines.reduce((s, l) => s + l.damageQty, 0), [lines]);

  if (!pending.length && !received.length) return null;

  return (
    <div className="space-y-4">
      {pending.length > 0 && (
        <section className="rounded-2xl border border-sky-200 bg-sky-50/50 overflow-hidden">
          <div className="px-4 py-3 border-b border-sky-100 flex items-center gap-2">
            <PackageCheck size={18} className="text-sky-800" />
            <div>
              <p className="text-sm font-bold text-sky-950">Receive incoming stock</p>
              <p className="text-xs text-sky-800/80">Confirm qty · report damage if any</p>
            </div>
          </div>

          {pending.length > 1 && (
            <div className="flex gap-2 overflow-x-auto px-4 py-2 border-b border-sky-100">
              {pending.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => resetFor(r)}
                  className={cn(
                    'shrink-0 rounded-full px-3 py-1 text-xs font-semibold',
                    active?.id === r.id ? 'bg-sky-800 text-white' : 'bg-white text-sky-900 border border-sky-200',
                  )}
                >
                  {r.requestNo}
                </button>
              ))}
            </div>
          )}

          {active && (
            <div className="p-4 space-y-3">
              <p className="text-sm font-mono text-stone-700">{active.requestNo} · in transit</p>

              {!lines.length ? (
                <p className="text-sm text-amber-800 bg-amber-50 rounded-xl p-3">
                  Dispatch details loading — refresh or contact HQ if this persists.
                </p>
              ) : (
                <ul className="space-y-3">
                  {lines.map((line) => (
                    <li key={line.variantId} className="rounded-xl border border-white bg-white p-3 shadow-sm">
                      <p className="text-sm font-semibold text-stone-900">{line.productName}</p>
                      <p className="text-xs text-stone-500 mb-2">Dispatched: {line.dispatchedQty}</p>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="text-2xs font-medium text-stone-500">Received</span>
                          <input
                            type="number"
                            min={0}
                            max={line.dispatchedQty}
                            value={line.receivedQty}
                            onChange={(e) => {
                              const receivedQty = Math.min(
                                Math.max(Number(e.target.value) || 0, 0),
                                line.dispatchedQty,
                              );
                              setLines((rows) =>
                                rows.map((r) =>
                                  r.variantId === line.variantId
                                    ? {
                                        ...r,
                                        receivedQty,
                                        damageQty: Math.min(r.damageQty, receivedQty),
                                      }
                                    : r,
                                ),
                              );
                            }}
                            className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-2 text-sm font-bold tabular-nums"
                          />
                        </label>
                        <label className="block">
                          <span className="text-2xs font-medium text-rose-600">Damaged</span>
                          <input
                            type="number"
                            min={0}
                            max={line.receivedQty}
                            value={line.damageQty}
                            onChange={(e) => {
                              const damageQty = Math.min(
                                Math.max(Number(e.target.value) || 0, 0),
                                line.receivedQty,
                              );
                              setLines((rows) =>
                                rows.map((r) =>
                                  r.variantId === line.variantId ? { ...r, damageQty } : r,
                                ),
                              );
                            }}
                            className="mt-0.5 w-full rounded-lg border border-rose-200 px-2 py-2 text-sm font-bold tabular-nums text-rose-800"
                          />
                        </label>
                      </div>
                      {line.damageQty > 0 && (
                        <input
                          type="text"
                          value={line.damageNote}
                          onChange={(e) =>
                            setLines((rows) =>
                              rows.map((r) =>
                                r.variantId === line.variantId ? { ...r, damageNote: e.target.value } : r,
                              ),
                            )
                          }
                          placeholder="Damage note (broken seal, leak…)"
                          className="mt-2 w-full rounded-lg border border-stone-200 px-2 py-2 text-xs"
                        />
                      )}
                      <p className="text-2xs text-emerald-800 mt-1.5">
                        Sellable: {Math.max(line.receivedQty - line.damageQty, 0)} units
                      </p>
                    </li>
                  ))}
                </ul>
              )}

              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Receive note (optional)"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm resize-none"
              />
              <button
                type="button"
                disabled={receiveM.isPending || goodTotal <= 0 || !lines.length}
                onClick={() => receiveM.mutate()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-800 py-3.5 text-sm font-bold text-white disabled:opacity-50"
              >
                <CheckCircle2 size={18} />
                {receiveM.isPending
                  ? 'Posting…'
                  : `Confirm receive (${goodTotal} sellable${damageTotal ? ` · ${damageTotal} damaged` : ''})`}
              </button>
            </div>
          )}
        </section>
      )}

      {received.length > 0 && (
        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-sm font-semibold text-stone-800 mb-2">Recent receipts</p>
          <ul className="space-y-2">
            {received.slice(0, 5).map((r) => {
              const receiptLines = r.receiveReceipt?.lines ?? [];
              const good = receiptLines.reduce((s, l) => s + (l.goodQty ?? 0), 0);
              const dmg = receiptLines.reduce((s, l) => s + (l.damageQty ?? 0), 0);
              return (
                <li key={r.id} className="rounded-xl bg-stone-50 px-3 py-2.5 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="font-mono text-stone-700">{r.requestNo}</span>
                    <span className="text-xs font-semibold text-emerald-700 uppercase">Received</span>
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {good} sellable{dmg > 0 ? ` · ${dmg} damaged` : ''}
                    {r.receiveReceipt?.receivedAt
                      ? ` · ${new Date(r.receiveReceipt.receivedAt).toLocaleString('en-IN')}`
                      : ''}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
