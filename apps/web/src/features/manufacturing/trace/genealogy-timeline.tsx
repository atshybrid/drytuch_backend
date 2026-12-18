'use client';

import { cn } from '@/lib/utils';
import {
  ArrowDown,
  Box,
  Droplets,
  Factory,
  Package,
  ShoppingCart,
  Truck,
  Warehouse,
} from 'lucide-react';

export type GenealogyStep = {
  order: number;
  kind: string;
  title: string;
  refNo: string;
  description?: string;
  date?: string | null;
  status?: string | null;
  entityId?: string;
  metrics?: Array<{ label: string; value: string }>;
};

export type GenealogyData = {
  anchor?: { kind: string; refNo: string; label: string };
  direction?: string;
  path?: string;
  summary?: string;
  steps?: GenealogyStep[];
  stats?: { sourceCount: number; hopCount: number; salesDispatchCount: number };
};

const KIND_STYLES: Record<
  string,
  { border: string; bg: string; text: string; icon: typeof Package }
> = {
  GRN: { border: 'border-sky-300', bg: 'bg-sky-50/80', text: 'text-sky-900', icon: Truck },
  HONEY_CAN: { border: 'border-amber-300', bg: 'bg-amber-50/80', text: 'text-amber-950', icon: Droplets },
  RAW_LOT: { border: 'border-amber-400', bg: 'bg-amber-50', text: 'text-amber-950', icon: Warehouse },
  TANK_POUR: { border: 'border-orange-300', bg: 'bg-orange-50/70', text: 'text-orange-950', icon: ArrowDown },
  TANK_LOT: { border: 'border-violet-300', bg: 'bg-violet-50/70', text: 'text-violet-950', icon: Droplets },
  PACKING_RUN: { border: 'border-indigo-300', bg: 'bg-indigo-50/70', text: 'text-indigo-950', icon: Factory },
  FG_BATCH: { border: 'border-emerald-400', bg: 'bg-emerald-50', text: 'text-emerald-950', icon: Package },
  WORK_ORDER: { border: 'border-stone-300', bg: 'bg-stone-50', text: 'text-stone-900', icon: Factory },
  SALES_DISPATCH: { border: 'border-rose-300', bg: 'bg-rose-50/70', text: 'text-rose-950', icon: ShoppingCart },
};

function fmtDate(iso?: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function pathLabel(path?: string) {
  if (path === 'HONEY') return 'Honey path';
  if (path === 'WORK_ORDER') return 'Work order path';
  if (path === 'MIXED') return 'Mixed path';
  return 'Trace';
}

export function GenealogyTimeline({
  data,
  loading,
  emptyMessage = 'Select a batch or raw lot to view the full chain.',
}: {
  data?: GenealogyData | null;
  loading?: boolean;
  emptyMessage?: string;
}) {
  const steps = data?.steps ?? [];

  if (loading) {
    return <p className="text-sm text-stone-500 py-8 text-center">Building genealogy chain…</p>;
  }

  if (!steps.length) {
    return <p className="text-sm text-stone-500 py-8 text-center">{emptyMessage}</p>;
  }

  return (
    <div className="space-y-4">
      {data?.summary ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-sm">
          <p className="font-semibold text-emerald-950">{pathLabel(data.path)}</p>
          <p className="text-emerald-800/90 text-xs mt-0.5">{data.summary}</p>
          {data.anchor ? (
            <p className="text-2xs text-emerald-700 mt-1 font-mono">
              Anchor: {data.anchor.refNo} · {data.anchor.label}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="relative pl-2">
        {steps.map((step, i) => {
          const style = KIND_STYLES[step.kind] ?? {
            border: 'border-stone-200',
            bg: 'bg-white',
            text: 'text-stone-900',
            icon: Box,
          };
          const Icon = style.icon;
          const isLast = i === steps.length - 1;

          return (
            <div key={`${step.kind}-${step.refNo}-${i}`} className="relative flex gap-3 pb-6">
              {!isLast ? (
                <span
                  className="absolute left-[15px] top-9 bottom-0 w-0.5 bg-gradient-to-b from-stone-300 to-stone-100"
                  aria-hidden
                />
              ) : null}
              <div
                className={cn(
                  'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 bg-white',
                  style.border,
                  style.text,
                )}
              >
                <Icon size={14} aria-hidden />
              </div>
              <div
                className={cn(
                  'flex-1 min-w-0 rounded-xl border p-3 shadow-sm',
                  style.border,
                  style.bg,
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className={cn('text-2xs font-bold uppercase tracking-wide', style.text)}>
                      Step {step.order} · {step.title}
                    </p>
                    <p className="font-mono font-bold text-stone-900 mt-0.5 truncate">{step.refNo}</p>
                    {step.description ? (
                      <p className="text-xs text-stone-600 mt-0.5">{step.description}</p>
                    ) : null}
                  </div>
                  {step.status ? (
                    <span className="rounded-md bg-white/80 px-2 py-0.5 text-2xs font-semibold uppercase text-stone-600 border border-stone-200">
                      {step.status.replace(/_/g, ' ')}
                    </span>
                  ) : null}
                </div>
                {step.date ? (
                  <p className="text-2xs text-stone-500 mt-2">{fmtDate(step.date)}</p>
                ) : null}
                {step.metrics && step.metrics.length > 0 ? (
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    {step.metrics.map((m) => (
                      <div key={`${m.label}-${m.value}`} className="flex justify-between gap-2">
                        <dt className="text-stone-500">{m.label}</dt>
                        <dd className="font-medium text-stone-800 text-right">{m.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-2xs text-stone-400 text-center">
        Source → processing → finished goods → customer dispatch (when sold)
      </p>
    </div>
  );
}
