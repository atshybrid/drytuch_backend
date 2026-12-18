'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, BellRing, Package, Radio, Search } from 'lucide-react';
import { useAdminOrderAlertsContext } from '@/components/admin/admin-order-alerts-provider';
import { adminApi } from '@/lib/api/admin';
import { formatInr, cn } from '@/lib/utils';
import { ApiError } from '@/lib/api/client';
import type { StoreOrder } from '@/lib/api/types';
import { toast } from 'sonner';
import { AdminOrderWorkspace } from '@/components/admin/admin-order-workspace';
import { AdminOrderPaymentPanel } from '@/components/admin/admin-order-payment-panel';
import { AdminOrderListPreview } from '@/components/admin/admin-order-products';
import {
  ORDER_QUEUES,
  listSummary,
  isFulfillmentPaid,
  matchesQueue,
  type OrderQueue,
  orderNextStep,
  NEXT_STEP_TONE_CLASS,
} from '@/lib/admin-order-queue';

const STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
const STATUS_LABEL: Record<string, string> = {
  CONFIRMED: 'Confirmed (not packed)',
  PROCESSING: 'Packed',
  SHIPPED: 'Shipped',
};

function fmtWhen(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function queueAccent(o: StoreOrder): string {
  if (!isFulfillmentPaid(o)) return 'border-l-amber-400';
  if (o.delhiveryWaybill || o.trackingNumber) return 'border-l-violet-500';
  if (o.status === 'DELIVERED') return 'border-l-emerald-500';
  if (o.packageWeightKg || o.status === 'PROCESSING') return 'border-l-blue-500';
  return 'border-l-forest/30';
}

export default function AdminOrdersPage() {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const { enabled: alertsOn, browserOk, enableBrowserNotifications } = useAdminOrderAlertsContext();
  const initialQueue = searchParams.get('queue');
  const [search, setSearch] = useState('');
  const [queue, setQueue] = useState<OrderQueue>(() => {
    if (initialQueue && ORDER_QUEUES.some((q) => q.id === initialQueue)) {
      return initialQueue as OrderQueue;
    }
    return 'all';
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [newStatus, setNewStatus] = useState('PROCESSING');

  const { data, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ['admin-orders', search],
    queryFn: () =>
      adminApi.orders({
        search: search || undefined,
        limit: 100,
      }),
    refetchInterval: 12_000,
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['admin-order', selected],
    queryFn: () => adminApi.order(selected!),
    enabled: Boolean(selected),
    refetchInterval: 5_000,
  });

  const {
    data: rzp,
    refetch: refetchRzp,
    isFetching: rzpLoading,
  } = useQuery({
    queryKey: ['admin-order-razorpay', selected],
    queryFn: () => adminApi.orderRazorpay(selected!),
    enabled: Boolean(selected),
    refetchInterval: 15_000,
  });

  const { data: shipEstimate } = useQuery({
    queryKey: ['shipment-estimate', selected],
    queryFn: () => adminApi.shipmentEstimate(selected!),
    enabled: Boolean(selected),
  });

  const allOrders = data?.orders ?? [];
  const queueCounts = useMemo(() => listSummary(allOrders), [allOrders]);
  const orders = useMemo(() => allOrders.filter((o) => matchesQueue(o, queue)), [allOrders, queue]);

  const selectOrder = useCallback((o: StoreOrder, openMobile = false) => {
    setSelected(o.id);
    setNewStatus(
      ['CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(o.status) ? o.status : 'PROCESSING',
    );
    setTrackingNumber(o.trackingNumber ?? o.delhiveryWaybill ?? '');
    if (openMobile) setMobileDetailOpen(true);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 980px)');
    const apply = () => setIsMobile(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    if (isLoading || orders.length === 0) return;
    if (isMobile) return;
    if (!selected || !orders.some((o) => o.id === selected)) {
      selectOrder(orders[0]);
    }
  }, [isLoading, orders, selected, selectOrder, isMobile]);

  const update = useMutation({
    mutationFn: () =>
      adminApi.updateOrderStatus(selected!, {
        status: newStatus,
        trackingNumber: trackingNumber || undefined,
      }),
    onSuccess: () => {
      toast.success('Order updated');
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-order', selected] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const refund = useMutation({
    mutationFn: () => adminApi.refundOrder(selected!),
    onSuccess: () => {
      toast.success('Refunded');
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-order', selected] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Refund failed'),
  });

  const collectCod = useMutation({
    mutationFn: () => adminApi.collectCodBalance(selected!),
    onSuccess: () => {
      toast.success('COD balance marked collected');
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-order', selected] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not update'),
  });

  const order = detail?.order;
  // Keep the status picker in step after actions (rider booked, delivered…).
  useEffect(() => {
    if (order?.status)
      setNewStatus(
        ['CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(order.status) ? order.status : 'PROCESSING',
      );
  }, [order?.id, order?.status]);
  const pickupLocations = shipEstimate?.pickupLocations ?? [];
  const unpaidSelected = order && !isFulfillmentPaid(order);

  const rzpOrder = rzp?.razorpayOrder as
    | { status: string; amountPaid: number; amount: number }
    | undefined;
  const rzpPayments = (rzp?.payments ?? []) as Array<{
    id: string;
    status: string;
    method: string;
    amount: number;
  }>;

  const statusControls = (
    <div className="rounded-2xl border border-forest/10 bg-white p-4 shadow-sm">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
        Change status by hand
      </p>
      <p className="mb-2 text-[0.7rem] text-[var(--nc-ink-soft)]">
        Payment, delivery and cancel are handled above — use this only for packing (PROCESSING) or a
        tracking ID from another courier.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <select
          value={newStatus}
          onChange={(e) => setNewStatus(e.target.value)}
          className="rounded-xl border border-forest/15 px-3 py-2 text-sm"
        >
          {STATUSES.filter((s) => s !== 'CANCELLED' && s !== 'DELIVERED' && s !== 'PENDING').map(
            (s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s] ?? s}
              </option>
            ),
          )}
        </select>
        <input
          value={trackingNumber}
          onChange={(e) => setTrackingNumber(e.target.value)}
          placeholder="Tracking ID"
          className="rounded-xl border border-forest/15 px-3 py-2 text-sm"
        />
      </div>
      <button
        type="button"
        onClick={() => update.mutate()}
        className="mt-2 w-full rounded-full border border-forest/20 py-2 text-sm font-semibold text-forest"
      >
        Save status
      </button>
    </div>
  );

  return (
    <div className="flex flex-col gap-3 pb-2 lg:h-[calc(100dvh-var(--nc-topbar-h)-var(--nc-bottomnav-h)-2rem)] lg:min-h-0">
      <header className="flex flex-wrap items-center justify-between gap-3 px-0.5">
        <div>
          <h1
            className="text-xl font-bold lg:text-2xl"
            style={{ fontFamily: 'var(--font-archivo)' }}
          >
            {mobileDetailOpen ? 'Order detail' : 'Orders'}
          </h1>
          {!mobileDetailOpen ? (
            <p className="mt-0.5 flex items-center gap-2 text-sm text-[var(--nc-ink-soft)]">
              <Radio size={14} className="text-emerald-500" />
              {queueCounts.paid} paid · {queueCounts.unpaid} unpaid
            </p>
          ) : null}
        </div>
        {!mobileDetailOpen ? (
          <button
            type="button"
            onClick={() => void enableBrowserNotifications()}
            className={cn(
              'hidden items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold min-[981px]:inline-flex',
              alertsOn && browserOk
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-[var(--nc-line)] bg-[var(--nc-panel)]',
            )}
          >
            <BellRing size={15} />
            {alertsOn && browserOk ? 'Alerts on' : 'Alerts'}
          </button>
        ) : null}
      </header>

      {!mobileDetailOpen ? (
        <>
          <div className="adm-chips flex flex-wrap gap-2" role="tablist" aria-label="Order queues">
            {ORDER_QUEUES.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setQueue(q.id)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs font-semibold transition',
                  queue === q.id
                    ? 'bg-[var(--nc-ochre)] text-[var(--nc-ink)]'
                    : 'bg-[var(--nc-panel)] text-[var(--nc-ink)] ring-1 ring-[var(--nc-line)]',
                )}
              >
                {q.label}
                <span className="ml-1 opacity-70">{queueCounts[q.id]}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-[var(--nc-ink-soft)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order, customer, phone…"
              className="w-full rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] py-2.5 pl-10 pr-3 text-sm"
            />
          </div>
        </>
      ) : null}

      <div
        className={cn(
          'grid min-h-0 flex-1 gap-0 overflow-hidden rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] lg:grid-cols-5',
          !mobileDetailOpen && 'lg:min-h-0',
        )}
      >
        <div
          className={cn(
            'overflow-y-auto border-[var(--nc-line)] lg:col-span-2 lg:border-r',
            mobileDetailOpen && 'hidden lg:block',
          )}
        >
          {isLoading ? (
            <p className="p-8 text-center text-sm text-[var(--nc-ink-soft)]">Loading orders…</p>
          ) : orders.length === 0 ? (
            <p className="p-8 text-center text-sm text-[var(--nc-ink-soft)]">
              No orders in this queue
            </p>
          ) : (
            <ul className="divide-y divide-[var(--nc-line)]">
              {orders.map((o) => (
                <li key={o.id}>
                  {/* div, not button: the row holds product-thumb zoom buttons (no nested buttons). */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-pressed={selected === o.id}
                    onClick={() => selectOrder(o, isMobile)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectOrder(o, isMobile);
                      }
                    }}
                    className={cn(
                      'w-full cursor-pointer border-l-4 px-4 py-3.5 text-left transition active:bg-[var(--nc-paper)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--nc-ink)]',
                      queueAccent(o),
                      selected === o.id && !isMobile
                        ? 'bg-[var(--nc-paper)] ring-1 ring-inset ring-[var(--nc-line)]'
                        : 'hover:bg-[var(--nc-paper)]/80',
                    )}
                  >
                    {(() => {
                      const step = orderNextStep(o);
                      const isCod = o.paymentMethod === 'COD' || o.paymentMode === 'COD';
                      const payLabel =
                        o.paymentStatus === 'REFUNDED'
                          ? 'Refunded'
                          : isCod
                            ? 'COD'
                            : o.paymentStatus === 'PAID'
                              ? 'Paid online'
                              : 'Not paid';
                      return (
                        <>
                          <div className="flex items-baseline justify-between gap-3">
                            <p className="min-w-0 truncate text-[0.95rem] font-semibold">
                              {o.customerName}
                            </p>
                            <p className="shrink-0 text-[0.95rem] font-bold tabular-nums">
                              {formatInr(o.total)}
                            </p>
                          </div>
                          <p className="mt-0.5 truncate text-[0.72rem] text-[var(--nc-ink-soft)]">
                            {o.orderNumber} · {fmtWhen(o.createdAt)} · {payLabel}
                            {o.deliveryMethod === 'SAME_DAY' ? ' · Same-day' : ''}
                          </p>
                          <p className="mt-2 flex items-center gap-2">
                            <span
                              className={cn(
                                'shrink-0 rounded-full px-2.5 py-1 text-[0.72rem] font-semibold',
                                NEXT_STEP_TONE_CLASS[step.tone],
                              )}
                            >
                              {step.label}
                            </span>
                            <span className="min-w-0 truncate text-[0.72rem] text-[var(--nc-ink-soft)]">
                              {step.hint}
                            </span>
                          </p>
                        </>
                      );
                    })()}
                    <AdminOrderListPreview order={o} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div
          className={cn(
            'min-h-0 overflow-hidden bg-[var(--nc-panel)] lg:col-span-3',
            isMobile && !mobileDetailOpen && 'hidden',
            isMobile &&
              mobileDetailOpen &&
              'fixed inset-0 z-[140] flex flex-col bg-[var(--nc-panel)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]',
          )}
        >
          {isMobile && mobileDetailOpen ? (
            <div className="flex items-center gap-3 border-b border-[var(--nc-line)] px-4 py-3">
              <button
                type="button"
                onClick={() => setMobileDetailOpen(false)}
                className="flex items-center gap-1 text-sm font-semibold text-[var(--nc-ochre-deep)]"
              >
                <ArrowLeft size={18} />
                Back to list
              </button>
            </div>
          ) : null}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {!selected ? (
              <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 p-8 text-center text-[var(--nc-ink-soft)]">
                <Package size={40} className="opacity-30" />
                <p className="text-sm">Select an order to manage</p>
              </div>
            ) : detailLoading && !order ? (
              <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 p-8 text-center text-[var(--nc-ink-soft)]">
                <Package size={40} className="animate-pulse opacity-30" />
                <p className="text-sm">Loading order…</p>
              </div>
            ) : order ? (
              <AdminOrderWorkspace
                onDeleted={() => {
                  setSelected(null);
                  setMobileDetailOpen(false);
                }}
                order={order}
                unpaid={Boolean(unpaidSelected)}
                pickupLocations={pickupLocations}
                packageEstimate={shipEstimate?.estimatedFromProducts}
                onFulfilled={(waybill) => {
                  setTrackingNumber(waybill);
                  setNewStatus('SHIPPED');
                }}
                onRefund={() => confirm('Refund this order?') && refund.mutate()}
                onCollectCod={() => collectCod.mutate()}
                statusControls={statusControls}
                rzpPanel={
                  <AdminOrderPaymentPanel
                    order={order}
                    loading={rzpLoading}
                    onRefresh={() => void refetchRzp()}
                    dashboardUrl={
                      typeof rzp?.dashboardUrl === 'string' ? rzp.dashboardUrl : undefined
                    }
                    rzpOrder={rzpOrder}
                    payments={rzpPayments}
                  />
                }
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-[var(--nc-ink-soft)]">
                <p className="text-sm">Order not found</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
