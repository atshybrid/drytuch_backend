'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Package,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import type { StoreOrder } from '@/lib/api/types';
import { cn } from '@/lib/utils';
import { isFulfillmentPaid, isReadyForDelhiveryManifest } from '@/lib/admin-order-queue';

type ShipForm = {
  pickupLocationId: string;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  shippingMode: 'Surface' | 'Express';
};

type PickupLoc = { id: string; name: string; isDefault: boolean };

type Props = {
  orderId: string;
  order: StoreOrder;
  unpaid: boolean;
  pickupLocations: PickupLoc[];
  packageEstimate?: {
    weightKg: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
  };
  onFulfilled?: (waybill: string) => void;
};

function copyText(text: string) {
  void navigator.clipboard.writeText(text);
  toast.success('Copied');
}

function pickupDone(order: StoreOrder): boolean {
  const s = (order.delhiveryStatus ?? '').toLowerCase();
  return s.includes('pickup') || order.status === 'SHIPPED' || order.status === 'DELIVERED';
}

export function AdminDelhiveryFulfillment({
  orderId,
  order,
  unpaid,
  pickupLocations,
  packageEstimate,
  onFulfilled,
}: Props) {
  const qc = useQueryClient();
  const hasAwb = Boolean(order.delhiveryWaybill || order.trackingNumber);
  const waybill = order.delhiveryWaybill || order.trackingNumber || '';
  const trackUrl =
    order.trackingUrl ||
    (waybill ? `https://www.delhivery.com/track/package/${waybill}` : null);
  const readyToShip = isReadyForDelhiveryManifest(order);
  const paymentOk = isFulfillmentPaid(order);
  const pickupRequested = pickupDone(order);

  const [shipForm, setShipForm] = useState<ShipForm>({
    pickupLocationId: '',
    weightKg: packageEstimate?.weightKg ?? 0.5,
    lengthCm: packageEstimate?.lengthCm ?? 25,
    widthCm: packageEstimate?.widthCm ?? 15,
    heightCm: packageEstimate?.heightCm ?? 10,
    shippingMode: 'Surface',
  });

  useEffect(() => {
    setShipForm((f) => ({
      ...f,
      weightKg: order.packageWeightKg ?? packageEstimate?.weightKg ?? f.weightKg,
      lengthCm: order.packageLengthCm ?? packageEstimate?.lengthCm ?? f.lengthCm,
      widthCm: order.packageWidthCm ?? packageEstimate?.widthCm ?? f.widthCm,
      heightCm: order.packageHeightCm ?? packageEstimate?.heightCm ?? f.heightCm,
      pickupLocationId:
        f.pickupLocationId ||
        pickupLocations.find((l) => l.isDefault)?.id ||
        pickupLocations[0]?.id ||
        '',
    }));
  }, [
    order.id,
    order.packageWeightKg,
    order.packageLengthCm,
    order.packageWidthCm,
    order.packageHeightCm,
    packageEstimate,
    pickupLocations,
  ]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-orders'] });
    qc.invalidateQueries({ queryKey: ['admin-order', orderId] });
  };

  const createShipment = useMutation({
    mutationFn: () =>
      adminApi.shipDelhivery(orderId, {
        pickupLocationId: shipForm.pickupLocationId || undefined,
        weightKg: shipForm.weightKg,
        lengthCm: shipForm.lengthCm,
        widthCm: shipForm.widthCm,
        heightCm: shipForm.heightCm,
        shippingMode: shipForm.shippingMode,
      }),
    onSuccess: (res) => {
      const id = String(res.waybill ?? '');
      toast.success(id ? `AWB created · ${id}` : 'Delhivery order created');
      invalidate();
      if (id) onFulfilled?.(id);
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Create shipment failed'),
  });

  const fulfillAll = useMutation({
    mutationFn: () =>
      adminApi.fulfillDelhivery(orderId, {
        pickupLocationId: shipForm.pickupLocationId || undefined,
        weightKg: shipForm.weightKg,
        lengthCm: shipForm.lengthCm,
        widthCm: shipForm.widthCm,
        heightCm: shipForm.heightCm,
        shippingMode: shipForm.shippingMode,
      }),
    onSuccess: (res) => {
      const id = String(res.waybill ?? '');
      toast.success(
        res.pickupRequested
          ? id
            ? `AWB ${id} · pickup requested`
            : 'Delhivery fulfill complete'
          : id
            ? `AWB ${id} created — tap Request pickup if needed`
            : 'Delhivery fulfill complete',
      );
      invalidate();
      if (id) onFulfilled?.(id);
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Delhivery fulfill failed'),
  });

  const requestPickup = useMutation({
    mutationFn: () => adminApi.delhiveryPickupRequest(orderId),
    onSuccess: () => {
      toast.success('Pickup requested with Delhivery');
      invalidate();
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Pickup request failed'),
  });

  const refreshTrack = useMutation({
    mutationFn: () => adminApi.refreshDelhiveryTrack(orderId),
    onSuccess: (res) => {
      toast.success(`Tracking updated · ${res.status || order.delhiveryStatus || 'OK'}`);
      invalidate();
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Tracking refresh failed'),
  });

  const printLabel = useMutation({
    mutationFn: () => adminApi.shippingLabel(orderId),
    onSuccess: (res) => {
      const w = window.open('', '_blank', 'noopener,noreferrer,width=480,height=720');
      if (!w) {
        toast.error('Allow pop-ups to print label');
        return;
      }
      w.document.open();
      w.document.write(res.html);
      w.document.close();
      toast.success(`Label ready · ${res.waybill}`);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Label failed'),
  });

  const steps = [
    {
      key: 'confirmed',
      label: 'Confirmed',
      done: paymentOk,
      hint: paymentOk ? 'OK to ship' : 'Awaiting payment / COD prepay',
    },
    {
      key: 'ready',
      label: 'Ready to ship',
      done: readyToShip,
      hint: readyToShip
        ? order.packageWeightKg || order.status === 'PROCESSING'
          ? 'Packed & ready'
          : 'Confirm order — add weight in form below if needed'
        : 'Confirm order and payment first',
    },
    {
      key: 'awb',
      label: 'Create order',
      done: hasAwb,
      hint: hasAwb ? waybill : 'Get Delhivery AWB / tracking ID',
    },
    {
      key: 'pickup',
      label: 'Pickup',
      done: pickupRequested,
      hint: pickupRequested ? 'Pickup requested' : 'Request Delhivery pickup',
    },
    {
      key: 'track',
      label: 'Track',
      done: Boolean(order.delhiveryStatus && order.delhiveryStatus !== 'Manifested'),
      hint: order.delhiveryStatus || (hasAwb ? 'Refresh status' : 'After AWB'),
    },
  ];

  return (
    <div className="rounded-2xl border border-forest/10 bg-white p-5 shadow-sm">
      <p className="mb-1 flex items-center gap-2 font-semibold text-forest">
        <Truck size={18} /> Shipping workflow
      </p>
      <p className="mb-4 text-xs text-muted">
        Manual steps: confirm payment → pack → create Delhivery order → request pickup →
        refresh tracking. Nothing is auto-created on payment.
      </p>

      <div className="mb-4 grid grid-cols-5 gap-1">
        {steps.map((s) => (
          <div
            key={s.key}
            className={cn(
              'rounded-xl px-1.5 py-2 text-center',
              s.done ? 'bg-emerald-50 text-emerald-900' : 'bg-meadow/40 text-muted',
            )}
          >
            <p className="text-[9px] font-bold uppercase tracking-wide">{s.label}</p>
            <p className="mt-0.5 line-clamp-2 text-[8px] leading-tight">{s.hint}</p>
          </div>
        ))}
      </div>

      {hasAwb ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
            Tracking ID
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="font-mono text-lg font-bold text-forest">{waybill}</span>
            <button
              type="button"
              onClick={() => copyText(waybill)}
              className="inline-flex items-center gap-1 rounded-full border border-forest/20 bg-white px-2.5 py-1 text-xs font-semibold"
            >
              <Copy size={12} /> Copy
            </button>
            {trackUrl ? (
              <a
                href={trackUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-forest px-3 py-1 text-xs font-semibold text-sand"
              >
                Track on Delhivery <ExternalLink size={12} />
              </a>
            ) : null}
          </div>
          {order.delhiveryStatus ? (
            <p className="mt-2 text-sm text-emerald-900">
              Delhivery status: <strong>{order.delhiveryStatus}</strong>
            </p>
          ) : null}
        </div>
      ) : null}

      {unpaid ? (
        <p className="mb-4 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-950">
          Payment pending — confirm payment before shipping.
        </p>
      ) : !readyToShip && !hasAwb ? (
        <p className="mb-4 rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-950">
          {order.status === 'PENDING'
            ? 'Mark order CONFIRMED after payment before Delhivery.'
            : 'Finish payment (or COD prepay) first. Packing is optional — you can set weight below.'}
        </p>
      ) : !hasAwb && pickupLocations.length === 0 ? (
        <p className="mb-4 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-950">
          Add pickup warehouse in Settings → Delhivery first.
        </p>
      ) : !hasAwb ? (
        <div className="mb-4 space-y-3 rounded-xl border border-forest/15 bg-meadow/25 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-forest">
            <Package size={14} /> Step 3 — Create Delhivery order
          </p>
          <label className="block text-xs text-muted">
            Pickup warehouse
            <select
              value={shipForm.pickupLocationId}
              onChange={(e) =>
                setShipForm((f) => ({ ...f, pickupLocationId: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm"
            >
              {pickupLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                  {loc.isDefault ? ' (default)' : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ['weightKg', 'Weight kg'],
                ['lengthCm', 'L cm'],
                ['widthCm', 'W cm'],
                ['heightCm', 'H cm'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="text-xs text-muted">
                {label}
                <input
                  type="number"
                  step={key === 'weightKg' ? 0.1 : 1}
                  min={key === 'weightKg' ? 0.1 : 1}
                  value={shipForm[key]}
                  onChange={(e) =>
                    setShipForm((f) => ({ ...f, [key]: Number(e.target.value) }))
                  }
                  className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm"
                />
              </label>
            ))}
          </div>
          <label className="block text-xs text-muted">
            Mode
            <select
              value={shipForm.shippingMode}
              onChange={(e) =>
                setShipForm((f) => ({
                  ...f,
                  shippingMode: e.target.value as 'Surface' | 'Express',
                }))
              }
              className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm"
            >
              <option value="Surface">Surface</option>
              <option value="Express">Express</option>
            </select>
          </label>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        {!hasAwb ? (
          <>
            <button
              type="button"
              disabled={
                unpaid ||
                !readyToShip ||
                fulfillAll.isPending ||
                pickupLocations.length === 0
              }
              onClick={() => fulfillAll.mutate()}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-forest py-2.5 text-sm font-semibold text-sand disabled:opacity-50"
            >
              {fulfillAll.isPending ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  AWB + pickup…
                </>
              ) : (
                <>
                  <Check size={16} />
                  Create order + request pickup (one click)
                </>
              )}
            </button>
            <button
              type="button"
              disabled={
                unpaid ||
                !readyToShip ||
                createShipment.isPending ||
                pickupLocations.length === 0
              }
              onClick={() => createShipment.mutate()}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-forest/25 py-2.5 text-sm font-semibold text-forest disabled:opacity-50"
            >
              {createShipment.isPending ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  Creating Delhivery order…
                </>
              ) : (
                <>
                  <Package size={16} />
                  Create Delhivery order only (AWB)
                </>
              )}
            </button>
          </>
        ) : null}

        {hasAwb ? (
          <>
            <button
              type="button"
              disabled={unpaid || requestPickup.isPending || pickupRequested}
              onClick={() => requestPickup.mutate()}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-forest/25 py-2.5 text-sm font-semibold text-forest disabled:opacity-50"
            >
              {requestPickup.isPending ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  Requesting pickup…
                </>
              ) : pickupRequested ? (
                'Pickup already requested'
              ) : (
                'Step 4 — Request Delhivery pickup'
              )}
            </button>
            <button
              type="button"
              disabled={refreshTrack.isPending}
              onClick={() => refreshTrack.mutate()}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-forest/25 py-2.5 text-sm font-semibold text-forest"
            >
              {refreshTrack.isPending ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  Refreshing…
                </>
              ) : (
                <>
                  <RefreshCw size={16} />
                  Step 5 — Refresh tracking status
                </>
              )}
            </button>
            <button
              type="button"
              disabled={printLabel.isPending}
              onClick={() => printLabel.mutate()}
              className="rounded-full border border-forest/25 px-4 py-2.5 text-sm font-semibold text-forest"
            >
              Print label
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
