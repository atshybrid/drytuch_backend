'use client';

import { FileText } from 'lucide-react';
import { toast } from 'sonner';
import { formatInr } from '@/lib/utils';
import { openBranchPaymentSalesPdf } from './branch-payment-sales-export.util';

export type AgentBranchPaymentSalesPayload = {
  branchId: string;
  branchCode: string;
  branchName: string;
  from: string;
  to: string;
  totals: {
    cash: number;
    upi: number;
    card: number;
    other: number;
    total: number;
    billCount: number;
  };
  byDate: Array<{
    date: string;
    cash: number;
    upi: number;
    card: number;
    other: number;
    total: number;
    billCount: number;
  }>;
};

export function AgentBranchPaymentSalesCard({ data }: { data: AgentBranchPaymentSalesPayload }) {
  const period = data.from === data.to ? data.from : `${data.from} → ${data.to}`;

  const onPdf = () => {
    const ok = openBranchPaymentSalesPdf(data);
    if (!ok) toast.error('Allow pop-ups for PDF');
    else toast.success('PDF opened — Print → Save as PDF');
  };

  return (
    <div className="ga-panel overflow-hidden">
      <div className="ga-panel-head border-b border-stone-100">
        <div>
          <div className="ga-panel-title">Sales · Cash / UPI / Card</div>
          <div className="ga-panel-sub">{data.branchName} ({data.branchCode}) · {period}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 border-b border-stone-100 p-4 sm:grid-cols-4">
        <div className="rounded-xl bg-emerald-50 px-3 py-2">
          <div className="text-2xs font-bold uppercase text-emerald-900/70">Cash</div>
          <div className="text-lg font-bold tabular-nums text-emerald-900">{formatInr(data.totals.cash)}</div>
        </div>
        <div className="rounded-xl bg-violet-50 px-3 py-2">
          <div className="text-2xs font-bold uppercase text-violet-900/70">UPI</div>
          <div className="text-lg font-bold tabular-nums text-violet-900">{formatInr(data.totals.upi)}</div>
        </div>
        <div className="rounded-xl bg-sky-50 px-3 py-2">
          <div className="text-2xs font-bold uppercase text-sky-900/70">Card/Bank</div>
          <div className="text-lg font-bold tabular-nums text-sky-900">{formatInr(data.totals.card)}</div>
        </div>
        <div className="rounded-xl bg-stone-100 px-3 py-2">
          <div className="text-2xs font-bold uppercase text-stone-600">Total · {data.totals.billCount} bills</div>
          <div className="text-lg font-bold tabular-nums text-stone-900">{formatInr(data.totals.total)}</div>
        </div>
      </div>

      <div className="ga-table-wrap max-h-80 overflow-y-auto">
        <table className="ga-table">
          <thead>
            <tr>
              <th>Date</th>
              <th className="num">Cash</th>
              <th className="num">UPI</th>
              <th className="num">Card</th>
              <th className="num">Total</th>
              <th className="num">Bills</th>
            </tr>
          </thead>
          <tbody>
            {data.byDate.length === 0 ? (
              <tr><td colSpan={6} className="text-center text-stone-500">No bills in period</td></tr>
            ) : (
              data.byDate.map((r) => (
                <tr key={r.date}>
                  <td className="font-mono text-xs whitespace-nowrap">{r.date}</td>
                  <td className="num text-xs text-emerald-800">{formatInr(r.cash)}</td>
                  <td className="num text-xs text-violet-800">{formatInr(r.upi)}</td>
                  <td className="num text-xs text-sky-800">{formatInr(r.card)}</td>
                  <td className="num text-xs font-semibold">{formatInr(r.total)}</td>
                  <td className="num text-xs">{r.billCount}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-stone-100 p-4">
        <button
          type="button"
          onClick={onPdf}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ga-dock)] px-4 py-2.5 text-xs font-bold text-white"
        >
          <FileText size={14} /> Download PDF
        </button>
      </div>
    </div>
  );
}
