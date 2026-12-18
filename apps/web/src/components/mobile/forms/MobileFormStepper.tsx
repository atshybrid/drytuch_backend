'use client';

import { cn } from '@/lib/utils';

export function MobileFormStepper({
  steps,
  current,
}: {
  steps: Array<{ id: string; label: string }>;
  current: number;
}) {
  return (
    <ol className="flex gap-1 overflow-x-auto pb-1">
      {steps.map((step, index) => {
        const active = index === current;
        const done = index < current;
        return (
          <li
            key={step.id}
            className={cn(
              'shrink-0 rounded-full px-3 py-1 text-2xs font-semibold',
              active ? 'bg-emerald-800 text-white' : done ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-100 text-stone-500',
            )}
          >
            {index + 1}. {step.label}
          </li>
        );
      })}
    </ol>
  );
}
