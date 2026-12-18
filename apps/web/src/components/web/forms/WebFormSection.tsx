'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function WebFormSection({
  title,
  description,
  children,
  columns = 2,
  className,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  const grid =
    columns === 1 ? 'grid-cols-1' : columns === 3 ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 md:grid-cols-2';

  return (
    <section className={cn('overflow-visible rounded-2xl border border-stone-200 bg-white p-4 md:p-5', className)}>
      <header className="mb-4 border-b border-stone-100 pb-3">
        <h2 className="text-base font-bold text-stone-900">{title}</h2>
        {description ? <p className="mt-1 text-sm text-stone-500">{description}</p> : null}
      </header>
      <div className={cn('grid gap-4', grid)}>{children}</div>
    </section>
  );
}
