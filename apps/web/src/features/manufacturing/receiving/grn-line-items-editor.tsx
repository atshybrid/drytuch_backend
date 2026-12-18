'use client';

import { formInputClass } from '@/lib/forms/input-classes';
import { formatInr } from '@/lib/utils';
import type { PackReceiveLine } from './receiving.types';

type Props = {
  lines: PackReceiveLine[];
  onChange: (lines: PackReceiveLine[]) => void;
  error?: string;
};

export function GrnLineItemsEditor({ lines, onChange, error }: Props) {
  const update = (idx: number, patch: Partial<PackReceiveLine>) => {
    onChange(lines.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="text-sm text-red-700">{error}</p>
      ) : null}

      {lines.length === 0 ? (
        <p className="text-sm text-stone-500">No PO lines to receive.</p>
      ) : (
        <div className="space-y-3">
          {lines.map((line, idx) => {
            const remaining = Math.max(0, line.orderedQty - line.previouslyReceived);
            const receiveNow = Number(line.receiveNow || 0);
            const lineTotal = receiveNow * Number(line.rate || 0);
            return (
              <div key={line.tenantProductVariantId} className="rounded-xl border border-stone-200 bg-white p-4">
                <p className="font-semibold text-stone-900">{line.productName}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-stone-500">Ordered</dt>
                    <dd className="font-medium tabular-nums">{line.orderedQty.toLocaleString('en-IN')}</dd>
                  </div>
                  <div>
                    <dt className="text-stone-500">Previously received</dt>
                    <dd className="font-medium tabular-nums">{line.previouslyReceived.toLocaleString('en-IN')}</dd>
                  </div>
                  <div>
                    <dt className="text-stone-500">Remaining</dt>
                    <dd className="font-semibold text-amber-800 tabular-nums">{remaining.toLocaleString('en-IN')}</dd>
                  </div>
                  <div>
                    <dt className="text-stone-500">Rate</dt>
                    <dd className="font-medium tabular-nums">{formatInr(Number(line.rate))}</dd>
                  </div>
                </dl>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="font-medium text-stone-700">Receive now</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={formInputClass()}
                      value={line.receiveNow}
                      onChange={(e) => update(idx, { receiveNow: e.target.value, acceptedQty: e.target.value })}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-stone-700">Supplier lot #</span>
                    <input
                      className={formInputClass()}
                      value={line.supplierLotNo}
                      onChange={(e) => update(idx, { supplierLotNo: e.target.value })}
                      placeholder="Optional"
                    />
                  </label>
                </div>
                {receiveNow > remaining && remaining > 0 ? (
                  <p className="mt-2 text-xs text-amber-800">
                    Receiving more than remaining ({remaining}). Backend does not block over-receipt — verify quantity.
                  </p>
                ) : null}
                {receiveNow > 0 ? (
                  <p className="mt-2 text-sm font-semibold text-emerald-900">Line total {formatInr(lineTotal)}</p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
