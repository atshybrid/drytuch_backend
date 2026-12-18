'use client';

import { Check, CreditCard, Package, Truck, CircleCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StoreOrder } from '@/lib/api/types';
import { isFulfillmentPaid } from '@/lib/admin-order-queue';

type StepState = 'done' | 'current' | 'upcoming' | 'failed';

type FlowStep = {
  id: string;
  label: string;
  hint: string;
  state: StepState;
};

function deriveFlowSteps(order: StoreOrder): FlowStep[] {
  const { paymentStatus, status } = order;
  const paid = isFulfillmentPaid(order);
  const failed = paymentStatus === 'FAILED' || paymentStatus === 'REFUNDED';
  const cancelled = status === 'CANCELLED';
  const shipped = status === 'SHIPPED' || Boolean(order.delhiveryWaybill || order.trackingNumber);
  const delivered = status === 'DELIVERED';
  const processing = status === 'PROCESSING';
  const confirmed = status === 'CONFIRMED' || processing || shipped || delivered;

  if (cancelled) {
    return [
      {
        id: 'payment',
        label: 'Payment',
        hint: paid ? 'Was paid' : 'Not paid',
        state: paid ? 'done' : failed ? 'failed' : 'upcoming',
      },
      {
        id: 'cancelled',
        label: 'Cancelled',
        hint: 'Order cancelled / refunded',
        state: 'failed',
      },
    ];
  }

  const paymentState: StepState = failed ? 'failed' : paid ? 'done' : 'current';

  let confirmState: StepState = 'upcoming';
  if (paid && confirmed) confirmState = 'done';
  else if (paid && !confirmed) confirmState = 'current';

  let packState: StepState = 'upcoming';
  if (processing || shipped || delivered) packState = 'done';
  else if (confirmed && paid) packState = 'current';

  let shipState: StepState = 'upcoming';
  if (delivered || shipped) shipState = delivered ? 'done' : 'current';
  else if (paid && (processing || (confirmed && !order.delhiveryWaybill))) shipState = 'current';

  let deliverState: StepState = 'upcoming';
  if (delivered) deliverState = 'done';
  else if (shipped) deliverState = 'current';

  return [
    {
      id: 'payment',
      label: 'Payment',
      hint: paid ? 'Received' : failed ? 'Failed / refunded' : 'Not paid yet',
      state: paymentState,
    },
    {
      id: 'confirm',
      label: 'Confirm',
      hint: confirmed ? 'Order confirmed' : 'After payment',
      state: confirmState,
    },
    {
      id: 'pack',
      label: 'Pack',
      hint: processing ? 'Packing' : 'Not packed yet',
      state: packState,
    },
    {
      id: 'ship',
      label: 'Ship',
      hint: order.delhiveryWaybill
        ? `AWB ${order.delhiveryWaybill}`
        : shipped
          ? 'Shipped'
          : 'Not shipped yet',
      state: shipState,
    },
    {
      id: 'deliver',
      label: 'Deliver',
      hint: delivered ? 'Delivered to customer' : 'Not yet',
      state: deliverState,
    },
  ];
}

const ICONS = [CreditCard, CircleCheck, Package, Truck, Check];

export function AdminOrderFlowStepper({ order }: { order: StoreOrder }) {
  const steps = deriveFlowSteps(order);
  const currentIdx = steps.findIndex((s) => s.state === 'current');
  return (
    <div className="rounded-2xl border border-forest/10 bg-white p-5 shadow-sm">
      <p className="text-sm font-semibold text-forest">Progress</p>

      <div className="mt-4 flex items-start justify-between gap-1">
        {steps.map((step, idx) => {
          const Icon = ICONS[idx] ?? Check;
          const isLast = idx === steps.length - 1;
          const lineDone = step.state === 'done' || (currentIdx > idx && currentIdx >= 0);

          return (
            <div key={step.id} className="flex min-w-0 flex-1 flex-col items-center">
              <div className="relative flex w-full items-center justify-center">
                {!isLast && (
                  <span
                    className={cn(
                      'absolute left-[calc(50%+18px)] right-[calc(-50%+18px)] top-1/2 h-0.5 -translate-y-1/2',
                      lineDone ? 'bg-emerald-400' : 'bg-forest/15',
                    )}
                  />
                )}
                <span
                  className={cn(
                    'relative z-10 flex size-9 items-center justify-center rounded-full border-2',
                    step.state === 'done' && 'border-emerald-500 bg-emerald-500 text-white',
                    step.state === 'current' && 'border-forest bg-forest text-sand shadow-md',
                    step.state === 'upcoming' && 'border-forest/20 bg-white text-muted',
                    step.state === 'failed' && 'border-red-400 bg-red-50 text-red-700',
                  )}
                >
                  {step.state === 'done' ? <Check size={16} strokeWidth={3} /> : <Icon size={16} />}
                </span>
              </div>
              <p
                className={cn(
                  'mt-2 text-center text-[11px] font-bold uppercase tracking-wide',
                  step.state === 'current' ? 'text-forest' : 'text-muted',
                )}
              >
                {step.label}
              </p>
              <p className="mt-0.5 line-clamp-2 text-center text-[10px] leading-tight text-muted">
                {step.hint}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
