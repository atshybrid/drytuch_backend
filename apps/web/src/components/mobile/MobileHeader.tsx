'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  title: string;
  subtitle?: string;
  backHref?: string;
  onBack?: () => void;
  actions?: ReactNode;
  className?: string;
};

export function MobileHeader({ title, subtitle, backHref, onBack, actions, className }: Props) {
  const showBack = Boolean(backHref || onBack);

  return (
    <header className={cn('sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur-sm pt-safe', className)}>
      <div className="flex min-h-14 items-center gap-2 px-3 py-2">
        {showBack ? (
          backHref ? (
            <Link
              href={backHref}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-stone-700 hover:bg-stone-100"
              aria-label="Go back"
            >
              <ArrowLeft size={20} />
            </Link>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-stone-700 hover:bg-stone-100"
              aria-label="Go back"
            >
              <ArrowLeft size={20} />
            </button>
          )
        ) : (
          <div className="w-2 shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold text-stone-900">{title}</h1>
          {subtitle ? <p className="truncate text-xs text-stone-500">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
    </header>
  );
}
