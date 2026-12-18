'use client';

import Link from 'next/link';
import { FileText } from 'lucide-react';
import { toast } from 'sonner';
import { formatInr } from '@/lib/utils';
import { openBranchCashLedgerPdf } from '@/features/manufacturing/ledger/branch-cash-ledger-export.util';

export type AgentCashExamPayload = {
  branchId: string;
  branchCode: string;
  branchName: string;
  from: string;
  to: string;
  employeeName?: string;
  employeeMobile?: string;
  periodSalesTotal: number;
  periodBillCount: number;
  cashInSafe: number;
  ledgerBookBalance: number;
  periodCashIn: number;
  periodCashOut: number;
  periodCashNet: number;
  cashBillsTotal: number;
  cashBillCount: number;
  physicalDeclared: number | null;
  gapVsPhysical: number | null;
  withBillers: number;
  verdict: string;
  verdictTe: string;
  verdictEn: string;
  ledgerRows: Array<{
    entryDate: string;
    direction: string;
    amount: number;
    balanceAfter: number;
    refNo?: string;
    sourceType: string;
    narration?: string;
  }>;
  pdfPath: string;
};

function verdictTone(v: string) {
  if (v === 'match') return 'text-emerald-800 bg-emerald-50 border-emerald-200';
  if (v === 'employee_reconcile') return 'text-red-800 bg-red-50 border-red-200';
  if (v === 'biller_split') return 'text-amber-900 bg-amber-50 border-amber-200';
  return 'text-stone-800 bg-stone-50 border-stone-200';
}

export function AgentCashExamResultCard({
  data,
  telugu,
}: {
  data: AgentCashExamPayload;
  telugu?: boolean;
}) {
  const periodLabel = data.from === data.to ? data.from : `${data.from} → ${data.to}`;
  const verdictText = telugu ? data.verdictTe : data.verdictEn;

  const onLedgerPdf = () => {
    const ok = openBranchCashLedgerPdf(
      {
        branchName: data.branchName,
        branchCode: data.branchCode,
        from: data.from,
        to: data.to,
        cashInSafe: data.cashInSafe,
        periodIn: data.periodCashIn,
        periodOut: data.periodCashOut,
        periodNet: data.periodCashNet,
        ledgerBookBalance: data.ledgerBookBalance,
      },
      data.ledgerRows.map((r) => ({
        entryDate: r.entryDate,
        direction: r.direction,
        amount: r.amount,
        balanceAfter: r.balanceAfter,
        sourceType: r.sourceType,
        refNo: r.refNo,
        narration: r.narration,
      })),
    );
    if (!ok) toast.error('Allow pop-ups to download PDF');
    else toast.success('Ledger PDF — Print → Save as PDF');
  };

  return (
    <div className="ga-panel overflow-hidden">
      <div className="ga-panel-head border-b border-stone-100">
        <div>
          <div className="ga-panel-title">Cash examination</div>
          <div className="ga-panel-sub">{data.branchName} ({data.branchCode}) · {periodLabel}</div>
        </div>
      </div>

      <div className="ga-table-wrap">
        <table className="ga-table">
          <tbody>
            {data.employeeName ? (
              <tr>
                <th className="w-[40%]">Employee</th>
                <td>
                  {data.employeeName}
                  {data.employeeMobile ? ` · ${data.employeeMobile}` : ''}
                </td>
              </tr>
            ) : null}
            <tr>
              <th>Period</th>
              <td className="font-mono text-xs">{periodLabel}</td>
            </tr>
            <tr>
              <th>Sales (all modes)</th>
              <td className="num">{formatInr(data.periodSalesTotal)} · {data.periodBillCount} bills</td>
            </tr>
            <tr>
              <th>Cash sales (bills)</th>
              <td className="num">{formatInr(data.cashBillsTotal)} · {data.cashBillCount} cash bills</td>
            </tr>
            <tr>
              <th>Cash ledger IN</th>
              <td className="num text-emerald-800">{formatInr(data.periodCashIn)}</td>
            </tr>
            <tr>
              <th>Cash ledger OUT</th>
              <td className="num text-red-700">{formatInr(data.periodCashOut)}</td>
            </tr>
            <tr>
              <th>Period net (IN − OUT)</th>
              <td className="num font-semibold">{formatInr(data.periodCashNet)}</td>
            </tr>
            <tr>
              <th>Cash in safe (app)</th>
              <td className="num font-semibold">{formatInr(data.cashInSafe)}</td>
            </tr>
            {data.physicalDeclared != null ? (
              <>
                <tr>
                  <th>Physical declared</th>
                  <td className="num">{formatInr(data.physicalDeclared)}</td>
                </tr>
                <tr>
                  <th>Gap (app − physical)</th>
                  <td className={`num font-bold ${(data.gapVsPhysical ?? 0) > 50 ? 'text-red-700' : 'text-emerald-800'}`}>
                    {data.gapVsPhysical != null ? formatInr(data.gapVsPhysical) : '—'}
                  </td>
                </tr>
              </>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className={`mx-4 mb-3 rounded-xl border px-3 py-2.5 text-sm leading-relaxed ${verdictTone(data.verdict)}`}>
        <span className="text-2xs font-bold uppercase opacity-80">Verdict · </span>
        {verdictText}
      </div>

      <div className="ga-panel-head border-t border-stone-100">
        <div className="ga-panel-title">Cash ledger lines</div>
      </div>
      <div className="ga-table-wrap max-h-64 overflow-y-auto">
        <table className="ga-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Ref</th>
              <th className="num">In</th>
              <th className="num">Out</th>
              <th className="num">Balance</th>
            </tr>
          </thead>
          <tbody>
            {data.ledgerRows.length === 0 ? (
              <tr><td colSpan={5} className="text-center text-stone-500">No lines</td></tr>
            ) : (
              data.ledgerRows.map((r, i) => (
                <tr key={`${r.refNo}-${i}`}>
                  <td className="text-xs whitespace-nowrap">{r.entryDate}</td>
                  <td className="font-mono text-2xs">{r.refNo ?? '—'}</td>
                  <td className="num text-emerald-800 text-xs">
                    {r.direction === 'IN' ? formatInr(r.amount) : '—'}
                  </td>
                  <td className="num text-red-700 text-xs">
                    {r.direction === 'OUT' ? formatInr(r.amount) : '—'}
                  </td>
                  <td className="num text-xs font-medium">{formatInr(r.balanceAfter)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-stone-100 p-4">
        <button
          type="button"
          onClick={onLedgerPdf}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ga-dock)] px-4 py-2.5 text-xs font-bold text-white shadow-sm"
        >
          <FileText size={14} /> Download ledger PDF
        </button>
        <Link
          href={data.pdfPath}
          className="inline-flex items-center rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-semibold text-stone-800"
        >
          Full examination report
        </Link>
      </div>
    </div>
  );
}
