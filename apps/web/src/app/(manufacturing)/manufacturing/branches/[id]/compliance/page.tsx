'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download, FileText, Mail, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { useState } from 'react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { pdfBranchPlReport, printBranchPlReport } from '@/features/manufacturing/branches/branch-print.util';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function BranchCompliancePage() {
  const { id } = useParams<{ id: string }>();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [emailTo, setEmailTo] = useState('');

  const emailM = useMutation({
    mutationFn: () =>
      manufacturingApi.emailBranchPlReport(id, { to: emailTo.trim(), from, toDate: to }),
    onSuccess: () => toast.success(`P&L emailed to ${emailTo}`),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Email failed'),
  });

  const branchQ = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const plQ = useQuery({
    queryKey: ['mfg-branch-pl', id, from, to],
    queryFn: () => manufacturingApi.branchPlReport(id, { from, to }),
  });

  const gstrQ = useQuery({
    queryKey: ['mfg-branch-gstr1', id, from, to],
    queryFn: () => manufacturingApi.branchGstr1Slice(id, { from, to }),
  });

  const expQ = useQuery({
    queryKey: ['mfg-branch-expenses', id, from, to],
    queryFn: () => manufacturingApi.branchExpenses(id, { from, to }),
  });

  const branch = branchQ.data?.branch as Record<string, unknown> | undefined;
  const pl = plQ.data as Record<string, unknown> | undefined;
  const revenue = pl?.revenue as Record<string, number> | undefined;
  const stockInflow = pl?.stockInflow as Record<string, number> | undefined;
  const expenses = pl?.expenses as Record<string, number> | undefined;
  const gstr = gstrQ.data as Record<string, unknown> | undefined;
  const gstrSummary = gstr?.summary as Record<string, number> | undefined;
  const invoices = (gstr?.invoices ?? []) as Array<Record<string, unknown>>;
  const hsn = (gstr?.hsnBreakdown ?? []) as Array<Record<string, unknown>>;
  const pendingBranchExpenses = (expQ.data?.pendingExpenses ?? []) as Array<{
    id: string;
    expenseNo: string;
    expenseDate: string;
    categoryLabel: string;
    amount: number;
    vendorName?: string | null;
    description?: string | null;
  }>;
  const branchExpenses = (expQ.data?.expenses ?? []) as Array<{
    id: string;
    expenseNo: string;
    expenseDate: string;
    categoryLabel: string;
    amount: number;
    vendorName?: string | null;
    description?: string | null;
  }>;
  const expSummary = expQ.data?.summary;

  if (branchQ.isLoading) return <MfgLoadingPanel label="Loading…" />;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href={`/manufacturing/branches/${id}/incentives`} className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader title="Branch compliance" subtitle={String(branch?.name ?? 'Branch')} />
        <Link href="/manufacturing/branches/reports/tds" className="text-sm text-emerald-800 underline ml-auto">
          Consolidated TDS report
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 max-w-xl">
        <MfgField label="From">
          <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </MfgField>
        <MfgField label="To">
          <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </MfgField>
      </div>

      <MfgCard className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">Branch P&L (management)</p>
          {pl && (
            <div className="flex gap-2">
              <MfgBtn
                size="sm"
                variant="secondary"
                onClick={() => {
                  const ok = printBranchPlReport({
                    branchName: String(branch?.name ?? 'Branch'),
                    period: { from, to },
                    pl,
                  });
                  if (!ok) toast.error('Allow popups to print');
                }}
              >
                <Printer size={14} className="mr-1" /> Print
              </MfgBtn>
              <MfgBtn
                size="sm"
                variant="secondary"
                onClick={() => {
                  const ok = pdfBranchPlReport({
                    branchName: String(branch?.name ?? 'Branch'),
                    period: { from, to },
                    pl,
                  });
                  if (!ok) toast.error('Allow popups to save PDF');
                }}
              >
                <FileText size={14} className="mr-1" /> PDF
              </MfgBtn>
            </div>
          )}
        </div>
        {pl && (
          <div className="flex flex-wrap gap-2 items-end border-t border-stone-100 pt-3">
            <MfgField label="Email P&L to">
              <MfgInput
                type="email"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="ca@example.com"
                className="min-w-[200px]"
              />
            </MfgField>
            <MfgBtn
              size="sm"
              variant="secondary"
              disabled={!emailTo.trim() || emailM.isPending}
              onClick={() => emailM.mutate()}
            >
              <Mail size={14} className="mr-1" /> Send email
            </MfgBtn>
          </div>
        )}
        {plQ.isLoading ? <p className="text-sm text-stone-500">Loading P&L…</p> : (
          <div className="grid gap-2 sm:grid-cols-2 text-sm">
            <p>Gross sales: <strong>{formatInr(revenue?.grossSales ?? 0)}</strong></p>
            <p>Taxable sales: <strong>{formatInr(revenue?.taxableSales ?? 0)}</strong></p>
            <p>COGS (transfer cost): <strong>{formatInr(Number(pl?.cogs ?? 0))}</strong></p>
            {stockInflow?.taxableValueReceived != null ? (
              <p>
                Stock received (company transfer value):{' '}
                <strong>{formatInr(stockInflow.taxableValueReceived)}</strong>
                {stockInflow.transferCount != null ? (
                  <span className="text-stone-500"> · {stockInflow.transferCount} transfer(s)</span>
                ) : null}
              </p>
            ) : null}
            <p>Gross profit: <strong>{formatInr(Number(pl?.grossProfit ?? 0))}</strong></p>
            <p>Staff incentives: <strong>{formatInr(expenses?.incentives ?? 0)}</strong></p>
            <p>Partner commission (net): <strong>{formatInr(expenses?.partnerCommission ?? 0)}</strong></p>
            <p>Audit deductions: <strong>{formatInr(expenses?.auditDeductions ?? 0)}</strong></p>
            <p>Branch expenses (approved): <strong>{formatInr(expenses?.branchExpenses ?? 0)}</strong></p>
            {(expenses?.branchExpensesPending ?? 0) > 0 ? (
              <p className="text-amber-800">
                Pending branch expenses: <strong>{formatInr(expenses?.branchExpensesPending ?? 0)}</strong>
                {' '}({expenses?.branchExpensesPendingCount ?? 0} awaiting approval — not in net profit yet)
              </p>
            ) : null}
            <p className="sm:col-span-2 pt-2 border-t font-medium">
              Net branch profit: {formatInr(Number(pl?.netBranchProfit ?? 0))}
            </p>
          </div>
        )}
        <p className="text-2xs text-stone-500">{String(pl?.note ?? '')}</p>
      </MfgCard>

      <MfgCard className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">Branch expenses</p>
          <Link href={`/manufacturing/branches/${id}/expenses`} className="text-xs text-emerald-800 underline">
            Manage expenses →
          </Link>
        </div>
        {expQ.isLoading ? (
          <p className="text-sm text-stone-500">Loading expenses…</p>
        ) : !branchExpenses.length && !pendingBranchExpenses.length ? (
          <p className="text-sm text-stone-500">No branch-tagged expenses in this period.</p>
        ) : (
          <>
            <p className="text-sm text-stone-600">
              Approved: {expSummary?.approvedCount ?? expSummary?.count ?? 0} · {formatInr(expSummary?.approvedTotal ?? expSummary?.total ?? 0)}
              {(expSummary?.pendingCount ?? 0) > 0 ? (
                <span className="text-amber-800"> · Pending: {expSummary?.pendingCount} · {formatInr(expSummary?.pendingTotal ?? 0)}</span>
              ) : null}
            </p>
            {pendingBranchExpenses.length > 0 && (
              <p className="text-xs text-amber-800">{pendingBranchExpenses.length} expense(s) awaiting approval</p>
            )}
            <MfgCard className="overflow-hidden p-0">
              <MfgResponsiveTable>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-stone-50 text-left text-xs uppercase text-stone-600">
                      <th className="px-3 py-2">No</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Vendor</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branchExpenses.map((e) => (
                      <tr key={e.id} className="border-t">
                        <td className="px-3 py-2 font-mono text-xs">{e.expenseNo}</td>
                        <td className="px-3 py-2">{e.expenseDate}</td>
                        <td className="px-3 py-2">{e.categoryLabel}</td>
                        <td className="px-3 py-2">{e.vendorName ?? e.description ?? '—'}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatInr(e.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>
          </>
        )}
      </MfgCard>

      <MfgCard className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">GSTR-1 slice (retail counter)</p>
          <MfgBtn
            size="sm"
            variant="secondary"
            onClick={async () => {
              const month = from.slice(0, 7);
              try {
                const data = await manufacturingApi.branchGstr1JsonExport(id, month);
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `branch-gstr1-${month}-${String(branch?.code ?? id)}.json`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success('GSTR-1 JSON downloaded');
              } catch (e) {
                toast.error(e instanceof ApiError ? e.message : 'Export failed');
              }
            }}
          >
            <Download size={14} className="mr-1" /> JSON export
          </MfgBtn>
        </div>
        {gstrQ.isLoading ? <p className="text-sm text-stone-500">Loading GSTR slice…</p> : (
          <>
            <div className="grid gap-2 sm:grid-cols-3 text-sm">
              <p>Invoices: <strong>{gstrSummary?.invoiceCount ?? 0}</strong></p>
              <p>Taxable: <strong>{formatInr(gstrSummary?.taxable ?? 0)}</strong></p>
              <p>Output tax: <strong>{formatInr(gstrSummary?.totalTax ?? 0)}</strong></p>
              <p>CGST: <strong>{formatInr(gstrSummary?.cgst ?? 0)}</strong></p>
              <p>SGST: <strong>{formatInr(gstrSummary?.sgst ?? 0)}</strong></p>
            </div>
            {hsn.length ? (
              <MfgCard className="overflow-hidden p-0">
                <MfgResponsiveTable>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-stone-50 text-left text-xs uppercase text-stone-600">
                        <th className="px-3 py-2">HSN</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Taxable</th>
                        <th className="px-3 py-2 text-right">Tax</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hsn.map((h) => (
                        <tr key={String(h.hsnCode)} className="border-t">
                          <td className="px-3 py-2">{String(h.hsnCode)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{Number(h.quantity)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatInr(Number(h.taxable))}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatInr(Number(h.tax))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </MfgResponsiveTable>
              </MfgCard>
            ) : null}
            {invoices.length ? (
              <MfgCard className="overflow-hidden p-0">
                <MfgResponsiveTable>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-stone-50 text-left text-xs uppercase text-stone-600">
                        <th className="px-3 py-2">Bill</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2 text-right">Taxable</th>
                        <th className="px-3 py-2 text-right">Tax</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr key={String(inv.billNo)} className="border-t">
                          <td className="px-3 py-2">{String(inv.billNo)}</td>
                          <td className="px-3 py-2">{String(inv.billDate)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatInr(Number(inv.taxable))}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatInr(Number(inv.tax))}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatInr(Number(inv.grandTotal))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </MfgResponsiveTable>
              </MfgCard>
            ) : null}
          </>
        )}
        <p className="text-2xs text-stone-500">{String(gstr?.filingNote ?? '')}</p>
      </MfgCard>
    </div>
  );
}
