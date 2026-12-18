'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';

type FlowVariant = 'child-purchase' | 'plant-sale' | 'child-outlet';

const FLOWS: Record<
  FlowVariant,
  { title: string; steps: Array<{ n: number; label: string; hint: string }> }
> = {
  'child-purchase': {
    title: 'Buying from factory',
    steps: [
      { n: 1, label: 'Request / PO', hint: 'Pick SKU + qty (see factory stock)' },
      { n: 2, label: 'Factory bill', hint: 'Plant invoice · factory stock OUT' },
      { n: 3, label: 'Gate exit', hint: 'Plant gate approved' },
      { n: 4, label: 'In transit (hold)', hint: 'Not in your depot yet' },
      { n: 5, label: 'Confirm IN', hint: 'Accept qty → depot stock' },
    ],
  },
  'plant-sale': {
    title: 'Selling to child company',
    steps: [
      { n: 1, label: 'Child PO', hint: 'From child depot desk' },
      { n: 2, label: 'Bill + batch', hint: 'Internal sale · factory OUT' },
      { n: 3, label: 'Gate exit', hint: 'Auto delivery ST' },
      { n: 4, label: 'To child (hold)', hint: 'Until they confirm IN' },
      { n: 5, label: 'Child inward', hint: 'Their Factory purchases' },
    ],
  },
  'child-outlet': {
    title: 'Shop stock (child company depot)',
    steps: [
      { n: 1, label: 'Shop asks', hint: 'Mobile' },
      { n: 2, label: 'Approve', hint: 'Depot send or factory order' },
      { n: 3, label: 'Factory inward', hint: 'Only if depot was short' },
      { n: 4, label: 'To shop', hint: 'Depot dispatch' },
      { n: 5, label: 'Shop IN', hint: 'Mobile receive' },
    ],
  },
};

/** Plant internal-child desk pipeline → 1-based flow step */
export function plantDeskPipelineStep(step?: string | null): number {
  switch (step) {
    case 'BILLED':
      return 2;
    case 'GATE_PENDING':
      return 3;
    case 'GATE_EXIT':
    case 'IN_TRANSIT':
      return 4;
    case 'CHILD_RECEIVED':
      return 5;
    default:
      return 2;
  }
}

export const PLANT_IC_STEP_LINKS: Record<number, string> = {
  1: '/manufacturing/trade/internal-orders',
  2: '/manufacturing/sales/internal/new',
  3: '/manufacturing/gate',
  4: '/manufacturing/sales/internal',
  5: '/manufacturing/trade/child/purchases',
};

export const CHILD_IC_STEP_LINKS: Record<number, string> = {
  1: '/manufacturing/trade/child/purchases?tab=create',
  2: '/manufacturing/trade/child/purchases',
  3: '/manufacturing/trade/child/purchases',
  4: '/manufacturing/trade/child/purchases',
  5: '/manufacturing/trade/child/purchases',
};

export function MfgIntercompanyFlowStrip({
  variant,
  activeStep,
  className,
  compact,
  stepLinks,
}: {
  variant: FlowVariant;
  /** 1-based step highlight */
  activeStep?: number;
  className?: string;
  compact?: boolean;
  /** Optional href per step number — makes the strip clickable navigation */
  stepLinks?: Partial<Record<number, string>>;
}) {
  const flow = FLOWS[variant];
  const defaultLinks =
    variant === 'plant-sale'
      ? PLANT_IC_STEP_LINKS
      : variant === 'child-purchase'
        ? CHILD_IC_STEP_LINKS
        : undefined;
  const links = stepLinks ?? defaultLinks;
  return (
    <div
      className={cn(
        'rounded-2xl border border-stone-200/80 bg-white shadow-sm',
        compact ? 'p-3' : 'p-4',
        className,
      )}
    >
      <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500 mb-2">{flow.title}</p>
      <ol className="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-1">
        {flow.steps.map((step, i) => {
          const isActive = activeStep === step.n;
          const isDone = activeStep != null && activeStep > step.n;
          const href = links?.[step.n];
          const inner = (
            <>
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums',
                  isActive && 'bg-emerald-700 text-white',
                  isDone && !isActive && 'bg-emerald-100 text-emerald-900',
                  !isActive && !isDone && 'bg-stone-200 text-stone-600',
                )}
              >
                {isDone && !isActive ? '✓' : step.n}
              </span>
              <div className="min-w-0 sm:w-full">
                <p className="text-sm font-semibold text-stone-900 leading-tight">{step.label}</p>
                {!compact ? (
                  <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">{step.hint}</p>
                ) : null}
              </div>
            </>
          );
          return (
            <li
              key={step.n}
              className={cn(
                'flex flex-1 min-w-0 items-start gap-2 rounded-xl border px-3 py-2 sm:flex-col sm:items-center sm:text-center sm:py-2.5',
                isActive && 'border-emerald-600 bg-emerald-50/90 ring-1 ring-emerald-600/20',
                isDone && !isActive && 'border-emerald-200 bg-emerald-50/40',
                !isActive && !isDone && 'border-stone-100 bg-stone-50/50',
                href && 'hover:border-emerald-400',
              )}
            >
              {href ? (
                <Link href={href} className="flex flex-1 min-w-0 items-start gap-2 sm:flex-col sm:items-center">
                  {inner}
                </Link>
              ) : (
                inner
              )}
              {i < flow.steps.length - 1 ? (
                <span className="hidden sm:block absolute" aria-hidden />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function depotInwardComplete(row: {
  linkedTransferStatus?: string;
  lines?: Array<{ quantityOrdered: number; quantityReceived: number }>;
}): boolean {
  const lines = row.lines ?? [];
  const ordered = lines.reduce((s, l) => s + l.quantityOrdered, 0);
  if (ordered <= 0) return false;
  const st = row.linkedTransferStatus ?? '';
  if (st && st !== 'RECEIVED') return false;
  if (st === 'RECEIVED') return true;
  const received = lines.reduce((s, l) => s + l.quantityReceived, 0);
  return received >= ordered;
}

export function inwardFlowStep(row: {
  plantBillNo?: string;
  plantGatePassStatus?: string;
  linkedTransferStatus?: string;
  lines?: Array<{ quantityOrdered: number; quantityReceived: number }>;
  canConfirmInward?: boolean;
}): number {
  if (depotInwardComplete(row)) return 5;
  const inTransit = ['DISPATCHED', 'IN_TRANSIT'].includes(row.linkedTransferStatus ?? '');
  if (row.canConfirmInward || inTransit) return 5;
  if (row.plantGatePassStatus === 'EXIT_APPROVED') return 4;
  if (row.plantBillNo) return 3;
  return 1;
}

export function inwardStatusPill(row: {
  plantBillNo?: string;
  plantGatePassNo?: string;
  plantGatePassStatus?: string;
  linkedTransferStatus?: string;
  lines?: Array<{ quantityOrdered: number; quantityReceived: number }>;
  canConfirmInward?: boolean;
}): { label: string; className: string } {
  const step = inwardFlowStep(row);

  if (depotInwardComplete(row)) {
    return { label: 'In depot', className: 'bg-emerald-100 text-emerald-900' };
  }
  const ready =
    row.canConfirmInward === true ||
    ['DISPATCHED', 'IN_TRANSIT'].includes(row.linkedTransferStatus ?? '');
  if (ready) {
    return { label: 'Ready — confirm inward', className: 'bg-emerald-600 text-white' };
  }
  if (step === 3 || row.plantGatePassNo) {
    return { label: 'Gate OK — delivery syncing', className: 'bg-sky-100 text-sky-950' };
  }
  if (step === 2) {
    return { label: 'Bill received — wait gate', className: 'bg-amber-100 text-amber-950' };
  }
  return { label: 'Waiting factory bill', className: 'bg-stone-100 text-stone-700' };
}
