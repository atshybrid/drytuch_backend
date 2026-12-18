import { cn } from '@/lib/utils';

const PAYMENT_TONE: Record<string, string> = {
  ok: 'bg-emerald-100 text-emerald-900 ring-emerald-200',
  warn: 'bg-amber-100 text-amber-950 ring-amber-200',
  bad: 'bg-red-100 text-red-900 ring-red-200',
  muted: 'bg-slate-100 text-slate-700 ring-slate-200',
};

const STATUS_TONE: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-900',
  CONFIRMED: 'bg-blue-50 text-blue-900',
  PROCESSING: 'bg-indigo-50 text-indigo-900',
  SHIPPED: 'bg-violet-50 text-violet-900',
  DELIVERED: 'bg-emerald-50 text-emerald-900',
  CANCELLED: 'bg-slate-100 text-slate-600',
};

export function PaymentBadge({
  paymentStatus,
  tone,
  label,
  compact,
}: {
  paymentStatus: string;
  tone?: string;
  label?: string;
  compact?: boolean;
}) {
  const t =
    tone ??
    (paymentStatus === 'PAID' || paymentStatus === 'PARTIAL'
      ? 'ok'
      : paymentStatus === 'FAILED'
        ? 'bad'
        : paymentStatus === 'PENDING'
          ? 'warn'
          : 'muted');
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        PAYMENT_TONE[t] ?? PAYMENT_TONE.muted,
        compact && 'text-[10px]',
      )}
    >
      {label ?? paymentStatus}
    </span>
  );
}

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold',
        STATUS_TONE[status] ?? 'bg-slate-100 text-slate-700',
      )}
    >
      {status}
    </span>
  );
}

export function PaymentModeChip({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-[#0C2451]/10 px-2 py-1 text-[11px] font-semibold text-[#0C2451]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#3395FF]" />
      {label ?? 'Razorpay · Online'}
    </span>
  );
}
