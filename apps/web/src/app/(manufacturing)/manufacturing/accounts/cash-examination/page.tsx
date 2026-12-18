'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { FileDown, Scale } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { monthRange, normalizeRetailBranches } from '@/components/manufacturing/mfg-finance-utils';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import { resolveBranchCashMetrics } from '@/components/manufacturing/mfg-branch-cash-metrics';
import { MfgBranchCashWhereMap } from '@/components/manufacturing/mfg-branch-cash-where-map';
import { buildBranchCashSnapshot } from '@/components/manufacturing/mfg-branch-cash-snapshot';
import {
  cashCollectedFromSaleBill,
  openBranchCashExaminationPdf,
  buildExaminationLedgerDisplay,
  type ExaminationCashBill,
  type ExaminationExpense,
  type ExaminationLedgerLine,
} from '@/features/manufacturing/ledger/branch-cash-examination-export.util';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';

type EmployeeRow = {
  id: string;
  fullName?: string;
  employeeCode?: string;
  mobile?: string | null;
};

type SaleBill = {
  billNo: string;
  billDate?: string;
  customerName?: string;
  grandTotal?: number;
  amountPaid?: number;
  paymentMode?: string;
  payments?: Array<{ paymentMode?: string | null; amount: number; receiptNo?: string }>;
  soldByName?: string | null;
};

export default function CashExaminationReportPage() {
  const perms = getMfgPermissions();
  const canAccess = mfgCan('manufacture.ledger', perms) || mfgCan('manufacture.reports', perms);
  const sp = useSearchParams();
  const { from, to } = monthRange();
  const [period, setPeriod] = useState({ from, to });
  const [branchId, setBranchId] = useState(sp.get('branch') ?? '');
  const [employeeId, setEmployeeId] = useState(sp.get('employee') ?? '');
  const [physicalCash, setPhysicalCash] = useState('');
  const [issueNote, setIssueNote] = useState('');

  useEffect(() => {
    const b = sp.get('branch');
    if (b) setBranchId(b);
    const e = sp.get('employee');
    if (e) setEmployeeId(e);
  }, [sp]);

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches', 'ACTIVE'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
    enabled: canAccess,
  });
  const branches = useMemo(() => normalizeRetailBranches(branchesQ.data), [branchesQ.data]);
  const branch = branches.find((b) => b.id === branchId);

  const staffQ = useQuery({
    queryKey: ['mfg-cash-exam-staff', branchId],
    queryFn: () => manufacturingApi.employees(true, { retailBranchId: branchId, workforceScope: 'branch' }),
    enabled: Boolean(branchId),
  });
  const employees = (staffQ.data?.employees ?? []) as EmployeeRow[];
  const employee = employees.find((e) => e.id === employeeId);

  const salesQ = useQuery({
    queryKey: ['mfg-cash-exam-sales', branchId, period],
    queryFn: () =>
      manufacturingApi.retailBranchSalesReport({
        branchId,
        from: period.from,
        to: period.to,
      }),
    enabled: Boolean(branchId),
  });

  const expensesQ = useQuery({
    queryKey: ['mfg-cash-exam-expenses', branchId, period],
    queryFn: () => manufacturingApi.branchExpenses(branchId, { from: period.from, to: period.to }),
    enabled: Boolean(branchId),
  });

  const cashPosQ = useQuery({
    queryKey: ['mfg-cash-exam-position', branchId],
    queryFn: () => manufacturingApi.treasuryCashPosition(branchId),
    enabled: Boolean(branchId),
  });

  const cashLedgerQ = useQuery({
    queryKey: ['mfg-cash-exam-ledger', branchId, period],
    queryFn: () => manufacturingApi.cashLedger('CASH', period.from, period.to, branchId),
    enabled: Boolean(branchId),
  });

  const cashBills = useMemo(() => {
    const bills = (salesQ.data?.bills ?? []) as SaleBill[];
    const rows: ExaminationCashBill[] = [];
    for (const b of bills) {
      const { cash, receiptNo } = cashCollectedFromSaleBill(b);
      if (cash <= 0) continue;
      rows.push({
        billDate: b.billDate,
        billNo: b.billNo,
        customerName: b.customerName,
        paymentMode: b.paymentMode,
        grandTotal: b.grandTotal,
        cashCollected: cash,
        receiptNo,
        soldByName: b.soldByName,
      });
    }
    return rows;
  }, [salesQ.data?.bills]);

  const ledgerLines = (cashLedgerQ.data?.entries ?? []) as ExaminationLedgerLine[];
  const pos = cashPosQ.data ?? {};
  const cashMetrics = resolveBranchCashMetrics(pos, cashLedgerQ.data);
  const ledgerBookBalance = Number(cashLedgerQ.data?.balance ?? 0);
  const ledgerDisplay = useMemo(
    () => buildExaminationLedgerDisplay(ledgerLines, ledgerBookBalance),
    [ledgerLines, ledgerBookBalance],
  );

  const expenses = useMemo(() => {
    const approved = (expensesQ.data?.expenses ?? []) as ExaminationExpense[];
    const pending = (expensesQ.data?.pendingExpenses ?? []) as ExaminationExpense[];
    return [...approved, ...pending];
  }, [expensesQ.data]);

  const physicalNum = physicalCash.trim() === '' ? null : Number(physicalCash);
  const gap =
    physicalNum != null && !Number.isNaN(physicalNum)
      ? cashMetrics.cashInSafe - physicalNum
      : null;

  const exportPdf = () => {
    if (!branch) return;
    const ok = openBranchCashExaminationPdf({
      branchName: branch.name,
      branchCode: branch.code,
      from: period.from,
      to: period.to,
      employeeName: employee?.fullName,
      employeeMobile: employee?.mobile ?? undefined,
      employeeCode: employee?.employeeCode,
      issueNote: issueNote.trim() || undefined,
      physicalCashDeclared:
        physicalNum != null && !Number.isNaN(physicalNum) ? physicalNum : null,
      cashInSafe: cashMetrics.cashInSafe,
      ledgerBookBalance,
      periodCashIn: cashMetrics.periodIn,
      periodCashOut: cashMetrics.periodOut,
      ledgerLines,
      cashBills,
      expenses,
    });
    if (!ok) toast.error('Allow pop-ups to download PDF');
    else toast.success('Examination report opened — Print → Save as PDF');
  };

  const loading = salesQ.isLoading || cashLedgerQ.isLoading || expensesQ.isLoading;
  const loadError = salesQ.isError || cashLedgerQ.isError || expensesQ.isError;

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgPageHeader
          eyebrow="Accounts · Audit"
          title="Cash examination report"
          subtitle="Employee cash disputes: date range, cash bills, ledger IN/OUT — export PDF for owner review"
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Cash examination' },
          ]}
          action={
            branchId ? (
              <MfgBtn size="sm" onClick={exportPdf} disabled={loading || !branch}>
                <FileDown size={14} className="mr-1" /> Download PDF
              </MfgBtn>
            ) : undefined
          }
        />

        <MfgCard padding="sm" className="text-sm text-stone-600 border-emerald-200 bg-emerald-50/40">
          <p className="font-semibold text-stone-900 inline-flex items-center gap-2">
            <Scale size={16} className="text-emerald-800" /> Where this lives in the app
          </p>
          <p className="mt-1">
            <strong>Manufacturing → Accounts → Cash examination</strong> (this page). Shortcuts:{' '}
            <Link href="/manufacturing/accounts" className="text-emerald-800 underline">Accounts home</Link>,{' '}
            <Link href="/manufacturing/accounts/branch-cash" className="text-emerald-800 underline">Branch cash ledger</Link>.
            URL: <code className="text-xs bg-white px-1 rounded">/manufacturing/accounts/cash-examination</code>
          </p>
        </MfgCard>

        <MfgCard padding="sm" className="flex flex-wrap gap-3 items-end">
          <MfgField label="Retail branch">
            <MfgSelect value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">Select branch</option>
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
          <MfgField label="Employee (optional)">
            <MfgSelect value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} disabled={!branchId}>
              <option value="">— Branch staff —</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName ?? 'Employee'}{e.mobile ? ` · ${e.mobile}` : ''}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Physical cash declared (₹)">
            <MfgInput
              type="number"
              inputMode="decimal"
              placeholder="e.g. 20350"
              value={physicalCash}
              onChange={(e) => setPhysicalCash(e.target.value)}
            />
          </MfgField>
        </MfgCard>

        <MfgField label="Issue note (optional, prints on PDF)">
          <textarea
            rows={2}
            className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900"
            placeholder="e.g. Manager says safe has ₹20,350 vs app cash ledger"
            value={issueNote}
            onChange={(e) => setIssueNote(e.target.value)}
          />
        </MfgField>

        {!branchId ? (
          <MfgCard padding="sm" className="text-sm text-stone-500">Select a branch and period, then download PDF.</MfgCard>
        ) : loadError ? (
          <MfgInlineError
            message="Could not load examination data"
            onRetry={() => {
              salesQ.refetch();
              cashLedgerQ.refetch();
              expensesQ.refetch();
              cashPosQ.refetch();
            }}
          />
        ) : (
          <>
            <MfgBranchCashWhereMap
              snapshot={buildBranchCashSnapshot(pos as Record<string, unknown>)}
              ledgerHref={
                branchId
                  ? `/manufacturing/accounts/branch-cash?branch=${encodeURIComponent(branchId)}`
                  : undefined
              }
            />

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <MfgCard padding="sm">
                <p className="text-2xs uppercase text-stone-500">Count manager safe only</p>
                <p className="text-xl font-bold text-stone-900">{formatInr(cashMetrics.cashInSafe)}</p>
                <p className="text-2xs text-stone-500 mt-1">Compare declared physical to this — not biller counters</p>
              </MfgCard>
              <MfgCard padding="sm">
                <p className="text-2xs uppercase text-stone-500">Period cash IN / OUT</p>
                <p className="text-xl font-bold text-stone-900">
                  {formatInr(cashMetrics.periodIn)} / {formatInr(cashMetrics.periodOut)}
                </p>
              </MfgCard>
              <MfgCard padding="sm">
                <p className="text-2xs uppercase text-stone-500">Cash bills (period)</p>
                <p className="text-xl font-bold text-stone-900">{cashBills.length} · {formatInr(cashBills.reduce((s, b) => s + b.cashCollected, 0))}</p>
              </MfgCard>
              <MfgCard padding="sm">
                <p className="text-2xs uppercase text-stone-500">Gap vs declared physical</p>
                <p className={`text-xl font-bold ${gap != null && gap > 0 ? 'text-red-700' : 'text-emerald-800'}`}>
                  {gap != null ? formatInr(gap) : '—'}
                </p>
              </MfgCard>
            </div>

            <MfgCard padding="sm">
              <h3 className="font-semibold text-stone-900 mb-2">Preview — cash sales bills</h3>
              <MfgResponsiveTable className="border-0 shadow-none">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                      <th className="py-2 pr-2">Date</th>
                      <th className="py-2 pr-2">Bill</th>
                      <th className="py-2 pr-2">Customer</th>
                      <th className="py-2 pr-2 text-right">Cash</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={4} className="py-4 text-center text-stone-500">Loading…</td></tr>
                    ) : cashBills.length === 0 ? (
                      <tr><td colSpan={4} className="py-4 text-center text-stone-500">No cash bills</td></tr>
                    ) : (
                      cashBills.map((b) => (
                        <tr key={b.billNo} className="border-b border-stone-100">
                          <td className="py-2 pr-2 text-xs">{String(b.billDate ?? '').slice(0, 10)}</td>
                          <td className="py-2 pr-2 font-mono text-xs">{b.billNo}</td>
                          <td className="py-2 pr-2 text-xs">{b.customerName ?? '—'}</td>
                          <td className="py-2 text-right font-medium">{formatInr(b.cashCollected)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>

            <MfgCard padding="sm">
              <h3 className="font-semibold text-stone-900 mb-2">Preview — cash ledger (period)</h3>
              <MfgResponsiveTable className="border-0 shadow-none">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                      <th className="py-2 pr-2">Date</th>
                      <th className="py-2 pr-2">Ref</th>
                      <th className="py-2 pr-2">IN</th>
                      <th className="py-2 pr-2">OUT</th>
                      <th className="py-2 text-right">Balance (calc)</th>
                      <th className="py-2 text-right">Period mvmt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerDisplay.map((e, i) => (
                      <tr key={`${e.refNo}-${i}`} className="border-b border-stone-100">
                        <td className="py-2 pr-2 text-xs">{String(e.entryDate).slice(0, 10)}</td>
                        <td className="py-2 pr-2 font-mono text-xs">{e.refNo ?? '—'}</td>
                        <td className="py-2 pr-2 text-emerald-700 text-xs">{e.direction === 'IN' ? formatInr(e.amount) : '—'}</td>
                        <td className="py-2 pr-2 text-red-700 text-xs">{e.direction === 'OUT' ? formatInr(e.amount) : '—'}</td>
                        <td className="py-2 text-right text-xs font-semibold">{formatInr(e.balanceCalculated)}</td>
                        <td className="py-2 text-right text-xs text-stone-600">{formatInr(e.periodMovement)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>

            <div className="flex justify-end">
              <MfgBtn onClick={exportPdf} disabled={loading}>
                <FileDown size={16} className="mr-2" /> Download examination PDF
              </MfgBtn>
            </div>
          </>
        )}
      </div>
    </MfgRoleGate>
  );
}
