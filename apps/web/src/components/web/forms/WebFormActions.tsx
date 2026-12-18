'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { MfgBtn } from '@/components/manufacturing/manufacturing-ui';

export function WebFormActions({
  onCancel,
  submitLabel = 'Save',
  submittingLabel = 'Saving…',
  isSubmitting,
  disabled,
  children,
  className,
}: {
  onCancel?: () => void;
  submitLabel?: string;
  submittingLabel?: string;
  isSubmitting?: boolean;
  disabled?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'sticky bottom-0 z-10 -mx-4 border-t border-stone-200 bg-white/95 px-4 py-4 backdrop-blur-sm md:static md:mx-0 md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-end gap-2">
        {children}
        {onCancel ? (
          <MfgBtn type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </MfgBtn>
        ) : null}
        <MfgBtn type="submit" disabled={disabled || isSubmitting}>
          {isSubmitting ? submittingLabel : submitLabel}
        </MfgBtn>
      </div>
    </div>
  );
}
