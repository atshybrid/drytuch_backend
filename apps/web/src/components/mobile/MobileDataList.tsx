'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  children: ReactNode;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
};

export function MobileDataList({
  children,
  loading,
  error,
  onRetry,
  emptyTitle = 'No records',
  emptyDescription,
  className,
}: Props) {
  if (loading) {
    return (
      <div className={cn('space-y-3', className)} aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl bg-stone-200/70" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-8 text-center">
        <p className="text-sm font-semibold text-red-900">{error}</p>
        {onRetry ? (
          <button type="button" onClick={onRetry} className="mt-3 min-h-11 rounded-xl bg-white px-4 text-sm font-semibold text-red-800 ring-1 ring-red-200">
            Retry
          </button>
        ) : null}
      </div>
    );
  }

  const isEmpty = !Array.isArray(children) && !children;
  const childArray = Array.isArray(children) ? children : [children];
  const hasItems = childArray.some(Boolean);

  if (!hasItems) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-200 bg-stone-50/60 px-4 py-10 text-center">
        <p className="text-sm font-semibold text-stone-800">{emptyTitle}</p>
        {emptyDescription ? <p className="mt-1 text-sm text-stone-500">{emptyDescription}</p> : null}
      </div>
    );
  }

  return <div className={cn('space-y-3', className)}>{children}</div>;
}
