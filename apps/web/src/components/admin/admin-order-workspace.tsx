'use client';

import { useState } from 'react';
import { Copy, CreditCard, MapPin, MessageCircle, Radio, Truck, User } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreOrder } from '@/lib/api/types';
import { formatInr, cn } from '@/lib/utils';
import {
  isFulfillmentAheadOfPayment,
  NEXT_STEP_TONE_CLASS,
  orderNextStep,
} from '@/lib/admin-order-queue';
import { OrderStatusBadge, PaymentBadge, PaymentModeChip } from '@/components/admin/payment-badge';
import { AdminOrderProducts } from '@/components/admin/admin-order-products';
import { AdminOrderPacking } from '@/components/admin/admin-order-packing';
import { AdminDelhiveryFulfillment } from '@/components/admin/admin-delhivery-fulfillment';
import { AdminOrderQuickActions, AdminSameDayPanel } from '@/components/admin/admin-order-actions';
import { AdminOrderFlowStepper } from '@/components/admin/admin-order-flow-stepper';

type Tab = 'fulfillment' | 'payment' | 'customer';

type Props = {
  order: StoreOrder;
  unpaid: boolean;
  pickupLocations: Array<{ id: string; name: string; isDefault: boolean }>;
  packageEstimate?: {
    weightKg: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
  };
  rzpPanel: React.ReactNode;
  onFulfilled: (waybill: string) => void;
  onRefund: () => void;
  onCollectCod?: () => void;
  statusControls: React.ReactNode;
};

function copyText(label: string, value: string) {
  void navigator.clipboard.writeText(value).then(
    () => toast.success(`${label} copied`),
    () => toast.error('Could not copy'),
  );
}

export function AdminOrderWorkspace({
  order,
  unpaid,
  pickupLocations,
  packageEstimate,
  rzpPanel,
  onFulfilled,
  onRefund,
  onCollectCod,
  statusControls,
}: Props) {
  const [tab, setTab] = useState<Tab>('fulfillment');
  const address = [
    order.shippingAddress,
    `${order.shippingCity}, ${order.shippingState} — ${order.shippingPincode}`,
  ]
    .filter(Boolean)
    .join('\n');
  const digits = order.customerPhone.replace(/\D/g, '');
  const waPhone = digits.length === 10 ? `91${digits}` : digits.startsWith('91') ? digits : digits;

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-forest/10 bg-linear-to-b from-white to-meadow/20 px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-xl text-forest">{order.orderNumber}</p>
              <button
                type="button"
                onClick={() => copyText('Order ID', order.orderNumber)}
                className="inline-flex size-8 items-center justify-center rounded-lg text-muted transition hover:bg-meadow/60 hover:text-forest"
                aria-label="Copy order number"
              >
                <Copy size={14} />
              </button>
            </div>
            <p className="text-sm text-muted">
              {order.customerName} · {formatInr(order.total)}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {order.deliveryMethod === 'SAME_DAY' ? (
              <span className="rounded-md bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-900">
                Same-day
              </span>
            ) : null}
            <OrderStatusBadge status={order.status} />
            <PaymentBadge
              paymentStatus={order.paymentStatus}
              tone={order.paymentStatusTone}
              label={
                order.paymentStatusLabel ??
                (order.paymentStatus === 'PAID' ? 'Paid' : order.paymentStatus)
              }
            />
          </div>
        </div>

        {isFulfillmentAheadOfPayment(order) ? (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            Status is <strong>{order.status}</strong> but payment is not received. Reset status to
            PENDING or wait for payment before packing or shipping.
          </div>
        ) : null}

        {(() => {
          const step = orderNextStep(order);
          return (
            <div
              className={cn('mt-3 rounded-xl px-3.5 py-3', NEXT_STEP_TONE_CLASS[step.tone])}
              role="status"
            >
              <p className="text-[0.7rem] font-medium opacity-75">Next step</p>
              <p
                className="text-[1.05rem] font-bold leading-snug"
                style={{ fontFamily: 'var(--font-archivo)' }}
              >
                {step.label}
              </p>
              <p className="text-[0.8rem] opacity-85">{step.hint}</p>
            </div>
          );
        })()}

        <div className="mt-4 flex gap-1 rounded-xl bg-meadow/40 p-1">
          {(
            [
              ['fulfillment', 'Fulfillment', Truck],
              ['payment', 'Payment', CreditCard],
              ['customer', 'Customer', User],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition',
                tab === id ? 'bg-white text-forest shadow-sm' : 'text-muted hover:text-forest',
              )}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        {tab === 'fulfillment' && (
          <>
            <AdminOrderFlowStepper order={order} />
            <AdminOrderProducts order={order} compact />
            <section className="overflow-hidden rounded-2xl border border-forest/10 bg-white p-5 shadow-sm">
              <AdminOrderPacking
                orderId={order.id}
                order={order}
                disabled={unpaid}
                estimate={packageEstimate}
              />
            </section>
            {order.deliveryMethod === 'SAME_DAY' ? (
              <AdminSameDayPanel order={order} />
            ) : order.status === 'CANCELLED' ? null : (
              <AdminDelhiveryFulfillment
                orderId={order.id}
                order={order}
                unpaid={unpaid}
                pickupLocations={pickupLocations}
                packageEstimate={packageEstimate}
                onFulfilled={onFulfilled}
              />
            )}
            <AdminOrderQuickActions order={order} />
            {order.status === 'DELIVERED' || order.status === 'CANCELLED' ? null : statusControls}
          </>
        )}

        {tab === 'payment' && (
          <div className="space-y-4">
            <div
              className={cn(
                'rounded-2xl border p-5',
                order.paymentStatus === 'PAID'
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : 'border-amber-200 bg-amber-50/40',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-forest">Payment status</p>
                <PaymentBadge
                  paymentStatus={order.paymentStatus}
                  tone={order.paymentStatusTone}
                  label={order.paymentStatusLabel ?? order.paymentStatus}
                />
              </div>
              <PaymentModeChip label={order.paymentModeLabel} />
              {order.paymentMode === 'COD' && order.paymentStatus === 'PARTIAL' ? (
                <p className="mt-3 rounded-lg bg-emerald-100/90 px-3 py-2 text-xs text-emerald-950">
                  Prepay received {formatInr(order.codPrepaidAmount ?? 0)} · Collect{' '}
                  {formatInr(order.codBalanceDue ?? 0)} cash on delivery, then mark collected.
                </p>
              ) : null}
              {unpaid ? (
                <p className="mt-3 rounded-lg bg-amber-100/90 px-3 py-2 text-xs text-amber-950">
                  {order.paymentMode === 'COD'
                    ? 'Awaiting COD prepay online (delivery fee or 5%). Do not pack until prepay shows PARTIAL.'
                    : 'Customer opened checkout but did not pay. Do not pack or ship until PAID.'}
                </p>
              ) : null}
              {order.paymentMode === 'COD' && order.paymentStatus === 'PARTIAL' && onCollectCod ? (
                <button
                  type="button"
                  onClick={onCollectCod}
                  className="mt-3 w-full rounded-full bg-forest py-2.5 text-sm font-semibold text-white"
                >
                  Mark COD cash collected
                </button>
              ) : null}
            </div>
            {rzpPanel}
          </div>
        )}

        {tab === 'customer' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-forest/10 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted">Customer</p>
              <p className="mt-2 text-lg font-semibold text-forest">{order.customerName}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copyText('Phone', order.customerPhone)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-meadow/30 px-3 py-1.5 text-xs font-semibold text-forest"
                >
                  <Copy size={12} /> {order.customerPhone}
                </button>
                <button
                  type="button"
                  onClick={() => copyText('Email', order.customerEmail)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-meadow/30 px-3 py-1.5 text-xs font-semibold text-forest"
                >
                  <Copy size={12} /> {order.customerEmail}
                </button>
                {waPhone.length >= 10 ? (
                  <a
                    href={`https://wa.me/${waPhone}?text=${encodeURIComponent(`Hi ${order.customerName}, regarding your order ${order.orderNumber} from Nish Crafts.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900"
                  >
                    <MessageCircle size={12} /> WhatsApp
                  </a>
                ) : null}
              </div>
            </div>

            <div className="rounded-2xl border border-forest/10 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted">
                  Delivery address
                </p>
                <button
                  type="button"
                  onClick={() => copyText('Address', `${order.customerName}\n${address}`)}
                  className="inline-flex items-center gap-1 rounded-full border border-forest/15 px-2.5 py-1 text-2xs font-semibold text-forest"
                >
                  <Copy size={11} /> Copy
                </button>
              </div>
              <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-slate-700">
                <MapPin size={16} className="mt-0.5 shrink-0 text-leaf" />
                <span className="whitespace-pre-line">{address}</span>
              </p>
            </div>

            {order.notes ? (
              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 px-4 py-3 text-sm text-amber-950">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-900/70">
                  Customer note
                </p>
                <p className="mt-1 whitespace-pre-wrap">{order.notes}</p>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-forest/10 bg-meadow/30 px-4 py-2 text-2xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Radio size={12} className="animate-pulse text-emerald-500" />
          Live · refreshes every 5s
        </span>
        <span>Updated {new Date(order.updatedAt ?? order.createdAt).toLocaleTimeString()}</span>
      </footer>
    </div>
  );
}
