'use client';

import type { ReactNode } from 'react';

export function MobileFormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <header>
        <h2 className="text-sm font-bold uppercase tracking-wide text-stone-500">{title}</h2>
        {description ? <p className="mt-1 text-xs text-stone-500">{description}</p> : null}
      </header>
      <div className="space-y-4">{children}</div>
    </section>
  );
}
