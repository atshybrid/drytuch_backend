'use client';

import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** When false, backdrop / Escape won’t close (forced flows). Default true. */
  dismissOnBackdrop?: boolean;
};

export function MobileBottomSheet({
  open,
  onClose,
  title,
  children,
  footer,
  className,
  dismissOnBackdrop = true,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissOnBackdrop) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, dismissOnBackdrop]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 md:items-center md:p-4"
      onClick={dismissOnBackdrop ? onClose : undefined}
      role="presentation"
    >
      <div
        className={cn(
          'flex w-full max-h-[min(88dvh,100%)] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl pb-safe md:max-h-[min(85vh,640px)] md:max-w-md md:rounded-2xl',
          className,
        )}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {title ? (
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3 md:px-5">
            <h2 className="text-base font-bold text-stone-900 md:text-lg">{title}</h2>
            {dismissOnBackdrop ? (
              <button
                type="button"
                onClick={onClose}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            ) : (
              <span className="h-11 w-11 shrink-0" aria-hidden="true" />
            )}
          </div>
        ) : null}
        <div className="overflow-y-auto px-4 py-4">{children}</div>
        {footer ? <div className="border-t border-stone-100 px-4 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}
