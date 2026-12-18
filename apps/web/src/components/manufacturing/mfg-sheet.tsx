'use client';

import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

type MfgSheetProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  side?: 'bottom' | 'left';
  className?: string;
  zIndex?: number;
};

/** Accessible modal / bottom sheet / left drawer for manufacturing flows */
export function MfgSheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  side = 'bottom',
  className,
  zIndex = 50,
}: MfgSheetProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const isLeft = side === 'left';

  return (
    <div
      className={cn(
        'fixed inset-0 flex bg-black/45 backdrop-blur-[2px]',
        isLeft ? 'justify-start' : 'items-end justify-center sm:items-center sm:p-4',
      )}
      style={{ zIndex }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'mfg-sheet-title' : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'flex flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-stone-200/80 min-w-0 w-full',
          isLeft
            ? 'h-full w-[min(20rem,88vw)] max-w-full rounded-r-2xl'
            : 'w-full max-h-[min(92dvh,100%)] rounded-t-2xl sm:max-w-lg sm:rounded-2xl',
          className,
        )}
      >
        {(title || description) && (
          <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-4 py-3 sm:px-5 sm:py-4">
            <div className="min-w-0">
              {title ? (
                <h2 id="mfg-sheet-title" className="text-base font-bold text-stone-900 sm:text-lg">
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p className="mt-0.5 text-sm text-stone-500">{description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        )}
        <div className="flex-1 min-h-0 min-w-0 w-full overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 sm:py-4">
          {children}
        </div>
        {footer ? (
          <div className="border-t border-stone-100 bg-stone-50/80 px-4 py-3 sm:px-5 sm:py-4">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}
