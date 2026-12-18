'use client';

import { CheckCircle2, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { IcPoPlantStage } from './ic-po-plant-model';

const STEPS: Array<{ id: IcPoPlantStage; title: string; subtitle: string; who: string }> = [
  {
    id: 'po',
    title: 'Child PO',
    subtitle: 'Order raised from depot mobile',
    who: 'Child',
  },
  {
    id: 'bill',
    title: 'Internal sale',
    subtitle: 'Qty · batch · stock out',
    who: 'Plant',
  },
  {
    id: 'dispatch',
    title: 'Gate exit',
    subtitle: 'Gate pass · auto delivery to child depot',
    who: 'Plant',
  },
  {
    id: 'inward',
    title: 'Depot inward',
    subtitle: 'Qty + damage on Purchase',
    who: 'Child',
  },
  {
    id: 'done',
    title: 'Complete',
    subtitle: 'Stock in child depot',
    who: '—',
  },
];

function stageIndex(stage: IcPoPlantStage) {
  return STEPS.findIndex((s) => s.id === stage);
}

function stepState(stepId: IcPoPlantStage, current: IcPoPlantStage): 'done' | 'current' | 'upcoming' {
  const si = stageIndex(stepId);
  const ci = stageIndex(current);
  if (si < ci) return 'done';
  if (si === ci) return 'current';
  return 'upcoming';
}

export function IcPoPlantStepper({
  stage,
  compact,
  className,
}: {
  stage: IcPoPlantStage;
  compact?: boolean;
  className?: string;
}) {
  const visible = compact ? STEPS.filter((s) => s.id !== 'done' || stage === 'done') : STEPS;

  return (
    <ol
      className={cn(
        'flex flex-col gap-0 sm:flex-row sm:items-stretch sm:gap-0',
        className,
      )}
      aria-label="Order fulfilment steps"
    >
      {visible.map((step, i) => {
        const state = stepState(step.id, stage === 'done' ? 'done' : stage);
        const isLast = i === visible.length - 1;
        return (
          <li
            key={step.id}
            className={cn(
              'relative flex flex-1 min-w-0',
              !isLast && 'sm:pr-2',
            )}
          >
            <div
              className={cn(
                'flex w-full gap-3 rounded-xl border px-3 py-2.5 sm:flex-col sm:px-2 sm:py-3 sm:text-center',
                state === 'current' && 'border-emerald-600 bg-emerald-50/80 shadow-sm',
                state === 'done' && 'border-emerald-200 bg-white',
                state === 'upcoming' && 'border-stone-200 bg-stone-50/50',
              )}
            >
              <div className="flex sm:justify-center shrink-0 pt-0.5 sm:pt-0">
                {state === 'done' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden />
                ) : state === 'current' ? (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-700 ring-4 ring-emerald-200/80" aria-hidden />
                ) : (
                  <Circle className="h-5 w-5 text-stone-300" aria-hidden />
                )}
              </div>
              <div className="min-w-0 flex-1 sm:flex-none">
                <p
                  className={cn(
                    'text-xs font-bold uppercase tracking-wide',
                    state === 'current' ? 'text-emerald-900' : 'text-stone-500',
                  )}
                >
                  {step.who}
                </p>
                <p className="text-sm font-semibold text-stone-900 leading-tight">{step.title}</p>
                {!compact ? (
                  <p className="text-[11px] text-stone-500 mt-0.5 leading-snug hidden sm:block">
                    {step.subtitle}
                  </p>
                ) : null}
              </div>
            </div>
            {!isLast ? (
              <div
                className="hidden sm:block absolute top-1/2 -right-1 z-10 h-0.5 w-2 bg-stone-200"
                aria-hidden
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export function IcPoPlantProgressBar({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={cn('h-2 w-full rounded-full bg-stone-200 overflow-hidden', className)}>
      <div
        className="h-full rounded-full bg-emerald-600 transition-all duration-500"
        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      />
    </div>
  );
}
