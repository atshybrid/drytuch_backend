'use client';

import { Bike, ChevronDown, Copy, MessageCircle, Phone, Radio, Truck } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreOrder } from '@/lib/api/types';
import { formatInr, cn } from '@/lib/utils';
import {
  isFulfillmentAheadOfPayment,
  NEXT_STEP_TONE_CLASS,
  orderNextStep,
  orderPaymentBadge,
} from '@/lib/admin-order-queue';
import { AdminOrderProducts } from '@/components/admin/admin-order-products';
import { AdminOrderPacking } from '@/components/admin/admin-order-packing';
import { AdminDelhiveryFulfillment } from '@/components/admin/admin-delhivery-fulfillment';
import { AdminOrderQuickActions, AdminSameDayPanel } from '@/components/admin/admin-order-actions';
import { AdminOrderFlowStepper } from '@/components/admin/admin-order-flow-stepper';

type Props = {
  order: StoreOrder;
  unpaid: boolean;
  /** Gateway method of the captured payment, e.g. "upi". */
  paidVia?: string;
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
  onDeleted?: () => void;
};

function Card({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="adm-group" style={{ padding: 16 }}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-[0.95rem] font-bold" style={{ fontFamily: 'var(--font-archivo)' }}>
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function copyText(label: string, value: string) {
  void navigator.clipboard.writeText(value).then(
    () => toast.success(`${label} copied`),
    () => toast.error('Could not copy'),
  );
}

export function AdminOrderWorkspace({
  order,
  unpaid,
  paidVia,
  pickupLocations,
  packageEstimate,
  rzpPanel,
  onFulfilled,
  onRefund,
  onCollectCod,
  statusControls,
  onDeleted,
}: Props) {
  const address = [
    order.shippingAddress,
    `${order.shippingCity}, ${order.shippingState} — ${order.shippingPincode}`,
  ]
    .filter(Boolean)
    .join('\n');
  const digits = order.customerPhone.replace(/\D/g, '');
  const waPhone = digits.length === 10 ? `91${digits}` : digits.startsWith('91') ? digits : digits;

  const closed = order.status === 'DELIVERED' || order.status === 'CANCELLED';
  const step = orderNextStep(order);
  const isCod = order.paymentMode === 'COD' || order.paymentMethod === 'COD';
  const refunded = order.paymentStatus === 'REFUNDED';
  const sameDay = order.deliveryMethod === 'SAME_DAY';
  const pay = orderPaymentBadge(order);
  const paidOnline = isCod
    ? (order.codPrepaidAmount ?? 0)
    : order.paymentStatus === 'PAID' || refunded
      ? order.total
      : 0;
  const cashDue =
    isCod && !unpaid && !refunded && order.status !== 'CANCELLED' ? (order.codBalanceDue ?? 0) : 0;
  const cashCollected =
    isCod && order.paymentStatus === 'PAID' ? Math.max(0, order.total - paidOnline) : 0;
  const bill: Array<[string, string]> = [
    ['Items', formatInr(order.subtotal)],
    ...(order.discountAmount > 0
      ? [
          [
            order.couponCode ? `Coupon ${order.couponCode}` : 'Discount',
            `−${formatInr(order.discountAmount)}`,
          ] as [string, string],
        ]
      : []),
    [
      sameDay ? 'Same-day delivery' : 'Delivery',
      order.shippingFee > 0 ? formatInr(order.shippingFee) : 'Free',
    ],
    ...((order.codHandlingCharge ?? 0) > 0
      ? [['COD charge', formatInr(order.codHandlingCharge ?? 0)] as [string, string]]
      : []),
    ...((order.prepaidDiscountAmount ?? 0) > 0
      ? [
          ['Online payment discount', `−${formatInr(order.prepaidDiscountAmount ?? 0)}`] as [
            string,
            string,
          ],
        ]
      : []),
  ];
  const deliveryHint = sameDay
    ? `Deliver on ${new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} by rider`
    : `By courier to ${order.shippingCity} ${order.shippingPincode}`;
  // "Mark delivered" only leads once the parcel is out; before that packing comes first.
  const actionsFirst = unpaid || closed || order.status === 'SHIPPED';
  const actions = <AdminOrderQuickActions order={order} onDeleted={onDeleted} />;
  const placed = new Date(order.createdAt).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <div className="flex h-full flex-col bg-[var(--nc-paper)]">
      <div className="flex-1 space-y-4 overflow-y-auto p-4 min-[981px]:p-5">
        <header>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                className="truncate text-[1.5rem] font-bold leading-tight"
                style={{ fontFamily: 'var(--font-archivo)' }}
              >
                {order.customerName}
              </h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[0.8rem] text-[var(--nc-ink-soft)]">
                <button
                  type="button"
                  onClick={() => copyText('Order number', order.orderNumber)}
                  className="inline-flex items-center gap-1 font-medium hover:text-[var(--nc-ink)]"
                  aria-label="Copy order number"
                >
                  {order.orderNumber}
                  <Copy size={12} />
                </button>
                <span>· {placed}</span>
              </p>
            </div>
            <p
              className="shrink-0 text-[1.5rem] font-bold tabular-nums leading-tight"
              style={{ fontFamily: 'var(--font-archivo)' }}
            >
              {formatInr(order.total)}
            </p>
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-2">
            <div
              className={cn(
                'rounded-2xl px-3.5 py-3',
                sameDay ? 'bg-violet-100 text-violet-950' : 'bg-slate-100 text-slate-800',
              )}
            >
              <dt className="text-[0.72rem] font-medium opacity-75">Delivery</dt>
              <dd>
                <span className="flex items-center gap-1.5 text-[1rem] font-bold leading-snug">
                  {sameDay ? <Bike size={18} /> : <Truck size={18} />}
                  {sameDay ? 'Same-day' : 'Standard'}
                </span>
                <span className="text-[0.78rem] opacity-85">{deliveryHint}</span>
              </dd>
            </div>
            <div className={cn('rounded-2xl px-3.5 py-3', pay.className)}>
              <dt className="text-[0.72rem] font-medium opacity-75">Payment</dt>
              <dd>
                <span className="block text-[1rem] font-bold leading-snug">{pay.label}</span>
                <span className="text-[0.78rem] opacity-85">
                  {paidOnline > 0
                    ? `${formatInr(paidOnline)} ${refunded ? 'was paid' : 'received'}${paidVia ? ` by ${paidVia.toUpperCase()}` : ' online'}`
                    : 'No money received yet'}
                </span>
              </dd>
            </div>
          </dl>

          <div
            className={cn('mt-3 rounded-2xl px-4 py-3', NEXT_STEP_TONE_CLASS[step.tone])}
            role="status"
          >
            <p className="text-[0.7rem] font-medium opacity-75">Next step</p>
            <p
              className="text-[1.1rem] font-bold leading-snug"
              style={{ fontFamily: 'var(--font-archivo)' }}
            >
              {step.label}
            </p>
            <p className="text-[0.82rem] opacity-85">{step.hint}</p>
          </div>

          {isFulfillmentAheadOfPayment(order) ? (
            <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
              This order is marked <strong>{order.status.toLowerCase()}</strong> but payment
              hasn&apos;t arrived. Wait for payment before packing or shipping.
            </p>
          ) : null}
        </header>

        {actionsFirst ? actions : null}

        <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
          <Card
            title="Customer"
            action={
              <button
                type="button"
                onClick={() =>
                  copyText('Address', `${order.customerName}\n${order.customerPhone}\n${address}`)
                }
                className="inline-flex items-center gap-1 rounded-full border border-[var(--nc-line)] px-2.5 py-1 text-xs font-semibold"
              >
                <Copy size={12} /> Copy address
              </button>
            }
          >
            <p className="text-[0.95rem] font-semibold">{order.customerName}</p>
            <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed">
              {address}
            </p>
            <button
              type="button"
              onClick={() => copyText('Email', order.customerEmail)}
              className="mt-1 max-w-full break-all text-left text-sm text-[var(--nc-ink-soft)] hover:text-[var(--nc-ink)]"
              aria-label={`Copy email ${order.customerEmail}`}
            >
              {order.customerEmail}
            </button>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={`tel:${order.customerPhone}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nc-paper)] px-3.5 py-2 text-sm font-semibold ring-1 ring-[var(--nc-line)]"
              >
                <Phone size={14} /> {order.customerPhone}
              </a>
              {waPhone.length >= 10 ? (
                <a
                  href={`https://wa.me/${waPhone}?text=${encodeURIComponent(`Hi ${order.customerName}, regarding your order ${order.orderNumber} from Nish Crafts.`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-200"
                >
                  <MessageCircle size={14} /> WhatsApp
                </a>
              ) : null}
            </div>
            {order.notes ? (
              <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
                <p className="text-xs font-semibold text-amber-900/70">Customer note</p>
                <p className="mt-0.5 whitespace-pre-wrap break-words">{order.notes}</p>
              </div>
            ) : null}
          </Card>

          <Card title="Bill">
            <dl className="space-y-1.5 text-sm tabular-nums">
              {bill.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 text-[var(--nc-ink-soft)]">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t border-[var(--nc-line)] pt-2 text-[0.95rem] font-bold">
                <dt>Total</dt>
                <dd>{formatInr(order.total)}</dd>
              </div>
              {paidOnline > 0 ? (
                <div className="flex justify-between gap-3 font-semibold text-emerald-800">
                  <dt>{refunded ? 'Refunded' : 'Paid online'}</dt>
                  <dd>{formatInr(paidOnline)}</dd>
                </div>
              ) : null}
              {cashCollected > 0 ? (
                <div className="flex justify-between gap-3 font-semibold text-emerald-800">
                  <dt>Cash collected</dt>
                  <dd>{formatInr(cashCollected)}</dd>
                </div>
              ) : null}
              {cashDue > 0 ? (
                <div className="flex justify-between gap-3 font-semibold text-amber-900">
                  <dt>Cash to collect</dt>
                  <dd>{formatInr(cashDue)}</dd>
                </div>
              ) : null}
            </dl>
            {isCod &&
            order.paymentStatus === 'PARTIAL' &&
            order.status !== 'CANCELLED' &&
            onCollectCod ? (
              <button
                type="button"
                onClick={onCollectCod}
                className="mt-3 w-full rounded-full bg-forest py-2.5 text-sm font-semibold text-white"
              >
                Mark {formatInr(order.codBalanceDue ?? 0)} cash collected
              </button>
            ) : null}
          </Card>
        </div>

        <AdminOrderProducts order={order} compact />

        {!closed ? (
          <>
            {order.deliveryMethod === 'SAME_DAY' ? (
              <AdminSameDayPanel order={order} />
            ) : (
              <>
                <Card title="1. Pack">
                  <AdminOrderPacking
                    orderId={order.id}
                    order={order}
                    disabled={unpaid}
                    estimate={packageEstimate}
                  />
                </Card>
                <AdminDelhiveryFulfillment
                  orderId={order.id}
                  order={order}
                  unpaid={unpaid}
                  pickupLocations={pickupLocations}
                  packageEstimate={packageEstimate}
                  onFulfilled={onFulfilled}
                />
              </>
            )}
          </>
        ) : null}

        {actionsFirst ? null : actions}

        <details className="adm-group group" style={{ padding: 0 }}>
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold">
            More details
            <ChevronDown size={16} className="transition group-open:rotate-180" />
          </summary>
          <div className="space-y-4 border-t border-[var(--nc-line)] p-4">
            <AdminOrderFlowStepper order={order} />
            {rzpPanel}
            {closed ? null : statusControls}
          </div>
        </details>
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-[var(--nc-line)] px-4 py-2 text-[0.7rem] text-[var(--nc-ink-soft)]">
        <span className="inline-flex items-center gap-1.5">
          <Radio size={12} className="animate-pulse text-emerald-500" />
          Updates live
        </span>
        <span>Updated {new Date(order.updatedAt ?? order.createdAt).toLocaleTimeString()}</span>
      </footer>
    </div>
  );
}
