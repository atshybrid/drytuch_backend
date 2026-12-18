'use client';

import { cn } from '@/lib/utils';

export function WebTableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-stone-200 bg-white" aria-busy="true" aria-label="Loading table">
      <div className="border-b border-stone-100 bg-stone-50/80 px-3 py-3">
        <div className="flex gap-3">
          {Array.from({ length: cols }).map((_, i) => (
            <div key={i} className="h-3 flex-1 animate-pulse rounded bg-stone-200/80" />
          ))}
        </div>
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className={cn('flex gap-3 px-3 py-3', r < rows - 1 && 'border-b border-stone-100')}>
          {Array.from({ length: cols }).map((_, c) => (
            <div key={c} className="h-4 flex-1 animate-pulse rounded bg-stone-100" />
          ))}
        </div>
      ))}
    </div>
  );
}
