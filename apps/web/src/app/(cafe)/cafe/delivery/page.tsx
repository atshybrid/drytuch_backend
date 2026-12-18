'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bike, Check, Package } from 'lucide-react';
import { toast } from 'sonner';
import { cafeApi } from '@/lib/api/cafe';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';

type DeliveryOrder = {
  id: string;
  tokenNo?: string;
  customerName?: string;
  deliveryStatus: string;
  deliveryNote?: string;
  total: number;
  deliveryLocation?: { name: string; building?: string; floor?: string };
  lines?: Array<{ itemName: string; quantity: number }>;
};

export default function CafeDeliveryPage() {
  const qc = useQueryClient();
  const queueQ = useQuery({ queryKey: ['cafe-delivery-queue'], queryFn: cafeApi.deliveryQueue, refetchInterval: 5000 });

  const orders = (queueQ.data?.orders ?? []) as DeliveryOrder[];

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      cafeApi.updateDeliveryStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cafe-delivery-queue'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  function locationLabel(o: DeliveryOrder) {
    if (o.deliveryLocation) {
      return [o.deliveryLocation.building, o.deliveryLocation.floor, o.deliveryLocation.name]
        .filter(Boolean)
        .join(' · ');
    }
    return o.deliveryNote ?? '—';
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-amber-950">Office delivery</h1>
        <p className="text-sm text-stone-500">Pick up from kitchen → deliver to desk</p>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-amber-200 bg-white p-12 text-center text-stone-400">
          No pending deliveries
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {orders.map((o) => (
            <div key={o.id} className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-2xl font-black text-amber-800">{o.tokenNo ?? '—'}</p>
                  <p className="font-semibold">{o.customerName}</p>
                  <p className="text-sm text-stone-500">{locationLabel(o)}</p>
                </div>
                <span className="rounded-full bg-amber-100 px-2 py-1 text-2xs font-semibold uppercase text-amber-800">
                  {o.deliveryStatus.replace(/_/g, ' ')}
                </span>
              </div>
              <ul className="mt-3 space-y-1 text-sm text-stone-600">
                {(o.lines ?? []).map((l, i) => (
                  <li key={i}>
                    {Number(l.quantity)}× {l.itemName}
                  </li>
                ))}
              </ul>
              <p className="mt-2 font-bold text-stone-800">{formatInr(Number(o.total))}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {o.deliveryStatus === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => updateStatus.mutate({ id: o.id, status: 'OUT_FOR_DELIVERY' })}
                    className="flex items-center gap-1 rounded-xl bg-amber-700 px-3 py-2 text-xs font-semibold text-white"
                  >
                    <Bike size={14} /> Out for delivery
                  </button>
                )}
                {o.deliveryStatus === 'OUT_FOR_DELIVERY' && (
                  <button
                    type="button"
                    onClick={() => updateStatus.mutate({ id: o.id, status: 'DELIVERED' })}
                    className="flex items-center gap-1 rounded-xl border-2 border-green-700 px-3 py-2 text-xs font-semibold text-green-800"
                  >
                    <Check size={14} /> Mark delivered
                  </button>
                )}
                {o.deliveryStatus === 'PENDING' && (
                  <span className="flex items-center gap-1 rounded-xl bg-stone-100 px-3 py-2 text-xs text-stone-500">
                    <Package size={14} /> Kitchen preparing
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
