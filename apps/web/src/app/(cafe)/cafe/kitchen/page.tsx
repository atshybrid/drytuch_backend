'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { cafeApi } from '@/lib/api/cafe';
import { ApiError } from '@/lib/api/client';

export default function CafeKitchenPage() {
  const qc = useQueryClient();
  const kotsQ = useQuery({
    queryKey: ['cafe-kots'],
    queryFn: () => cafeApi.kots(),
    refetchInterval: 5000,
  });

  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => cafeApi.kotStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cafe-kots'] }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  async function printKot(id: string) {
    try {
      const html = await cafeApi.kotPrintHtml(id);
      const w = window.open('', '_blank');
      if (!w) return toast.error('Allow popups to print KOT');
      w.document.write(html);
      w.document.close();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Print failed');
    }
  }

  const kots = (kotsQ.data?.kots ?? []) as Array<{
    id: string;
    kotNo: string;
    station: string;
    status: string;
    itemsJson: Array<{ name: string; qty: number }>;
    order?: { tokenNo?: string };
  }>;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Kitchen · KOT board</h1>
      <p className="text-sm text-stone-500">Auto-refreshes every 5s · wireless print per KOT</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {kots.map((k) => (
          <div
            key={k.id}
            className={`rounded-2xl border p-4 ${
              k.status === 'READY' ? 'border-green-300 bg-green-50' : 'border-amber-200 bg-white'
            }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-bold">{k.kotNo}</p>
                <p className="text-2xl font-black text-amber-800">{k.order?.tokenNo ?? '—'}</p>
                <p className="text-xs uppercase text-stone-500">{k.station}</p>
              </div>
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold">{k.status}</span>
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {(k.itemsJson ?? []).map((i, idx) => (
                <li key={idx}>
                  {i.qty}× {i.name}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-1">
              {k.status === 'PENDING' && (
                <button
                  type="button"
                  onClick={() => update.mutate({ id: k.id, status: 'PREPARING' })}
                  className="rounded-lg bg-amber-700 px-2 py-1 text-xs font-semibold text-white"
                >
                  Start
                </button>
              )}
              {k.status === 'PREPARING' && (
                <button
                  type="button"
                  onClick={() => update.mutate({ id: k.id, status: 'READY' })}
                  className="rounded-lg bg-green-700 px-2 py-1 text-xs font-semibold text-white"
                >
                  Ready
                </button>
              )}
              <button
                type="button"
                onClick={() => printKot(k.id)}
                className="rounded-lg border px-2 py-1 text-xs font-medium"
              >
                Print KOT
              </button>
            </div>
          </div>
        ))}
      </div>
      {kots.length === 0 && (
        <p className="rounded-xl border border-dashed border-stone-300 py-12 text-center text-stone-400">
          No active KOTs — place orders from counter
        </p>
      )}
    </div>
  );
}
