'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function MobileFormBottomBar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/98 px-4 py-3 pb-safe backdrop-blur-sm',
        className,
      )}
    >
      {children}
    </div>
  );
}
