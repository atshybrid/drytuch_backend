'use client';

import { useEffect, useState } from 'react';
import { ScanFace, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { HrmFaceEnroll } from '@/components/manufacturing/hrm-advanced-panels';

type Props = {
  employeeId: string;
  employeeName: string;
  /** Set when employee has an ACTIVE face enrollment (from list API). */
  hasActiveFace?: boolean;
  variant?: 'link' | 'button';
  className?: string;
};

export function EmployeeFaceIdButton({
  employeeId,
  employeeName,
  hasActiveFace,
  variant = 'link',
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const needsAttention = !hasActiveFace;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const label = needsAttention ? 'Face ID' : 'Re-enroll face';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          variant === 'button'
            ? cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-60',
                needsAttention
                  ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                  : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50',
              )
            : cn(
                'inline-flex items-center gap-1 text-xs font-semibold hover:underline',
                needsAttention ? 'text-amber-800' : 'text-stone-700 hover:text-emerald-800',
              ),
          className,
        )}
        title={needsAttention ? 'Face not active — enroll for attendance' : 'Capture a new face photo'}
      >
        <ScanFace className="h-3.5 w-3.5 shrink-0" />
        {label}
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="face-id-dialog-title"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="face-id-dialog-title" className="text-lg font-bold text-stone-900">
                  Face ID · {employeeName}
                </h2>
                <p className="mt-1 text-xs text-stone-500">
                  HR/manager capture activates attendance immediately. Staff self-enroll from mobile needs approval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <HrmFaceEnroll employeeId={employeeId} onEnrolled={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
    </>
  );
}
