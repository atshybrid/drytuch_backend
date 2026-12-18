'use client';

import { MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';
import { formatInr } from '@/lib/utils';
import type { ReceivingPurchaseOrder } from './receiving.types';

type Props = {
  po: ReceivingPurchaseOrder;
  totalReceiving: number;
  lineCount: number;
  note?: string;
};

export function ReceivingSummaryPanel({ po, totalReceiving, lineCount, note }: Props) {
  return (
    <aside className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm xl:sticky xl:top-6">
      <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">GRN summary</h3>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-stone-500">PO</dt>
          <dd className="font-mono font-bold text-stone-900">{po.poNo}</dd>
        </div>
        <div>
          <dt className="text-stone-500">Supplier</dt>
          <dd className="font-medium">{po.supplierName ?? '—'}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-stone-500">Status</dt>
          <dd><MfgStatusChip status={po.status} /></dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-stone-500">Lines receiving</dt>
          <dd className="font-medium tabular-nums">{lineCount}</dd>
        </div>
        <div className="border-t border-stone-100 pt-3 flex justify-between gap-4">
          <dt className="font-semibold text-stone-900">Receiving value</dt>
          <dd className="text-lg font-bold text-emerald-900 tabular-nums">{formatInr(totalReceiving)}</dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-stone-500">
        {note ?? 'GRN saves to quarantine. Stock posts after QC pass — not at save time.'}
      </p>
    </aside>
  );
}
