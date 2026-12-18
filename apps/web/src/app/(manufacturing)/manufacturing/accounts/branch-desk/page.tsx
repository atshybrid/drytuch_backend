'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, FileText, Receipt, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { monthRange } from '@/components/manufacturing/mfg-finance-utils';
import { useMfgRetailBranchOptions } from '@/hooks/use-mfg-retail-branches';
import { MfgBranchCashKpiCards } from '@/components/manufacturing/mfg-branch-cash-kpi-cards';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import { openBranchDailyBookPdf } from '@/features/manufacturing/ledger/branch-desk-export.util';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgKpiGrid,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { RetailBillPayCell } from '@/components/manufacturing/retail-upi-payment-ui';
import { MfgBranchCashWhereMap } from '@/components/manufacturing/mfg-branch-cash-where-map';
import { MfgBranchCashFlowNote } from '@/components/manufacturing/mfg-branch-cash-flow-note';
import { buildBranchCashSnapshot } from '@/components/manufacturing/mfg-branch-cash-snapshot';
import { resolveBranchCashMetrics } from '@/components/manufacturing/mfg-branch-cash-metrics';

type Bill = {
  id: string;
  billNo: string;
  billDate?: string;
  customerName?: string;
  grandTotal?: number;
  paymentMode?: string;
  paymentLabel?: string;
  payments?: Array<{
    paymentMode?: string;
    amount?: number;
    notes?: string | null;
    transactionRef?: string | null;
    documentUrl?: string | null;
    documentName?: string | null;
  }>;
  soldByName?: string | null;
  soldByCode?: string | null;
};

type LedgerEntry = {
  id: string;
  entryDate: string;
  direction: string;
  amount: number;
  sourceType: string;
  refNo?: string;
  narration?: string;
};

type ExpenseRow = {
  id: string;
  expenseNo?: string;
  expenseDate: string;
  categoryLabel?: string;
  amount: number;
  submittedBy?: string | null;
  approvalStatus?: string;
};

type StaffRow = {
  staffName: string;
  employeeCode?: string;
  billCount: number;
  grandTotal: number;
};

type PlReport = {
  grossProfit?: number;
  netBranchProfit?: number;
  cogs?: number;
  expenses?: {
    branchExpenses?: number;
    branchExpensesPending?: number;
    branchExpensesPendingCount?: number;
    total?: number;
  };
};

function daysInRange(from: string, to: string) {
  const a = new Date(from);
  const b = new Date(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 1;
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86400000) + 1);
}

function todayIso() {
  return new Date().toLocaleDateString('en-CA');
}

export default function BranchDailyDeskPage() {
  const perms = getMfgPermissions();
  const canAccess = mfgCan('manufacture.ledger', perms) || mfgCan('manufacture.reports', perms);
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { from, to } = monthRange();
  const [period, setPeriod] = useState({ from, to });
  const [branchId, setBranchId] = useState(sp.get('branch') ?? '');

  const { branches, isLoading: branchesLoading, isError: branchesError, refetch: refetchBranches } =
    useMfgRetailBranchOptions(canAccess);

  useEffect(() => {
    const fromUrl = sp.get('branch');
    if (fromUrl && fromUrl !== branchId) setBranchId(fromUrl);
  }, [sp, branchId]);

  const setBranchAndUrl = useCallback(
    (id: string) => {
      setBranchId(id);
      const params = new URLSearchParams(sp.toString());
      if (id) params.set('branch', id);
      else params.delete('branch');
      const q = params.toString();
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    },
    [pathname, router, sp],
  );

  useEffect(() => {
    if (branchId || branchesLoading || branches.length !== 1) return;
    setBranchAndUrl(branches[0]!.id);
  }, [branchId, branches, branchesLoading, setBranchAndUrl]);

  const branch = branches.find((b) => b.id === branchId);

  const salesQ = useQuery({
    queryKey: ['mfg-branch-desk-sales', branchId, period],
    queryFn: () =>
      manufacturingApi.retailBranchSalesReport({
        branchId,
        from: period.from,
        to: period.to,
      }),
    enabled: Boolean(branchId),
  });

  const expensesQ = useQuery({
    queryKey: ['mfg-branch-desk-expenses', branchId, period],
    queryFn: () =>
      manufacturingApi.branchExpenses(branchId, { from: period.from, to: period.to }),
    enabled: Boolean(branchId),
  });

  const plQ = useQuery({
    queryKey: ['mfg-branch-desk-pl', branchId, period],
    queryFn: () =>
      manufacturingApi.branchPlReport(branchId, { from: period.from, to: period.to }),
    enabled: Boolean(branchId),
  });

  const cashPosQ = useQuery({
    queryKey: ['mfg-branch-desk-cash', branchId],
    queryFn: () => manufacturingApi.treasuryCashPosition(branchId),
    enabled: Boolean(branchId),
  });

  const cashLedgerQ = useQuery({
    queryKey: ['mfg-branch-desk-cash-ledger', branchId, period],
    queryFn: () => manufacturingApi.cashLedger('CASH', period.from, period.to, branchId),
    enabled: Boolean(branchId),
  });

  const ledgerQ = useQuery({
    queryKey: ['mfg-branch-desk-ledger', branchId, period],
    queryFn: () => manufacturingApi.dayBook(period.from, period.to, branchId),
    enabled: Boolean(branchId),
  });

  const bills = (salesQ.data?.bills ?? []) as Bill[];
  const summary = salesQ.data?.summary;
  const byStaff = (salesQ.data?.byStaff ?? []) as StaffRow[];
  const entries = (ledgerQ.data?.entries ?? []) as LedgerEntry[];
  const pos = cashPosQ.data ?? {};
  const cashMetrics = resolveBranchCashMetrics(pos, cashLedgerQ.data);
  const cashDesk = pos.cashDesk as { billers?: Array<Record<string, unknown>> } | undefined;
  const billerRows =
    cashDesk?.billers?.map((b) => ({
      operatorName: String(b.operatorName ?? 'Biller'),
      businessDate: String(b.businessDate ?? ''),
      cashInDrawer: Number(b.cashInDrawer ?? 0),
      needsManagerApproval: Boolean(b.needsManagerApproval),
      status: b.status != null ? String(b.status) : undefined,
    })) ?? [];
  const cashSnapshot = buildBranchCashSnapshot(pos);
  const pl = (plQ.data ?? {}) as PlReport;
  const expSummary = expensesQ.data?.summary;
  const approvedExpenses = (expensesQ.data?.expenses ?? []) as ExpenseRow[];
  const pendingExpenses = (expensesQ.data?.pendingExpenses ?? []) as ExpenseRow[];

  const moneyIn = entries.filter((e) => e.direction === 'IN').reduce((s, e) => s + Number(e.amount), 0);
  const moneyOut = entries.filter((e) => e.direction === 'OUT').reduce((s, e) => s + Number(e.amount), 0);
  const approvedExpenseTotal = Number(expSummary?.approvedTotal ?? pl.expenses?.branchExpenses ?? 0);
  const pendingExpenseTotal = Number(expSummary?.pendingTotal ?? pl.expenses?.branchExpensesPending ?? 0);
  const dayCount = daysInRange(period.from, period.to);
  const avgExpensePerDay = approvedExpenseTotal / dayCount;

  const exportPdf = () => {
    if (!branch) return;
    const ok = openBranchDailyBookPdf({
      branchName: branch.name,
      branchCode: branch.code,
      from: period.from,
      to: period.to,
      salesTotal: Number(summary?.grandTotal ?? 0),
      billCount: Number(summary?.billCount ?? 0),
      expensesApproved: approvedExpenseTotal,
      expensesPending: pendingExpenseTotal,
      netProfit: Number(pl.netBranchProfit ?? 0),
      grossProfit: Number(pl.grossProfit ?? 0),
      cashInDrawer: cashMetrics.cashInSafe,
      cashPeriodNet: cashMetrics.periodNet,
      ledgerIn: moneyIn,
      ledgerOut: moneyOut,
      avgExpensePerDay,
      bills,
      expenses: approvedExpenses,
      ledger: entries,
      byStaff,
    });
    if (!ok) toast.error('Allow popups to export PDF');
    else toast.success('Branch book opened — Print → Save as PDF');
  };

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgPageHeader
          eyebrow="Accounts"
          title="Branch daily desk"
          subtitle="Sales & expenses for the period · branch cash: manager + billers + total + bank deposit max"
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Branch desk' },
          ]}
          action={
            branchId ? (
              <MfgBtn size="sm" variant="secondary" onClick={exportPdf} disabled={salesQ.isLoading}>
                <FileText size={14} className="mr-1" /> Export branch book (PDF)
              </MfgBtn>
            ) : undefined
          }
        />

        <MfgCard padding="sm" className="flex flex-wrap gap-3 items-end">
          <MfgField label="Retail branch">
            <MfgSelect
              value={branchId}
              onChange={(e) => setBranchAndUrl(e.target.value)}
              disabled={branchesLoading}
            >
              <option value="">
                {branchesLoading ? 'Loading branches…' : 'Select branch'}
              </option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="From">
            <MfgInput type="date" value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} />
          </MfgField>
          <MfgField label="To">
            <MfgInput type="date" value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} />
          </MfgField>
          <MfgBtn
            size="sm"
            variant="ghost"
            onClick={() => {
              const t = todayIso();
              setPeriod({ from: t, to: t });
            }}
          >
            Today
          </MfgBtn>
          {branchId && period.from === period.to ? (
            <Link href={`/manufacturing/accounts/branch-day-book?branch=${branchId}&date=${period.from}`}>
              <MfgBtn size="sm" variant="secondary">Full day book</MfgBtn>
            </Link>
          ) : null}
        </MfgCard>

        {branchesError ? (
          <MfgInlineError message="Could not load branches" onRetry={() => void refetchBranches()} />
        ) : null}
        {!branchesLoading && branches.length === 0 && !branchesError ? (
          <MfgCard padding="sm" className="text-sm text-amber-800">
            No retail branches on your login. Ask HQ to assign you as branch staff or branch manager.
          </MfgCard>
        ) : null}

        {!branchId ? (
          <MfgCard padding="sm" className="text-sm text-stone-500">Pick a branch to see daily business.</MfgCard>
        ) : (
          <>
            <p className="text-sm font-medium text-stone-800 px-1">{branch?.name} ({branch?.code})</p>

            <MfgBranchCashWhereMap
              snapshot={cashSnapshot}
              billers={billerRows}
              ledgerHref={
                branchId
                  ? `/manufacturing/accounts/branch-cash?branch=${encodeURIComponent(branchId)}`
                  : undefined
              }
            />

            <MfgBranchCashFlowNote />

            <MfgBranchCashKpiCards
              metrics={cashMetrics}
              periodFrom={period.from}
              periodTo={period.to}
              compact
            />

            <MfgKpiGrid
              items={[
                {
                  label: 'Sales (period)',
                  value: formatInr(Number(summary?.grandTotal ?? 0)),
                  hint: `${summary?.billCount ?? 0} bills`,
                  tone: 'ok',
                },
                {
                  label: 'Branch expenses',
                  value: formatInr(approvedExpenseTotal),
                  hint: `Avg/day ${formatInr(avgExpensePerDay)} · pending ${formatInr(pendingExpenseTotal)}`,
                  tone: approvedExpenseTotal > 0 ? 'warn' : 'default',
                },
                {
                  label: 'Est. net profit',
                  value: formatInr(Number(pl.netBranchProfit ?? 0)),
                  hint: `Gross ${formatInr(Number(pl.grossProfit ?? 0))} − COGS/expenses`,
                  tone: (pl.netBranchProfit ?? 0) >= 0 ? 'ok' : 'warn',
                },
                {
                  label: 'Day book in (all)',
                  value: formatInr(moneyIn),
                  hint: 'Cash + bank + UPI in day book for period',
                  tone: 'default',
                },
                {
                  label: 'Day book out (all)',
                  value: formatInr(moneyOut),
                  hint: 'All payment rails — see cash cards above for CASH only',
                  tone: 'default',
                },
              ]}
            />

            <div className="flex flex-wrap gap-2">
              <Link href={`/manufacturing/accounts/branch-cash?branch=${branchId}`}>
                <MfgBtn variant="secondary" size="sm"><Wallet size={14} className="mr-1 inline" /> Cash ledger</MfgBtn>
              </Link>
              <Link href={`/manufacturing/branches/${branchId}/expenses`}>
                <MfgBtn variant="secondary" size="sm">Branch expenses</MfgBtn>
              </Link>
              <Link href={`/manufacturing/accounts/voucher?branch=${branchId}&dir=IN`}>
                <MfgBtn variant="secondary" size="sm">Record receipt</MfgBtn>
              </Link>
              <Link href={`/manufacturing/sales`}>
                <MfgBtn variant="ghost" size="sm"><Receipt size={14} className="mr-1 inline" /> All sales</MfgBtn>
              </Link>
              <Link href={`/manufacturing/accounts/day-book?branch=${branchId}`}>
                <MfgBtn variant="ghost" size="sm">Day book</MfgBtn>
              </Link>
            </div>

            {salesQ.isError || ledgerQ.isError || expensesQ.isError ? (
              <MfgInlineError
                message="Could not load branch data"
                onRetry={() => {
                  salesQ.refetch();
                  ledgerQ.refetch();
                  cashPosQ.refetch();
                  expensesQ.refetch();
                  plQ.refetch();
                }}
              />
            ) : (
              <div className="space-y-4">
                {byStaff.length > 0 ? (
                  <MfgCard padding="sm">
                    <h3 className="font-semibold text-stone-900 mb-3">Sales by employee</h3>
                    <MfgResponsiveTable className="border-0 shadow-none">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                            <th className="py-2 pr-2">Staff</th>
                            <th className="py-2 pr-2 text-right">Bills</th>
                            <th className="py-2 text-right">Sales</th>
                          </tr>
                        </thead>
                        <tbody>
                          {byStaff.map((s) => (
                            <tr key={s.staffName + (s.employeeCode ?? '')} className="border-b border-stone-100">
                              <td className="py-2 pr-2 text-xs font-medium">
                                {s.staffName}
                                {s.employeeCode ? <span className="text-stone-400 ml-1">({s.employeeCode})</span> : null}
                              </td>
                              <td className="py-2 pr-2 text-right text-xs">{s.billCount}</td>
                              <td className="py-2 text-right font-medium">{formatInr(s.grandTotal)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </MfgResponsiveTable>
                  </MfgCard>
                ) : null}

                <div className="grid gap-4 lg:grid-cols-2">
                  <MfgCard padding="sm">
                    <h3 className="font-semibold text-stone-900 mb-3">Sales bills</h3>
                    <MfgResponsiveTable className="border-0 shadow-none">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                            <th className="py-2 pr-2">Bill</th>
                            <th className="py-2 pr-2">Sold by</th>
                            <th className="py-2 pr-2">Customer</th>
                            <th className="py-2 pr-2">Mode</th>
                            <th className="py-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {salesQ.isLoading ? (
                            <tr><td colSpan={5} className="py-6 text-center text-stone-500">Loading…</td></tr>
                          ) : bills.length === 0 ? (
                            <tr><td colSpan={5} className="py-6 text-center text-stone-500">No bills in period</td></tr>
                          ) : (
                            bills.map((b) => (
                              <tr key={b.id} className="border-b border-stone-100">
                                <td className="py-2 pr-2 font-mono text-xs">{b.billNo}</td>
                                <td className="py-2 pr-2 text-xs">{b.soldByName ?? '—'}</td>
                                <td className="py-2 pr-2 text-xs truncate max-w-[100px]">{b.customerName ?? '—'}</td>
                                <td className="py-2 pr-2 text-xs align-top">
                                  <RetailBillPayCell
                                    paymentLabel={b.paymentLabel}
                                    paymentMode={b.paymentMode}
                                    payments={b.payments}
                                  />
                                </td>
                                <td className="py-2 text-right font-medium">{formatInr(Number(b.grandTotal ?? 0))}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </MfgResponsiveTable>
                  </MfgCard>

                  <MfgCard padding="sm">
                    <h3 className="font-semibold text-stone-900 mb-3">Branch expenses (approved)</h3>
                    <MfgResponsiveTable className="border-0 shadow-none">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                            <th className="py-2 pr-2">Date</th>
                            <th className="py-2 pr-2">Category</th>
                            <th className="py-2 pr-2">By</th>
                            <th className="py-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {expensesQ.isLoading ? (
                            <tr><td colSpan={4} className="py-6 text-center text-stone-500">Loading…</td></tr>
                          ) : approvedExpenses.length === 0 ? (
                            <tr><td colSpan={4} className="py-6 text-center text-stone-500">No approved expenses</td></tr>
                          ) : (
                            approvedExpenses.map((e) => (
                              <tr key={e.id} className="border-b border-stone-100">
                                <td className="py-2 pr-2 text-xs">{e.expenseDate}</td>
                                <td className="py-2 pr-2 text-xs">{e.categoryLabel ?? '—'}</td>
                                <td className="py-2 pr-2 text-xs truncate max-w-[80px]">{e.submittedBy ?? '—'}</td>
                                <td className="py-2 text-right font-medium text-red-800">{formatInr(e.amount)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </MfgResponsiveTable>
                    {pendingExpenses.length > 0 ? (
                      <p className="text-2xs text-amber-800 mt-2">
                        {pendingExpenses.length} pending ({formatInr(pendingExpenseTotal)}) — approve under Branch expenses
                      </p>
                    ) : null}
                  </MfgCard>
                </div>

                <MfgCard padding="sm">
                  <h3 className="font-semibold text-stone-900 mb-3">All money movement (period)</h3>
                  <MfgResponsiveTable className="border-0 shadow-none">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                          <th className="py-2 pr-2">Date</th>
                          <th className="py-2 pr-2">Type</th>
                          <th className="py-2 pr-2">Ref</th>
                          <th className="py-2 pr-2">Narration</th>
                          <th className="py-2 text-right">In/Out</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledgerQ.isLoading ? (
                          <tr><td colSpan={5} className="py-6 text-center text-stone-500">Loading…</td></tr>
                        ) : entries.length === 0 ? (
                          <tr><td colSpan={5} className="py-6 text-center text-stone-500">No ledger lines</td></tr>
                        ) : (
                          entries.map((e) => (
                            <tr key={e.id} className="border-b border-stone-100">
                              <td className="py-2 pr-2 text-xs">{new Date(e.entryDate).toLocaleDateString('en-IN')}</td>
                              <td className="py-2 pr-2 text-xs">{e.sourceType.replace(/_/g, ' ')}</td>
                              <td className="py-2 pr-2 font-mono text-xs">{e.refNo ?? '—'}</td>
                              <td className="py-2 pr-2 text-xs truncate max-w-[160px]" title={e.narration ?? ''}>{e.narration ?? '—'}</td>
                              <td className="py-2 text-right text-xs font-medium">
                                {e.direction === 'IN' ? (
                                  <span className="text-emerald-700 inline-flex gap-0.5 justify-end"><ArrowDownLeft size={12} />{formatInr(e.amount)}</span>
                                ) : (
                                  <span className="text-red-700 inline-flex gap-0.5 justify-end"><ArrowUpRight size={12} />{formatInr(e.amount)}</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </MfgResponsiveTable>
                </MfgCard>
              </div>
            )}
          </>
        )}
      </div>
    </MfgRoleGate>
  );
}
