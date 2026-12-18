'use client';

import { cn, formatInr } from '@/lib/utils';
import { MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';
import { formatLedgerDate } from './ledger-shared';

type OpenBillCardProps = {
  bill: {
    id: string;
    billNo: string;
    billDate?: string;
    dueDate?: string;
    grandTotal: number;
    balanceDue: number;
    status: string;
    paymentStatus?: string;
    isOverdue?: boolean;
  };
  selected: boolean;
  onToggle: () => void;
  daysLeft: number | null;
  daysLabel: string;
};

export function OpenBillCard({
  bill,
  selected,
  onToggle,
  daysLeft,
  daysLabel,
}: OpenBillCardProps) {
  return (
    <article
      className={cn(
        'rounded-xl border p-3 shadow-sm transition-colors',
        selected ? 'border-emerald-400 bg-emerald-50/60' : 'border-stone-200 bg-white',
        bill.isOverdue && !selected && 'border-red-200 bg-red-50/40',
      )}
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 rounded border-stone-300"
          checked={selected}
          onChange={onToggle}
          aria-label={`Select ${bill.billNo}`}
        />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <p className="font-mono text-sm font-bold text-emerald-900">{bill.billNo}</p>
            <MfgStatusChip status={bill.paymentStatus ?? bill.status} />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="text-stone-400">Bill date</p>
              <p className="font-medium text-stone-700">{formatLedgerDate(bill.billDate)}</p>
            </div>
            <div>
              <p className="text-stone-400">Due</p>
              <p className="font-medium text-stone-700">{formatLedgerDate(bill.dueDate)}</p>
              <p
                className={cn(
                  'text-2xs font-medium mt-0.5',
                  bill.isOverdue || (daysLeft != null && daysLeft < 0)
                    ? 'text-red-600'
                    : daysLeft === 0
                      ? 'text-amber-700'
                      : 'text-stone-400',
                )}
              >
                {daysLabel}
              </p>
            </div>
            <div>
              <p className="text-stone-400">Total</p>
              <p className="font-semibold tabular-nums text-stone-800">{formatInr(bill.grandTotal)}</p>
            </div>
            <div>
              <p className="text-stone-400">Balance</p>
              <p className="font-bold tabular-nums text-amber-900">{formatInr(bill.balanceDue)}</p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
