'use client';

import { ChevronDown, Copy, MapPin, MessageCircle, Phone, Radio } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreOrder } from '@/lib/api/types';
import { formatInr, cn } from '@/lib/utils';
import {
  isFulfillmentAheadOfPayment,
  NEXT_STEP_TONE_CLASS,
  orderNextStep,
} from '@/lib/admin-order-queue';
import { AdminOrderProducts } from '@/components/admin/admin-order-products';
import { AdminOrderPacking } from '@/components/admin/admin-order-packing';
import { AdminDelhiveryFulfillment } from '@/components/admin/admin-delhivery-fulfillment';
import { AdminOrderQuickActions, AdminSameDayPanel } from '@/components/admin/admin-order-actions';
import { AdminOrderFlowStepper } from '@/components/admin/admin-order-flow-stepper';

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
  const payLine =
    order.paymentStatus === 'REFUNDED'
      ? 'Refunded'
      : isCod
        ? order.paymentStatus === 'PARTIAL'
          ? `COD · prepay ${formatInr(order.codPrepaidAmount ?? 0)} received, collect ${formatInr(order.codBalanceDue ?? 0)} cash`
          : 'COD · prepay not received yet'
        : order.paymentStatus === 'PAID'
          ? `Paid online · ${formatInr(order.total)}`
          : 'Not paid yet';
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
                {order.deliveryMethod === 'SAME_DAY' ? <span>· Same-day</span> : null}
              </p>
            </div>
            <p
              className="shrink-0 text-[1.5rem] font-bold tabular-nums leading-tight"
              style={{ fontFamily: 'var(--font-archivo)' }}
            >
              {formatInr(order.total)}
            </p>
          </div>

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

        <AdminOrderQuickActions order={order} onDeleted={onDeleted} />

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

        <AdminOrderProducts order={order} compact />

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
          <p className="flex items-start gap-2 text-sm leading-relaxed">
            <MapPin size={16} className="mt-0.5 shrink-0 text-[var(--nc-ink-soft)]" />
            <span className="whitespace-pre-line">{address}</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={`tel:${order.customerPhone}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nc-paper)] px-3 py-1.5 text-xs font-semibold ring-1 ring-[var(--nc-line)]"
            >
              <Phone size={12} /> {order.customerPhone}
            </a>
            {waPhone.length >= 10 ? (
              <a
                href={`https://wa.me/${waPhone}?text=${encodeURIComponent(`Hi ${order.customerName}, regarding your order ${order.orderNumber} from Nish Crafts.`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 ring-1 ring-emerald-200"
              >
                <MessageCircle size={12} /> WhatsApp
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => copyText('Email', order.customerEmail)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nc-paper)] px-3 py-1.5 text-xs font-semibold ring-1 ring-[var(--nc-line)]"
            >
              <Copy size={12} /> {order.customerEmail}
            </button>
          </div>
          {order.notes ? (
            <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
              <p className="text-xs font-semibold text-amber-900/70">Customer note</p>
              <p className="mt-0.5 whitespace-pre-wrap">{order.notes}</p>
            </div>
          ) : null}
        </Card>

        <Card title="Payment">
          <p className="text-sm font-medium">{payLine}</p>
          {unpaid ? (
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-950">
              {isCod
                ? "Customer hasn't paid the online prepay yet. Don't pack until it arrives."
                : "Customer opened checkout but didn't pay. Don't pack or ship yet."}
            </p>
          ) : null}
          {isCod && order.paymentStatus === 'PARTIAL' && onCollectCod ? (
            <button
              type="button"
              onClick={onCollectCod}
              className="mt-3 w-full rounded-full bg-forest py-2.5 text-sm font-semibold text-white"
            >
              Cash collected ({formatInr(order.codBalanceDue ?? 0)})
            </button>
          ) : null}
        </Card>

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
