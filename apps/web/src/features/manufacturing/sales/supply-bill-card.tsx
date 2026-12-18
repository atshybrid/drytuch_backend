'use client';

import type { ReactNode } from 'react';
import { Clock, IndianRupee } from 'lucide-react';
import { cn, formatInr } from '@/lib/utils';
import { MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';
import { RetailUpiChannelBadge } from '@/components/manufacturing/retail-upi-payment-ui';
import type { PendingPayment } from './sales-bill-utils';

export type SupplyBillCardData = {
  id: string;
  billNo: string;
  billDate?: string;
  customerName?: string;
  paymentMode: string;
  grandTotal: number;
  balanceDue: number;
  paidPercent?: number;
  status: string;
  paymentStatus?: string;
  gstInvoiceNo?: string;
  isOverdue?: boolean;
  pendingPaymentAmount?: number;
  gatePass?: {
    passNo: string;
    status: string;
    vehicleNo?: string | null;
  } | null;
};

type SupplyBillCardProps = {
  bill: SupplyBillCardData;
  canCollect: boolean;
  canFinance: boolean;
  highlight?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  collectable: boolean;
  pendingApproval: boolean;
  daysLeft: number | null;
  dueLabel: string | null;
  payModeLabel: string;
  formatDate: (d?: string) => string;
  onToggleSelect?: () => void;
  onCollect?: () => void;
  onDueClick?: () => void;
  printSlot: ReactNode;
  pendingPayment?: Pick<
    PendingPayment,
    'paymentMode' | 'notes' | 'transactionRef' | 'documentUrl' | 'documentName'
  > | null;
};

export function SupplyBillCard({
  bill,
  canCollect,
  canFinance,
  highlight,
  selected,
  dimmed,
  collectable,
  pendingApproval,
  daysLeft,
  dueLabel,
  payModeLabel,
  formatDate,
  onToggleSelect,
  onCollect,
  onDueClick,
  printSlot,
  pendingPayment,
}: SupplyBillCardProps) {
  return (
    <article
      id={`supply-bill-${bill.id}`}
      className={cn(
        'rounded-xl border bg-white p-3 shadow-sm transition-colors',
        highlight && 'ring-2 ring-emerald-500 border-emerald-400',
        selected && 'border-emerald-400 bg-emerald-50/60',
        bill.isOverdue && !selected && 'border-red-200 bg-red-50/30',
        !selected && !bill.isOverdue && 'border-stone-200',
        dimmed && 'opacity-40',
      )}
    >
      <div className="flex items-start gap-3">
        {canCollect && collectable ? (
          <input
            type="checkbox"
            className="mt-1 rounded border-stone-300"
            checked={selected}
            onChange={onToggleSelect}
            aria-label={`Select ${bill.billNo}`}
          />
        ) : canCollect ? (
          <div className="w-4 shrink-0" />
        ) : null}

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-sm font-bold text-emerald-900">{bill.billNo}</p>
              <p className="text-xs text-stone-500 mt-0.5">{formatDate(bill.billDate)} · {payModeLabel}</p>
              {bill.gstInvoiceNo ? (
                <p className="text-2xs font-mono text-violet-800 mt-0.5">GST {bill.gstInvoiceNo}</p>
              ) : null}
            </div>
            <MfgStatusChip status={bill.paymentStatus ?? bill.status} />
          </div>

          <p className="text-sm font-medium text-stone-800 truncate" title={bill.customerName ?? ''}>
            {bill.customerName ?? '—'}
          </p>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {canFinance ? (
              <div>
                <p className="text-stone-400">Total</p>
                <p className="font-semibold tabular-nums text-stone-800">{formatInr(bill.grandTotal)}</p>
              </div>
            ) : null}
            <div className={canFinance ? '' : 'col-span-2'}>
              <p className="text-stone-400">Due / paid</p>
              {bill.balanceDue > 0 ? (
                <button
                  type="button"
                  className={cn(
                    'w-full text-left mt-0.5',
                    collectable && canCollect && 'active:opacity-80',
                  )}
                  onClick={onDueClick}
                  disabled={!collectable || !canCollect}
                >
                  <div className="flex justify-between tabular-nums">
                    <span className={bill.isOverdue ? 'text-red-700 font-bold' : 'font-bold text-stone-900'}>
                      {formatInr(bill.balanceDue)}
                    </span>
                    <span className="text-stone-400">{bill.paidPercent ?? 0}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-200 overflow-hidden mt-1">
                    <div
                      className={cn(
                        'h-full rounded-full',
                        bill.isOverdue ? 'bg-red-500' : 'bg-emerald-600',
                      )}
                      style={{ width: `${Math.min(100, bill.paidPercent ?? 0)}%` }}
                    />
                  </div>
                </button>
              ) : (
                <p className="font-semibold text-emerald-700 mt-0.5">Paid</p>
              )}
            </div>
          </div>

          {dueLabel && bill.balanceDue > 0 ? (
            <p
              className={cn(
                'text-2xs font-medium',
                bill.isOverdue || (daysLeft != null && daysLeft < 0)
                  ? 'text-red-600'
                  : daysLeft === 0
                    ? 'text-amber-700'
                    : 'text-stone-500',
              )}
            >
              {dueLabel}
            </p>
          ) : null}

          {bill.gatePass ? (
            <div className="flex flex-wrap items-center gap-2 text-2xs">
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 font-bold',
                  bill.gatePass.status === 'EXIT_APPROVED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-900',
                )}
              >
                {bill.gatePass.status === 'EXIT_APPROVED' ? 'Exit OK' : 'At gate'}
              </span>
              <span className="font-mono text-stone-500">{bill.gatePass.passNo}</span>
              {bill.gatePass.vehicleNo ? (
                <span className="text-stone-500">{bill.gatePass.vehicleNo}</span>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-stone-100">
            {pendingApproval ? (
              <div className="flex-1 min-w-0 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
                <span className="inline-flex items-center gap-1 text-2xs font-bold uppercase text-amber-900">
                  <Clock size={12} />
                  Awaiting approval
                </span>
                <p className="text-xs font-semibold tabular-nums text-amber-800 mt-0.5">
                  {formatInr(Number(bill.pendingPaymentAmount))}
                </p>
                {pendingPayment ? (
                  <div className="mt-1">
                    <RetailUpiChannelBadge
                      size="xs"
                      short
                      fields={{
                        paymentMode: pendingPayment.paymentMode,
                        notes: pendingPayment.notes,
                        transactionRef: pendingPayment.transactionRef,
                        documentUrl: pendingPayment.documentUrl,
                        documentName: pendingPayment.documentName,
                      }}
                    />
                  </div>
                ) : null}
              </div>
            ) : collectable && canCollect ? (
              <button
                type="button"
                onClick={onCollect}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white shadow-sm active:scale-[0.98] touch-manipulation"
              >
                <IndianRupee size={13} />
                Collect
              </button>
            ) : null}
            {printSlot}
          </div>
        </div>
      </div>
    </article>
  );
}
