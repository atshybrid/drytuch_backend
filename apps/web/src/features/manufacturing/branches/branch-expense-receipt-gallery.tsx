'use client';

import { FileText } from 'lucide-react';
import { formatInr } from '@/lib/utils';
import { MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { expenseReceiptHref } from '@/features/manufacturing/branches/branch-expense-form-mobile';
import type { BranchExpenseExportRow } from '@/features/manufacturing/branches/branch-expenses-report-export.util';

function isImageUrl(url: string) {
  return /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url);
}

export function BranchExpenseReceiptGallery({ rows }: { rows: BranchExpenseExportRow[] }) {
  const withReceipt = rows.filter((e) => e.receiptUrl);
  if (!withReceipt.length) {
    return (
      <MfgCard padding="sm" className="text-sm text-stone-500">
        No bill photos or PDFs attached for expenses in this period.
      </MfgCard>
    );
  }

  return (
    <MfgCard className="overflow-hidden">
      <div className="px-4 py-3 border-b border-stone-100 bg-stone-50">
        <p className="font-semibold text-sm text-stone-900">Attached bills &amp; photos</p>
        <p className="text-2xs text-stone-500 mt-0.5">
          Each file is linked to its expense reference number — same order as PDF report download.
        </p>
      </div>
      <div className="p-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {withReceipt.map((e) => {
          const href = expenseReceiptHref(e.receiptUrl);
          if (!href) return null;
          const img = isImageUrl(e.receiptUrl!);
          return (
            <div
              key={e.id ?? e.expenseNo}
              className="rounded-xl border border-stone-200 bg-white overflow-hidden shadow-sm"
            >
              <div className="px-3 py-2 border-b border-stone-100 bg-emerald-50/50">
                <p className="font-mono text-xs font-bold text-emerald-950">{e.expenseNo}</p>
                <p className="text-2xs text-stone-600 mt-0.5">
                  {e.expenseDate} · {formatInr(e.amount)} · {e.categoryLabel}
                </p>
              </div>
              {img ? (
                <a href={href} target="_blank" rel="noreferrer" className="block aspect-[4/3] bg-stone-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={href} alt={`Receipt ${e.expenseNo}`} className="h-full w-full object-contain" />
                </a>
              ) : (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col items-center justify-center gap-2 aspect-[4/3] bg-stone-50 text-stone-600 hover:bg-stone-100"
                >
                  <FileText size={32} className="text-emerald-700" />
                  <span className="text-xs font-semibold text-emerald-800 px-2 text-center">
                    {e.receiptFileName ?? 'Open PDF'}
                  </span>
                </a>
              )}
            </div>
          );
        })}
      </div>
    </MfgCard>
  );
}
