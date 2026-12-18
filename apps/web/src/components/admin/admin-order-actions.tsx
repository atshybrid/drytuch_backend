'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Bike, CheckCircle2, RefreshCw, Trash2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import type { StoreOrder } from '@/lib/api/types';
import { cn, formatInr } from '@/lib/utils';

function useOrderAction<T>(orderId: string, fn: () => Promise<T>, ok: (r: T) => string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      toast.success(ok(r));
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-order', orderId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Action failed'),
  });
}

const btn =
  'inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition disabled:opacity-50';

/** Same-day rider booking (Borzo or own rider) — prepaid orders only. */
export function AdminSameDayPanel({ order }: { order: StoreOrder }) {
  const [riderName, setRiderName] = useState('');
  const [riderPhone, setRiderPhone] = useState('');
  const [dlId, setDlId] = useState('');
  const [dlTrack, setDlTrack] = useState('');
  const paid = order.paymentStatus === 'PAID';
  const booked = Boolean(order.courierProvider);
  const closed = order.status === 'DELIVERED' || order.status === 'CANCELLED';
  const meta = order.courierMeta ?? {};

  const book = useOrderAction(
    order.id,
    () =>
      adminApi.sameDayBook(order.id, {
        provider: 'MANUAL',
        riderName: riderName.trim() || undefined,
        riderPhone: riderPhone.trim() || undefined,
      }),
    () => 'Own rider assigned — customer notified',
  );
  const bookDelhiveryLocal = useOrderAction(
    order.id,
    () =>
      adminApi.sameDayBook(order.id, {
        provider: 'DELHIVERY_LOCAL',
        externalOrderId: dlId.trim(),
        trackingUrl: dlTrack.trim() || undefined,
        riderName: riderName.trim() || undefined,
        riderPhone: riderPhone.trim() || undefined,
      }),
    () => 'Delhivery Local booking saved — customer notified',
  );
  const bookBorzo = useOrderAction(
    order.id,
    () => adminApi.sameDayBook(order.id, { provider: 'BORZO' }),
    () => 'Borzo rider requested',
  );
  const cancel = useOrderAction(
    order.id,
    () => adminApi.sameDayCancel(order.id),
    () => 'Rider booking cancelled',
  );
  const refresh = useOrderAction(
    order.id,
    () => adminApi.sameDayRefresh(order.id),
    () => 'Status refreshed',
  );

  return (
    <section className="rounded-2xl border border-violet-200 bg-violet-50/40 p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-forest">
          <Bike size={16} /> Same-day delivery
        </p>
        {booked ? (
          <span className="rounded-md bg-violet-100 px-2 py-0.5 text-[0.7rem] font-semibold text-violet-900">
            {order.courierProvider === 'BORZO'
              ? 'Borzo'
              : order.courierProvider === 'DELHIVERY_LOCAL'
                ? 'Delhivery Local'
                : 'Own rider'}{' '}
            · {order.courierStatus ?? '—'}
          </span>
        ) : null}
      </div>

      {!paid && !closed ? (
        <p className="rounded-lg bg-amber-100/90 px-3 py-2 text-xs text-amber-950">
          Same-day is prepaid only. Book a rider after payment shows PAID.
        </p>
      ) : null}

      {booked ? (
        <div className="space-y-1 text-xs text-[var(--nc-ink-soft)]">
          {meta.riderName || meta.riderPhone ? (
            <p>
              Rider: <strong className="text-forest">{meta.riderName ?? '—'}</strong>
              {meta.riderPhone ? (
                <>
                  {' · '}
                  <a className="underline" href={`tel:${meta.riderPhone}`}>
                    {meta.riderPhone}
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
          {order.courierProvider === 'DELHIVERY_LOCAL' && order.courierOrderId ? (
            <p>Delhivery Direct order #{order.courierOrderId}</p>
          ) : null}
          {order.courierProvider === 'BORZO' && order.courierOrderId ? (
            <p>Borzo order #{order.courierOrderId}</p>
          ) : null}
          {meta.trackingUrl ? (
            <a
              className="font-semibold text-violet-800 underline"
              href={meta.trackingUrl}
              target="_blank"
              rel="noreferrer"
            >
              Live tracking
            </a>
          ) : null}
          {!closed ? (
            <div className="flex flex-wrap gap-2 pt-2">
              {order.courierProvider === 'BORZO' ? (
                <button
                  type="button"
                  disabled={refresh.isPending}
                  onClick={() => refresh.mutate()}
                  className={cn(btn, 'border border-forest/20 text-forest')}
                >
                  <RefreshCw size={14} /> Refresh
                </button>
              ) : null}
              <button
                type="button"
                disabled={cancel.isPending}
                onClick={() => confirm('Cancel this rider booking?') && cancel.mutate()}
                className={cn(btn, 'border border-red-200 text-red-700')}
              >
                Cancel rider
              </button>
            </div>
          ) : null}
        </div>
      ) : paid && !closed ? (
        <div className="space-y-2">
          <div className="space-y-2 rounded-xl border border-red-200 bg-white p-3">
            <p className="text-xs font-semibold text-forest">Delhivery Local (Direct Intracity)</p>
            <p className="text-[0.7rem] text-[var(--nc-ink-soft)]">
              Book in the Delhivery Direct app → Local Delivery → Business mode (Central Wallet, not
              COD). Then paste the order ID here.
            </p>
            <input
              value={dlId}
              onChange={(e) => setDlId(e.target.value)}
              placeholder="Delhivery Direct order ID"
              className="w-full rounded-xl border border-forest/15 px-3 py-2 text-sm"
            />
            <input
              value={dlTrack}
              onChange={(e) => setDlTrack(e.target.value)}
              placeholder="Tracking link (optional, https://…)"
              className="w-full rounded-xl border border-forest/15 px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={bookDelhiveryLocal.isPending || !dlId.trim()}
              onClick={() => bookDelhiveryLocal.mutate()}
              className={cn(btn, 'w-full bg-red-700 text-white')}
            >
              Save Delhivery Local booking
            </button>
          </div>
          <button
            type="button"
            disabled={bookBorzo.isPending}
            onClick={() => bookBorzo.mutate()}
            className={cn(btn, 'w-full bg-violet-700 text-white')}
          >
            Book Borzo rider
          </button>
          <p className="text-center text-[0.7rem] text-[var(--nc-ink-soft)]">
            or use your own rider
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={riderName}
              onChange={(e) => setRiderName(e.target.value)}
              placeholder="Rider name"
              className="rounded-xl border border-forest/15 px-3 py-2 text-sm"
            />
            <input
              value={riderPhone}
              onChange={(e) => setRiderPhone(e.target.value)}
              placeholder="Rider phone"
              inputMode="tel"
              className="rounded-xl border border-forest/15 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            disabled={book.isPending}
            onClick={() => book.mutate()}
            className={cn(btn, 'w-full border border-forest/20 text-forest')}
          >
            Assign own rider (out for delivery)
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** Check payment · Mark delivered · Cancel / refund — the only ways to move an order by hand. */
export function AdminOrderQuickActions({
  order,
  onDeleted,
}: {
  order: StoreOrder;
  onDeleted?: () => void;
}) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [refundMoney, setRefundMoney] = useState(true);
  const unpaid = order.paymentStatus === 'PENDING' || order.paymentStatus === 'FAILED';
  const tookMoney = order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIAL';
  const closed = order.status === 'DELIVERED' || order.status === 'CANCELLED';
  const canDeliver = !closed && order.status !== 'PENDING';
  const canDelete =
    order.status === 'CANCELLED' &&
    (order.paymentStatus === 'PENDING' || order.paymentStatus === 'FAILED') &&
    !order.delhiveryWaybill &&
    !order.trackingNumber;
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: () => adminApi.deleteOrder(order.id),
    onSuccess: (r) => {
      toast.success(`Order ${r.orderNumber} deleted`);
      onDeleted?.();
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-order-alerts'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not delete'),
  });

  const sync = useOrderAction(
    order.id,
    () => adminApi.syncPayment(order.id),
    (r) =>
      r.result === 'paid'
        ? 'Payment found — order confirmed'
        : r.result === 'unpaid'
          ? 'No payment received yet'
          : 'Could not check the gateway — try again',
  );
  const deliver = useOrderAction(
    order.id,
    () => adminApi.markDelivered(order.id),
    () => 'Marked delivered',
  );
  const cancel = useOrderAction(
    order.id,
    () =>
      adminApi.refundOrder(order.id, {
        refundMoney: tookMoney ? refundMoney : false,
        reason: reason.trim() || undefined,
      }),
    (r) => {
      setCancelOpen(false);
      if (r.refund) return `Cancelled · refund ${formatInr(r.refund.amount)} started`;
      if (r.manualRefundNeeded) return 'Cancelled · refund the customer manually from the gateway';
      return 'Order cancelled';
    },
  );

  if (closed && !(order.status === 'CANCELLED' && (order.cancelReason || canDelete))) return null;

  return (
    <section className="space-y-2 rounded-2xl border border-forest/10 bg-white p-4 shadow-sm">
      {order.status === 'CANCELLED' && order.cancelReason ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-900">
          Cancelled: {order.cancelReason}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {unpaid && order.status !== 'DELIVERED' ? (
          <button
            type="button"
            disabled={sync.isPending}
            onClick={() => sync.mutate()}
            className={cn(btn, 'border border-forest/20 text-forest')}
          >
            <RefreshCw size={14} className={sync.isPending ? 'animate-spin' : ''} /> Check payment
          </button>
        ) : null}
        {canDeliver ? (
          <button
            type="button"
            disabled={deliver.isPending}
            onClick={() =>
              confirm(
                order.paymentMode === 'COD' && (order.codBalanceDue ?? 0) > 0
                  ? `Mark delivered? This also records ${formatInr(order.codBalanceDue ?? 0)} COD cash as collected.`
                  : 'Mark this order delivered?',
              ) && deliver.mutate()
            }
            className={cn(btn, 'bg-forest text-white')}
          >
            <CheckCircle2 size={14} /> Mark delivered
          </button>
        ) : null}
        {!closed ? (
          <button
            type="button"
            onClick={() => setCancelOpen((v) => !v)}
            className={cn(btn, 'border border-red-200 text-red-700')}
          >
            <XCircle size={14} /> Cancel order
          </button>
        ) : null}
        {canDelete ? (
          <button
            type="button"
            disabled={del.isPending}
            onClick={() =>
              confirm(
                `Delete order ${order.orderNumber}?\n\nIt was cancelled and never paid. This removes it for good.`,
              ) && del.mutate()
            }
            className={cn(btn, 'border border-red-200 text-red-700')}
          >
            <Trash2 size={14} /> {del.isPending ? 'Deleting…' : 'Delete order'}
          </button>
        ) : null}
      </div>

      {cancelOpen && !closed ? (
        <div className="space-y-2 rounded-xl border border-red-200 bg-red-50/50 p-3">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (shown in order history)"
            className="w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-sm"
          />
          {tookMoney ? (
            <label className="flex items-start gap-2 text-xs text-red-950">
              <input
                type="checkbox"
                checked={refundMoney}
                onChange={(e) => setRefundMoney(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Refund{' '}
                {formatInr(
                  order.paymentMode === 'COD' ? (order.codPrepaidAmount ?? 0) : order.total,
                )}{' '}
                paid online to the customer now (Razorpay). Untick if you already refunded another
                way.
              </span>
            </label>
          ) : null}
          <p className="text-[0.7rem] text-red-900/80">
            Stock goes back to inventory. Courier / rider bookings are cancelled.
          </p>
          <button
            type="button"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate()}
            className={cn(btn, 'w-full bg-red-600 text-white')}
          >
            {cancel.isPending
              ? 'Cancelling…'
              : tookMoney && refundMoney
                ? 'Cancel & refund'
                : 'Cancel order'}
          </button>
        </div>
      ) : null}
    </section>
  );
}
