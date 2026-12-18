'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { cafeApi } from '@/lib/api/cafe';

type TokenRow = {
  id: string;
  tokenNo?: string;
  orderType?: string;
  customerName?: string;
  tableNo?: string;
  simplePhase?: 'OPEN' | 'READY' | 'DONE';
  orderKitchenComplete?: boolean;
  lines?: Array<{ itemName?: string; quantity?: number }>;
};

function phaseLabel(row: TokenRow, simple: boolean): string {
  if (!simple) return row.orderKitchenComplete ? 'Ready' : 'In kitchen';
  if (row.simplePhase === 'READY') return 'Ready — call customer';
  if (row.simplePhase === 'OPEN') return 'In kitchen';
  return 'Open';
}

export default function CafeOrdersPage() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['cafe-token-queue'],
    queryFn: cafeApi.tokenQueue,
    refetchInterval: 15_000,
  });

  const workflow = q.data?.orderWorkflow === 'SIMPLE' ? 'SIMPLE' : 'STANDARD';
  const simple = workflow === 'SIMPLE';
  const tokens = (q.data?.tokens ?? []) as TokenRow[];

  const markReady = useMutation({
    mutationFn: (id: string) => cafeApi.markOrderReady(id),
    onSuccess: () => {
      toast.success('Order marked ready');
      void qc.invalidateQueries({ queryKey: ['cafe-token-queue'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const complete = useMutation({
    mutationFn: (id: string) => cafeApi.serveOrder(id),
    onSuccess: () => {
      toast.success('Order completed');
      void qc.invalidateQueries({ queryKey: ['cafe-token-queue'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const isReady = (row: TokenRow) =>
    simple ? row.simplePhase === 'READY' : Boolean(row.orderKitchenComplete);
  const isOpen = (row: TokenRow) => (simple ? row.simplePhase === 'OPEN' : !row.orderKitchenComplete);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{simple ? 'Order manager' : "Today's tokens"}</h1>
        <p className="text-sm text-stone-500">
          {simple
            ? 'After billing: KOT prints → mark ready → call customer → complete pickup or delivery'
            : 'Full token queue — kitchen phases on mobile app'}
        </p>
      </div>

      {q.isLoading ? (
        <p className="text-sm text-stone-500">Loading…</p>
      ) : tokens.length === 0 ? (
        <p className="rounded-2xl border border-amber-100 bg-white p-6 text-sm text-stone-500">
          No open orders right now.
        </p>
      ) : (
        <div className="space-y-3">
          {tokens.map((row) => {
            const token = row.tokenNo ?? '—';
            const items = (row.lines ?? [])
              .map((l) => `${Number(l.quantity ?? 1)}× ${l.itemName ?? 'Item'}`)
              .join(', ');
            return (
              <div
                key={row.id}
                className={`rounded-2xl border bg-white p-4 shadow-sm ${
                  isReady(row) ? 'border-green-300' : 'border-amber-100'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-2xl font-black text-amber-800">{token}</p>
                    <p className="text-xs font-medium text-stone-500">{phaseLabel(row, simple)}</p>
                    <p className="mt-2 text-sm text-stone-700">{items || '—'}</p>
                    {row.customerName ? (
                      <p className="mt-1 text-xs text-stone-500">{row.customerName}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    {simple && isOpen(row) ? (
                      <button
                        type="button"
                        disabled={markReady.isPending}
                        className="rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                        onClick={() => markReady.mutate(row.id)}
                      >
                        Order ready
                      </button>
                    ) : null}
                    {isReady(row) ? (
                      <button
                        type="button"
                        disabled={complete.isPending}
                        className="rounded-xl bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                        onClick={() => complete.mutate(row.id)}
                      >
                        {row.orderType === 'DELIVERY' ? 'Delivery done' : 'Complete'}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
