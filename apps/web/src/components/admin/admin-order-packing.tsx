'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Box, CheckSquare, Package, Scale } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import type { StoreOrder } from '@/lib/api/types';
import { cn } from '@/lib/utils';

type Props = {
  orderId: string;
  order: StoreOrder;
  disabled: boolean;
  estimate?: {
    weightKg: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
  };
  onPacked?: () => void;
};

export function AdminOrderPacking({
  orderId,
  order,
  disabled,
  estimate,
  onPacked,
}: Props) {
  const qc = useQueryClient();
  const [checks, setChecks] = useState({
    itemsVerified: false,
    packedSecurely: false,
    labelReady: false,
  });
  const [dims, setDims] = useState({
    weightKg: 0.5,
    lengthCm: 25,
    widthCm: 15,
    heightCm: 10,
  });

  useEffect(() => {
    setDims({
      weightKg: order.packageWeightKg ?? estimate?.weightKg ?? 0.5,
      lengthCm: order.packageLengthCm ?? estimate?.lengthCm ?? 25,
      widthCm: order.packageWidthCm ?? estimate?.widthCm ?? 15,
      heightCm: order.packageHeightCm ?? estimate?.heightCm ?? 10,
    });
    if (order.packageWeightKg) {
      setChecks((c) => ({ ...c, itemsVerified: true, packedSecurely: true }));
    }
  }, [order, estimate]);

  const savePacking = useMutation({
    mutationFn: (markProcessing: boolean) =>
      adminApi.updateOrderStatus(orderId, {
        status: markProcessing ? 'PROCESSING' : order.status,
        packageWeightKg: dims.weightKg,
        packageLengthCm: dims.lengthCm,
        packageWidthCm: dims.widthCm,
        packageHeightCm: dims.heightCm,
      }),
    onSuccess: () => {
      toast.success('Packing details saved');
      qc.invalidateQueries({ queryKey: ['admin-order', orderId] });
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['shipment-estimate', orderId] });
      onPacked?.();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const allChecked = checks.itemsVerified && checks.packedSecurely && checks.labelReady;
  const packed = Boolean(order.packageWeightKg);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-semibold text-forest">
            <Package size={18} /> Packing station
          </p>
          <p className="mt-1 text-xs text-muted">
            Verify items, weigh box, then mark ready for Delhivery.
          </p>
        </div>
        {packed ? (
          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
            Packed
          </span>
        ) : (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
            Pending
          </span>
        )}
      </div>

      <ul className="space-y-2">
        {(
          [
            ['itemsVerified', 'All items picked & quantity verified'],
            ['packedSecurely', 'Packed securely (bubble wrap / box)'],
            ['labelReady', 'Invoice / gift note included if needed'],
          ] as const
        ).map(([key, label]) => (
          <li key={key}>
            <label
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition',
                checks[key]
                  ? 'border-emerald-200 bg-emerald-50/80 text-forest'
                  : 'border-forest/10 bg-white',
                disabled && 'pointer-events-none opacity-50',
              )}
            >
              <input
                type="checkbox"
                checked={checks[key]}
                disabled={disabled}
                onChange={(e) => setChecks((c) => ({ ...c, [key]: e.target.checked }))}
                className="size-4 rounded border-forest/30"
              />
              <CheckSquare size={16} className={checks[key] ? 'text-emerald-600' : 'text-muted'} />
              {label}
            </label>
          </li>
        ))}
      </ul>

      <div className="rounded-xl border border-forest/10 bg-slate-50/80 p-4">
        <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <Scale size={14} /> Package dimensions
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              ['weightKg', 'Weight (kg)', 0.1],
              ['lengthCm', 'L (cm)', 1],
              ['widthCm', 'W (cm)', 1],
              ['heightCm', 'H (cm)', 1],
            ] as const
          ).map(([key, label, step]) => (
            <label key={key} className="text-xs text-muted">
              {label}
              <input
                type="number"
                step={step}
                min={step}
                disabled={disabled}
                value={dims[key]}
                onChange={(e) => setDims((d) => ({ ...d, [key]: Number(e.target.value) }))}
                className="mt-1 w-full rounded-lg border border-forest/15 bg-white px-2 py-2 text-sm text-forest"
              />
            </label>
          ))}
        </div>
        {estimate ? (
          <p className="mt-2 flex items-center gap-1.5 text-2xs text-muted">
            <Box size={12} />
            Catalog estimate: {estimate.weightKg} kg · {estimate.lengthCm}×{estimate.widthCm}×
            {estimate.heightCm} cm
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled || savePacking.isPending}
          onClick={() => savePacking.mutate(false)}
          className="rounded-full border border-forest/20 px-4 py-2 text-sm font-semibold text-forest disabled:opacity-50"
        >
          Save dimensions only
        </button>
        <button
          type="button"
          disabled={disabled || !allChecked || savePacking.isPending}
          onClick={() => savePacking.mutate(true)}
          className="flex-1 rounded-full bg-forest py-2.5 text-sm font-semibold text-sand disabled:opacity-50"
        >
          {savePacking.isPending ? 'Saving…' : 'Complete packing → Ready to ship'}
        </button>
      </div>
    </div>
  );
}
