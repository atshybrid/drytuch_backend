'use client';

import { Check } from 'lucide-react';
import type { StoreOrder } from '@/lib/api/types';
import { cn } from '@/lib/utils';
import {
  CUSTOMER_ORDER_STEPS,
  customerOrderStatus,
  type CustomerOrderTone,
} from '@/lib/customer-order-status';

const TONE: Record<CustomerOrderTone, string> = {
  wait: 'bg-amber-50 text-amber-950 ring-amber-200',
  progress: 'bg-meadow/60 text-forest ring-forest/10',
  done: 'bg-emerald-50 text-emerald-950 ring-emerald-200',
  off: 'bg-red-50 text-red-900 ring-red-200',
};

/** Big status line + the four delivery steps. */
export function CustomerOrderProgress({ order }: { order: StoreOrder }) {
  const st = customerOrderStatus(order);
  return (
    <div className={cn('rounded-2xl px-4 py-3.5 ring-1', TONE[st.tone])}>
      <p className="font-display text-[1.35rem] leading-tight">{st.label}</p>
      <p className="mt-0.5 text-[13px] opacity-85">{st.hint}</p>
      {st.step >= 0 ? (
        <ol className="mt-4 grid grid-cols-4 gap-1" aria-label="Delivery progress">
          {CUSTOMER_ORDER_STEPS.map((name, i) => {
            const done = i <= st.step;
            return (
              <li key={name} className="flex flex-col items-center gap-1.5 text-center">
                <span className="relative flex w-full items-center justify-center">
                  {i > 0 ? (
                    <span
                      className={cn(
                        'absolute right-1/2 top-1/2 h-0.5 w-full -translate-y-1/2',
                        done ? 'bg-forest' : 'bg-forest/15',
                      )}
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={cn(
                      'relative flex size-6 items-center justify-center rounded-full text-[11px] font-bold',
                      done ? 'bg-forest text-sand' : 'bg-white text-muted ring-1 ring-forest/15',
                    )}
                  >
                    {done ? <Check size={13} strokeWidth={3} /> : i + 1}
                  </span>
                </span>
                <span className={cn('text-[11px] leading-tight', done ? 'font-semibold' : 'text-muted')}>
                  {name}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
