'use client';

import { formatInr } from '@/lib/utils';

type Props = {
  subtotal: number;
  lineCount: number;
};

export function PoTotalsPanel({ subtotal, lineCount }: Props) {
  return (
    <aside className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm xl:sticky xl:top-6">
      <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">Totals</h3>
      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-stone-600">Line items</dt>
          <dd className="font-medium tabular-nums">{lineCount}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-stone-600">Subtotal</dt>
          <dd className="font-medium tabular-nums">{formatInr(subtotal)}</dd>
        </div>
        <div className="border-t border-stone-100 pt-3 flex justify-between gap-4">
          <dt className="font-semibold text-stone-900">PO total</dt>
          <dd className="text-lg font-bold text-emerald-900 tabular-nums">{formatInr(subtotal)}</dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-stone-500">
        PO amounts are estimates. GST and payable amounts are posted at GRN/QC, not on the PO.
      </p>
    </aside>
  );
}
