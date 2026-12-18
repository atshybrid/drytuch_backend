'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import {
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
  MfgBtn,
  MfgKpiGrid,
} from '@/components/manufacturing/manufacturing-ui';
import { useMfgRetailBranchOptions } from '@/hooks/use-mfg-retail-branches';

function todayIso() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export default function BranchDayBookPage() {
  const perms = getMfgPermissions();
  const canAccess =
    mfgCan('manufacture.ledger', perms) ||
    mfgCan('manufacture.reports', perms) ||
    mfgCan('manufacture.branch.manage', perms);
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [branchId, setBranchId] = useState(sp.get('branch') ?? '');
  const [day, setDay] = useState(sp.get('date') ?? todayIso());

  const { branches, isLoading: branchesLoading, isError: branchesError, refetch: refetchBranches } =
    useMfgRetailBranchOptions(canAccess);

  const setBranchAndUrl = useCallback(
    (id: string) => {
      setBranchId(id);
      const params = new URLSearchParams(sp.toString());
      if (id) params.set('branch', id);
      else params.delete('branch');
      if (day) params.set('date', day);
      router.replace(`${pathname}?${params}`, { scroll: false });
    },
    [pathname, router, sp, day],
  );

  const setDayAndUrl = useCallback(
    (d: string) => {
      setDay(d);
      const params = new URLSearchParams(sp.toString());
      if (branchId) params.set('branch', branchId);
      if (d) params.set('date', d);
      router.replace(`${pathname}?${params}`, { scroll: false });
    },
    [pathname, router, sp, branchId],
  );

  useEffect(() => {
    const b = sp.get('branch');
    const d = sp.get('date');
    if (b && b !== branchId) setBranchId(b);
    if (d && d !== day) setDay(d);
  }, [sp, branchId, day]);

  useEffect(() => {
    if (branchId || branchesLoading || branches.length !== 1) return;
    setBranchAndUrl(branches[0]!.id);
  }, [branchId, branches, branchesLoading, setBranchAndUrl]);

  const branch = branches.find((b) => b.id === branchId);

  const reportQ = useQuery({
    queryKey: ['mfg-branch-daily-desk', branchId, day],
    queryFn: () => manufacturingApi.branchDailyDesk(branchId, day),
    enabled: Boolean(branchId && day),
  });

  const r = reportQ.data as Record<string, unknown> | undefined;
  const sales = (r?.sales ?? {}) as Record<string, unknown>;
  const money = (r?.money ?? {}) as Record<string, unknown>;
  const profit = (r?.profit ?? {}) as Record<string, unknown>;
  const monthBook = (r?.monthBook ?? {}) as Record<string, unknown>;
  const stockIn = (r?.stockIn ?? {}) as Record<string, unknown>;
  const expenses = (r?.expenses ?? {}) as Record<string, unknown>;

  const byProduct = (sales.byProduct ?? []) as Array<{
    productName: string;
    variantName?: string | null;
    qty: number;
    amount: number;
  }>;
  const byStaff = (sales.byStaff ?? []) as Array<{
    staffName: string;
    employeeCode?: string;
    billCount: number;
    grandTotal: number;
  }>;
  const invoices = (sales.invoices ?? []) as Array<Record<string, unknown>>;
  const expenseItems = (expenses.items ?? []) as Array<Record<string, unknown>>;
  const ledgerLines = (money.ledgerLines ?? []) as Array<Record<string, unknown>>;
  const paymentSplit = (sales.paymentSplit ?? {}) as Record<string, number>;

  const moneyByAccount = money.byAccount as Record<string, { in: number; out: number }> | undefined;

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgPageHeader
          eyebrow="Accounts"
          title="Branch day book"
          subtitle="One branch · one day — sales (item & invoice), GST, money in/out, expenses, stock in, approx profit. Month block = incentive, rent, branch expenses."
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Branch day book' },
          ]}
        />

        <MfgCard padding="sm" className="flex flex-wrap gap-3 items-end">
          <MfgField label="Retail branch">
            <MfgSelect
              value={branchId}
              onChange={(e) => setBranchAndUrl(e.target.value)}
              disabled={branchesLoading}
            >
              <option value="">{branchesLoading ? 'Loading…' : 'Select branch'}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Business date">
            <MfgInput type="date" value={day} onChange={(e) => setDayAndUrl(e.target.value)} />
          </MfgField>
          <MfgBtn size="sm" variant="ghost" onClick={() => setDayAndUrl(todayIso())}>
            Today
          </MfgBtn>
          {branchId ? (
            <Link href={`/manufacturing/accounts/branch-desk?branch=${branchId}`}>
              <MfgBtn size="sm" variant="secondary">
                Period desk
              </MfgBtn>
            </Link>
          ) : null}
        </MfgCard>

        {branchesError ? (
          <MfgInlineError message="Could not load branches" onRetry={() => void refetchBranches()} />
        ) : null}

        {!branchId ? (
          <MfgCard padding="sm" className="text-sm text-stone-500">
            Select branch and date to see the complete day picture.
          </MfgCard>
        ) : reportQ.isError ? (
          <MfgInlineError message="Could not load day book" onRetry={() => void reportQ.refetch()} />
        ) : reportQ.isLoading ? (
          <MfgCard padding="sm" className="text-sm text-stone-500">
            Loading {branch?.name ?? 'branch'} · {day}…
          </MfgCard>
        ) : (
          <>
            <p className="text-sm font-semibold text-stone-800 px-1">
              {branch?.name} · {day}
            </p>

            <MfgKpiGrid
              items={[
                {
                  label: 'Sales (invoices)',
                  value: formatInr(Number(sales.grossTotal ?? 0)),
                  hint: `${sales.billCount ?? 0} bills · GST ${formatInr(Number(sales.gst ?? 0))}`,
                  tone: 'ok',
                },
                {
                  label: 'Money in (ledger)',
                  value: formatInr(Number(money.totalIn ?? 0)),
                  hint: 'Cash + UPI + bank ledger IN this day',
                  tone: 'default',
                },
                {
                  label: 'Money out (ledger)',
                  value: formatInr(Number(money.totalOut ?? 0)),
                  hint: 'Expenses + deposits + handover adjust',
                  tone: 'warn',
                },
                {
                  label: 'Approx net profit (day)',
                  value: formatInr(Number(profit.netProfit ?? 0)),
                  hint: `Gross ${formatInr(Number(profit.grossProfit ?? 0))} − ops ${formatInr(Number(profit.operatingExpenses ?? 0))}`,
                  tone: (Number(profit.netProfit ?? 0) >= 0 ? 'ok' : 'warn') as 'ok' | 'warn',
                },
              ]}
            />

            <MfgCard padding="sm">
              <h3 className="font-semibold text-stone-900 mb-2">Payment split (sales)</h3>
              <p className="text-sm text-stone-600 tabular-nums">
                Cash {formatInr(paymentSplit.cash ?? 0)} · UPI {formatInr(paymentSplit.upi ?? 0)} · Card/Bank{' '}
                {formatInr(paymentSplit.bank ?? 0)}
              </p>
            </MfgCard>

            <div className="grid gap-4 lg:grid-cols-2">
              <MfgCard padding="sm">
                <h3 className="font-semibold text-stone-900 mb-3">Goods out — item-wise sales (qty)</h3>
                <MfgResponsiveTable className="border-0 shadow-none">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                        <th className="py-2 pr-2">Product</th>
                        <th className="py-2 pr-2 text-right">Qty</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {byProduct.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-4 text-stone-500 text-center">
                            No sales lines
                          </td>
                        </tr>
                      ) : (
                        byProduct.map((p, i) => (
                          <tr key={`${p.productName}-${i}`} className="border-b border-stone-100">
                            <td className="py-2 pr-2">
                              {p.productName}
                              {p.variantName ? (
                                <span className="block text-2xs text-stone-500">{p.variantName}</span>
                              ) : null}
                            </td>
                            <td className="py-2 pr-2 text-right tabular-nums">{p.qty}</td>
                            <td className="py-2 text-right font-medium">{formatInr(p.amount)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </MfgResponsiveTable>
              </MfgCard>

              <MfgCard padding="sm">
                <h3 className="font-semibold text-stone-900 mb-3">Goods in — stock received (depot)</h3>
                <p className="text-sm text-stone-700">
                  Transfers: <strong>{stockIn.transferCount ?? 0}</strong> · Lines:{' '}
                  <strong>{stockIn.lineCount ?? 0}</strong>
                </p>
                <p className="text-sm text-stone-700 mt-1 tabular-nums">
                  Taxable value received: {formatInr(Number(stockIn.taxableValueReceived ?? 0))}
                </p>
              </MfgCard>
            </div>

            <MfgCard padding="sm">
              <h3 className="font-semibold text-stone-900 mb-3">Employee sales (day)</h3>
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
                        <td className="py-2 pr-2">
                          {s.staffName}
                          {s.employeeCode ? (
                            <span className="text-stone-400 text-2xs ml-1">({s.employeeCode})</span>
                          ) : null}
                        </td>
                        <td className="py-2 pr-2 text-right">{s.billCount}</td>
                        <td className="py-2 text-right font-medium">{formatInr(s.grandTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>

            <MfgCard padding="sm">
              <h3 className="font-semibold text-stone-900 mb-3">Invoices (sales in)</h3>
              <MfgResponsiveTable className="border-0 shadow-none">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                      <th className="py-2 pr-2">Bill no</th>
                      <th className="py-2 pr-2">Customer</th>
                      <th className="py-2 pr-2">Biller</th>
                      <th className="py-2 pr-2">Mode</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => (
                      <tr key={String(inv.id)} className="border-b border-stone-100">
                        <td className="py-2 pr-2 font-mono text-xs">{String(inv.billNo)}</td>
                        <td className="py-2 pr-2 text-xs">{String(inv.customerName ?? '—')}</td>
                        <td className="py-2 pr-2 text-xs">{String(inv.soldByName ?? '—')}</td>
                        <td className="py-2 pr-2 text-xs">{String(inv.paymentLabel ?? inv.paymentMode ?? '—')}</td>
                        <td className="py-2 text-right font-medium">{formatInr(Number(inv.grandTotal ?? 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>

            <MfgCard padding="sm">
              <h3 className="font-semibold text-stone-900 mb-3">Account-wise money (ledger)</h3>
              <p className="text-xs text-stone-500 mb-2">Per account totals for this day only.</p>
              <div className="flex flex-wrap gap-3 text-sm">
                {moneyByAccount &&
                  Object.entries(moneyByAccount).map(([acc, v]) => (
                    <span key={acc} className="rounded-lg bg-stone-100 px-3 py-1.5 tabular-nums">
                      {acc}: IN {formatInr(v.in)} · OUT {formatInr(v.out)}
                    </span>
                  ))}
              </div>
            </MfgCard>

            <MfgCard padding="sm">
              <h3 className="font-semibold text-stone-900 mb-3">Expenses out (approved)</h3>
              <MfgResponsiveTable className="border-0 shadow-none">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                      <th className="py-2 pr-2">No</th>
                      <th className="py-2 pr-2">Category</th>
                      <th className="py-2 pr-2">Note</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenseItems.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-stone-500 text-center">
                          No approved expenses this day
                        </td>
                      </tr>
                    ) : (
                      expenseItems.map((e) => (
                        <tr key={String(e.id)} className="border-b border-stone-100">
                          <td className="py-2 pr-2 font-mono text-xs">{String(e.expenseNo ?? '')}</td>
                          <td className="py-2 pr-2 text-xs">{String(e.categoryLabel ?? '')}</td>
                          <td className="py-2 pr-2 text-xs truncate max-w-[200px]">
                            {String(e.description ?? '')}
                          </td>
                          <td className="py-2 text-right text-red-800 font-medium">
                            {formatInr(Number(e.amount ?? 0))}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </MfgResponsiveTable>
              <p className="text-sm font-medium mt-2">Day expenses total: {formatInr(Number(expenses.approvedTotal ?? 0))}</p>
            </MfgCard>

            <MfgCard padding="sm" className="border-blue-200 bg-blue-50/40">
              <h3 className="font-semibold text-blue-950 mb-2">Month book (context for this month)</h3>
              <p className="text-2xs text-stone-600 mb-3">
                {String(monthBook.from)} → {String(monthBook.to)} · salaries via company payroll (not daily)
              </p>
              <ul className="text-sm text-stone-800 space-y-1 tabular-nums">
                <li>Month sales: {formatInr(Number(monthBook.grossSales ?? 0))}</li>
                <li>GST collected: {formatInr(Number(monthBook.gstCollected ?? 0))}</li>
                <li>Staff incentives (approved): {formatInr(Number(monthBook.incentivesApproved ?? 0))}</li>
                <li>
                  Incentive (draft approx): {formatInr(Number(monthBook.incentivesPendingApprox ?? 0))}
                  {monthBook.incentivesPendingStatus
                    ? ` · ${String(monthBook.incentivesPendingStatus)}`
                    : ''}
                </li>
                <li>Rent / lease (month, approved): {formatInr(Number(monthBook.rentAndLease ?? 0))}</li>
                <li>All branch expenses (month): {formatInr(Number(monthBook.branchExpensesApproved ?? 0))}</li>
                <li className="font-semibold pt-1">
                  Month net profit (approx): {formatInr(Number(monthBook.netProfitMonth ?? 0))}
                </li>
              </ul>
              <p className="text-2xs text-stone-500 mt-2">{String(monthBook.salariesNote ?? '')}</p>
            </MfgCard>

            <MfgCard padding="sm">
              <h3 className="font-semibold text-stone-900 mb-3">Ledger lines (detail)</h3>
              <MfgResponsiveTable className="border-0 shadow-none max-h-80 overflow-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                      <th className="py-2 pr-2">Acct</th>
                      <th className="py-2 pr-2">Type</th>
                      <th className="py-2 pr-2">Ref</th>
                      <th className="py-2 text-right">In/Out</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerLines.map((e, i) => (
                      <tr key={`${e.refNo}-${i}`} className="border-b border-stone-100">
                        <td className="py-2 pr-2 text-xs">{String(e.account)}</td>
                        <td className="py-2 pr-2 text-xs">{String(e.sourceType)}</td>
                        <td className="py-2 pr-2 text-xs truncate max-w-[140px]" title={String(e.narration ?? '')}>
                          {String(e.narration ?? e.refNo ?? '—')}
                        </td>
                        <td className="py-2 text-right text-xs font-medium">
                          {e.direction === 'IN' ? '+' : '−'}
                          {formatInr(Number(e.amount ?? 0))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>
          </>
        )}
      </div>
    </MfgRoleGate>
  );
}
