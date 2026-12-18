'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CalendarRange,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { getMfgPermissions, mfgCanManageHrm, mfgCanReadHrm, mfgCanViewFinanceSensitive } from '@/lib/mfg-permissions';
import { formatInr } from '@/lib/utils';
import { openPrintPreviewWindow, writePrintPreview } from '@/lib/mfg-print-preview';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';
import { HrmSubNav } from '@/components/manufacturing/hrm-sub-nav';
import {
  HrmPayrollAdvanceDeductionDesk,
  HrmPayrollLineEditor,
} from '@/components/manufacturing/hrm-advanced-panels';
import { buildPayslipHtml, type PayslipLine } from './payslip-html';
import { cn } from '@/lib/utils';

function istToday() {
  const d = new Date();
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

function monthStart(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function lastMonthRange() {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  const from = monthStart(d);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
  return { from, to };
}

function toastApiError(e: unknown, fallback = 'Request failed') {
  if (e instanceof ApiError) toast.error(e.message);
  else if (e instanceof Error) toast.error(e.message);
  else toast.error(fallback);
}

type PreviewLine = Record<string, unknown>;

function payrollStatusChip(status: string) {
  return <MfgStatusChip status={status} />;
}

function exportPreviewCsv(lines: PreviewLine[], from: string, to: string, includeTds: boolean) {
  const header = [
    'Employee',
    'Code',
    'Days',
    'Wage type',
    'Basic',
    'HRA',
    'TA',
    'DA',
    'Other incentive',
    'Branch incentive',
    ...(includeTds ? ['TDS'] : []),
    'PF',
    'ESI',
    'Fine',
    'Advance',
    'Other',
    'Deductions',
    'Net',
  ];
  const rows = lines.map((l) =>
    [
      l.fullName,
      l.employeeCode,
      l.daysPresent,
      l.wageType,
      l.salaryBasic ?? l.baseAmount,
      l.salaryHra ?? 0,
      l.salaryTa ?? 0,
      l.salaryDa ?? 0,
      l.incentives,
      l.branchIncentive ?? 0,
      ...(includeTds ? [l.tdsDeduction ?? 0] : []),
      l.pfDeduction,
      l.esiDeduction,
      l.fineDeduction,
      l.advanceRecovery,
      l.otherDeduction,
      l.deductions,
      l.netPay,
    ].join(','),
  );
  const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `payroll-preview-${from}-${to}.csv`;
  a.click();
}

export function PayrollDeskPage() {
  const perms = getMfgPermissions();
  const canRead = mfgCanReadHrm(perms);
  const canManage = mfgCanManageHrm(perms);
  const canFinance = mfgCanViewFinanceSensitive(perms);
  const qc = useQueryClient();
  const [payFrom, setPayFrom] = useState(monthStart());
  const [payTo, setPayTo] = useState(istToday());
  const [search, setSearch] = useState('');
  const [filterLegalEntityId, setFilterLegalEntityId] = useState('');
  const [filterBranchId, setFilterBranchId] = useState('');
  const [filterEmployeeId, setFilterEmployeeId] = useState('');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const appliedCycleDefaults = useRef(false);

  const payFilters = useMemo(
    () => ({
      legalEntityId: filterLegalEntityId || undefined,
      retailBranchId: filterBranchId || undefined,
      employeeId: filterEmployeeId || undefined,
    }),
    [filterLegalEntityId, filterBranchId, filterEmployeeId],
  );

  const payCycleQ = useQuery({
    queryKey: ['mfg-hrm-geo'],
    queryFn: () => manufacturingApi.hrmGeoConfig(),
  });
  const payrollPeriod = (payCycleQ.data as { payrollPeriod?: { from: string; to: string; creditDate: string } })
    ?.payrollPeriod;

  useEffect(() => {
    if (!payrollPeriod || appliedCycleDefaults.current) return;
    appliedCycleDefaults.current = true;
    setPayFrom(payrollPeriod.from.slice(0, 10));
    setPayTo(payrollPeriod.to.slice(0, 10));
  }, [payrollPeriod]);

  const companiesQ = useQuery({
    queryKey: ['mfg-org-legal-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
  });
  const legalEntities =
    (companiesQ.data?.legalEntities as { id: string; legalName?: string }[] | undefined) ?? [];
  const companyName = legalEntities[0]?.legalName ?? 'Company';

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches-payroll'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const branches =
    (branchesQ.data as { branches?: { id: string; name: string; code?: string }[] })?.branches ?? [];

  const employeesQ = useQuery({
    queryKey: ['mfg-employees-payroll-desk'],
    queryFn: () => manufacturingApi.employees(true),
  });
  const employeeOptions =
    (employeesQ.data?.employees as { id: string; fullName: string; employeeCode?: string }[]) ?? [];

  const payPreviewQ = useQuery({
    queryKey: ['mfg-hrm-pay-preview', payFrom, payTo, payFilters],
    queryFn: () => manufacturingApi.hrmPayrollPreview(payFrom, payTo, payFilters),
  });

  const payRunsQ = useQuery({
    queryKey: ['mfg-hrm-pay-runs'],
    queryFn: () => manufacturingApi.hrmPayrollRuns(),
  });

  const payRunDetailQ = useQuery({
    queryKey: ['mfg-hrm-pay-run', selectedRunId],
    queryFn: () => manufacturingApi.getHrmPayrollRun(selectedRunId!),
    enabled: !!selectedRunId,
  });

  const payPreview = payPreviewQ.data as {
    lines?: PreviewLine[];
    totalNet?: number;
    totalGross?: number;
    totalDeductions?: number;
    periodDays?: number;
  };

  const lines = payPreview?.lines ?? [];
  const filteredPreview = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return lines;
    return lines.filter(
      (l) =>
        String(l.fullName ?? '').toLowerCase().includes(q) ||
        String(l.employeeCode ?? '').toLowerCase().includes(q),
    );
  }, [lines, search]);

  const payRuns = (payRunsQ.data as { runs?: Record<string, unknown>[] })?.runs ?? [];
  const payRunDetail = (payRunDetailQ.data as { run?: Record<string, unknown> })?.run;
  const runLines = (payRunDetail?.lines as PayslipLine[]) ?? [];

  const headcount = lines.length;
  const withPay = lines.filter((l) => Number(l.netPay) > 0).length;

  const createPayroll = useMutation({
    mutationFn: () =>
      manufacturingApi.createHrmPayrollRun({ from: payFrom, to: payTo, ...payFilters }),
    onSuccess: (data) => {
      const id = (data as { run?: { id?: string } })?.run?.id;
      toast.success('Payroll run created — review draft lines');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-runs'] });
      if (id) setSelectedRunId(id);
    },
    onError: (e) => toastApiError(e),
  });

  const approvePayroll = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'PAID' }) =>
      manufacturingApi.updateHrmPayrollStatus(id, status),
    onSuccess: () => {
      toast.success('Payroll status updated');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-runs'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-run', selectedRunId] });
    },
    onError: (e) => toastApiError(e),
  });

  const openPayslip = (line: PayslipLine, runMeta: { periodFrom: string; periodTo: string; status: string; runId?: string }) => {
    const win = openPrintPreviewWindow(`Payslip · ${line.employee?.fullName ?? 'Employee'}`);
    if (!win) {
      toast.error('Allow pop-ups to open payslip');
      return;
    }
    const html = buildPayslipHtml(companyName, runMeta, line);
    writePrintPreview(win, html, `Payslip · ${line.employee?.fullName ?? ''}`, 'A4_PORTRAIT');
  };

  const printAllPayslips = () => {
    if (!payRunDetail || !runLines.length) return;
    const win = openPrintPreviewWindow('Payslip batch');
    if (!win) {
      toast.error('Allow pop-ups');
      return;
    }
    const meta = {
      periodFrom: String(payRunDetail.periodFrom),
      periodTo: String(payRunDetail.periodTo),
      status: String(payRunDetail.status),
      runId: String(payRunDetail.id),
    };
    const combined = runLines
      .map((line) => {
        const body = buildPayslipHtml(companyName, meta, line);
        return body.replace(/<\/?html[^>]*>|<\/?head>[\s\S]*?<\/head>|<\/?body[^>]*>/gi, '');
      })
      .join('<div style="page-break-after:always;height:24px"></div>');
    writePrintPreview(
      win,
      `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Payslips</title></head><body>${combined}</body></html>`,
      'Payslip batch',
      'A4_PORTRAIT',
    );
  };

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="People"
        title="Payroll"
        subtitle="Attendance-based wages · PF/ESI · advances · incentives · payslips"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'HR', href: '/manufacturing/hrm/employees' },
        ]}
      />

      <Suspense fallback={<div className="h-10" />}>
        <HrmSubNav />
      </Suspense>

      <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3 text-sm text-stone-700">
        <strong>Workflow:</strong> Set period → preview from attendance → create <em>draft</em> run → adjust lines →
        approve → mark paid (posts advance/fine recovery).{' '}
        <Link href="/manufacturing/hrm/attendance" className="font-semibold text-emerald-800 underline">
          Attendance
        </Link>{' '}
        and{' '}
        <Link href="/manufacturing/hrm/incentives" className="font-semibold text-emerald-800 underline">
          Incentives
        </Link>{' '}
        feed this desk.{' '}
        <Link href="/manufacturing/hrm/settings" className="font-semibold text-emerald-800 underline">
          Cycle settings
        </Link>{' '}
        (from → to dates & salary credit day).
      </div>

      {payrollPeriod ? (
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 px-4 py-2 text-sm text-stone-700">
          Company payroll cycle: <strong>{payrollPeriod.from.slice(0, 10)}</strong> →{' '}
          <strong>{payrollPeriod.to.slice(0, 10)}</strong> · Salary credit{' '}
          <strong>{payrollPeriod.creditDate.slice(0, 10)}</strong>
        </div>
      ) : null}

      {!canRead && (
        <MfgCard padding="sm" className="text-sm text-amber-800 bg-amber-50 border-amber-200">
          You need HR read access to view payroll.
        </MfgCard>
      )}
      {canRead && !canManage && (
        <MfgCard padding="sm" className="text-sm text-stone-700 bg-stone-50 border-stone-200">
          View only — HR Manager can create draft runs and approve. Accounts / owner can mark paid and see TDS.
        </MfgCard>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={<Wallet className="h-5 w-5 text-emerald-700" />} label="Gross (preview)" value={formatInr(payPreview?.totalGross ?? 0)} />
        <KpiCard icon={<Banknote className="h-5 w-5 text-rose-700" />} label="Deductions" value={formatInr(payPreview?.totalDeductions ?? 0)} />
        <KpiCard icon={<CheckCircle2 className="h-5 w-5 text-emerald-800" />} label="Net pay" value={formatInr(payPreview?.totalNet ?? 0)} highlight />
        <KpiCard icon={<Users className="h-5 w-5 text-stone-600" />} label="Staff" value={`${withPay} / ${headcount} with pay`} />
      </div>

      <MfgCard className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-2 text-stone-800 font-semibold">
            <CalendarRange className="h-5 w-5 text-emerald-800" />
            Pay period
          </div>
          <div className="flex flex-wrap gap-2">
            <MfgBtn
              size="sm"
              variant="secondary"
              onClick={() => {
                setPayFrom(monthStart());
                setPayTo(istToday());
              }}
            >
              This month
            </MfgBtn>
            <MfgBtn
              size="sm"
              variant="secondary"
              onClick={() => {
                const { from, to } = lastMonthRange();
                setPayFrom(from);
                setPayTo(to);
              }}
            >
              Last month
            </MfgBtn>
            <MfgBtn size="sm" variant="ghost" onClick={() => payPreviewQ.refetch()} disabled={payPreviewQ.isFetching}>
              <RefreshCw className={cn('h-4 w-4', payPreviewQ.isFetching && 'animate-spin')} />
            </MfgBtn>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 items-end">
          <MfgField label="From">
            <MfgInput type="date" value={payFrom} onChange={(e) => setPayFrom(e.target.value)} />
          </MfgField>
          <MfgField label="To">
            <MfgInput type="date" value={payTo} onChange={(e) => setPayTo(e.target.value)} />
          </MfgField>
          <MfgField label="Child company">
            <MfgSelect
              value={filterLegalEntityId}
              onChange={(e) => setFilterLegalEntityId(e.target.value)}
            >
              <option value="">All companies</option>
              {legalEntities.map((le) => (
                <option key={le.id} value={le.id}>{le.legalName ?? le.id}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Branch">
            <MfgSelect value={filterBranchId} onChange={(e) => setFilterBranchId(e.target.value)}>
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}{b.code ? ` (${b.code})` : ''}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Employee">
            <MfgSelect value={filterEmployeeId} onChange={(e) => setFilterEmployeeId(e.target.value)}>
              <option value="">All employees</option>
              {employeeOptions.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}{e.employeeCode ? ` · ${e.employeeCode}` : ''}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <div className="flex flex-wrap gap-2 xl:col-span-1">
            {canManage ? (
              <MfgBtn onClick={() => createPayroll.mutate()} disabled={createPayroll.isPending || !lines.length}>
                {createPayroll.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Create payroll run
              </MfgBtn>
            ) : null}
            <MfgBtn
              variant="secondary"
              disabled={!lines.length}
              onClick={() => exportPreviewCsv(lines, payFrom, payTo, canFinance)}
            >
              <Download className="h-4 w-4 mr-1" />
              Export CSV
            </MfgBtn>
          </div>
        </div>
        <p className="text-xs text-stone-500">
          Calendar days in range: {payPreview?.periodDays ?? '—'} · Monthly salary is pro-rated by{' '}
          <strong>paid attendance days</strong> only. Filters apply to preview and new payroll runs.
        </p>
      </MfgCard>

      <HrmPayrollAdvanceDeductionDesk employees={employeeOptions} canManage={canManage} />

      <MfgCard padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-stone-900">Period preview</h2>
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee…"
              className="w-full rounded-xl border border-stone-200 py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>
        {payPreviewQ.isLoading ? (
          <p className="text-sm text-stone-500 py-8 text-center">Calculating payroll…</p>
        ) : !filteredPreview.length ? (
          <p className="text-sm text-stone-500 py-8 text-center">No rows — check dates or add active employees.</p>
        ) : (
          <MfgResponsiveTable>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-2xs uppercase text-stone-500 border-b bg-stone-50/80">
                  <th className="py-2.5 px-2">Employee</th>
                  <th className="py-2.5 px-2">Days</th>
                  <th className="py-2.5 px-2">Basic</th>
                  <th className="py-2.5 px-2">HRA/TA/DA</th>
                  <th className="py-2.5 px-2">Incentive</th>
                  {canFinance ? <th className="py-2.5 px-2">TDS</th> : null}
                  <th className="py-2.5 px-2">PF</th>
                  <th className="py-2.5 px-2">ESI</th>
                  <th className="py-2.5 px-2">Fine</th>
                  <th className="py-2.5 px-2">Advance</th>
                  <th className="py-2.5 px-2">Int.</th>
                  <th className="py-2.5 px-2">Other</th>
                  <th className="py-2.5 px-2 text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {filteredPreview.map((l, i) => {
                  const hraTaDa =
                    Number(l.salaryHra ?? 0) + Number(l.salaryTa ?? 0) + Number(l.salaryDa ?? 0);
                  const inc =
                    Number(l.incentives ?? 0) + Number(l.branchIncentive ?? 0);
                  return (
                    <tr key={i} className="border-b border-stone-100 hover:bg-emerald-50/30">
                      <td className="py-2.5 px-2">
                        <p className="font-semibold text-stone-900">{l.fullName as string}</p>
                        <p className="text-xs text-stone-500 font-mono">{l.employeeCode as string}</p>
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">{l.daysPresent as number}</td>
                      <td className="py-2.5 px-2 tabular-nums">
                        {formatInr(Number(l.salaryBasic ?? l.baseAmount))}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">{formatInr(hraTaDa)}</td>
                      <td className="py-2.5 px-2 tabular-nums">{formatInr(inc)}</td>
                      {canFinance ? (
                        <td className="py-2.5 px-2 tabular-nums">{formatInr(Number(l.tdsDeduction ?? 0))}</td>
                      ) : null}
                      <td className="py-2.5 px-2 tabular-nums">{formatInr(Number(l.pfDeduction))}</td>
                      <td className="py-2.5 px-2 tabular-nums">{formatInr(Number(l.esiDeduction ?? 0))}</td>
                      <td className="py-2.5 px-2 tabular-nums">{formatInr(Number(l.fineDeduction ?? 0))}</td>
                      <td className="py-2.5 px-2 tabular-nums">{formatInr(Number(l.advanceRecovery ?? 0))}</td>
                      <td className="py-2.5 px-2 tabular-nums">{formatInr(Number(l.advanceInterest ?? 0))}</td>
                      <td className="py-2.5 px-2 tabular-nums">{formatInr(Number(l.otherDeduction ?? 0))}</td>
                      <td className="py-2.5 px-2 text-right font-bold text-emerald-900 tabular-nums">
                        {formatInr(Number(l.netPay))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </MfgResponsiveTable>
        )}
      </MfgCard>

      <MfgCard padding="sm" className="space-y-3">
        <h2 className="font-bold text-stone-900">Payroll runs</h2>
        <MfgResponsiveTable>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                <th className="py-2 pr-3">Period</th>
                <th className="py-2 pr-3">Staff</th>
                <th className="py-2 pr-3">Gross</th>
                <th className="py-2 pr-3">Net</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {payRuns.map((r) => (
                <tr
                  key={r.id as string}
                  className={cn(
                    'border-b border-stone-100 cursor-pointer hover:bg-stone-50',
                    selectedRunId === r.id && 'bg-emerald-50/50',
                  )}
                  onClick={() => setSelectedRunId(r.id as string)}
                >
                  <td className="py-2.5 pr-3 font-medium">
                    {String(r.periodFrom).slice(0, 10)} – {String(r.periodTo).slice(0, 10)}
                  </td>
                  <td className="py-2.5 pr-3">{r.employeeCount as number}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{formatInr(Number(r.totalGross))}</td>
                  <td className="py-2.5 pr-3 tabular-nums font-semibold">{formatInr(Number(r.totalNet))}</td>
                  <td className="py-2.5 pr-3">{payrollStatusChip(String(r.status))}</td>
                  <td className="py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-wrap justify-end gap-1">
                      {r.status === 'DRAFT' && canManage && (
                        <MfgBtn size="sm" onClick={() => approvePayroll.mutate({ id: r.id as string, status: 'APPROVED' })}>
                          Approve
                        </MfgBtn>
                      )}
                      {r.status === 'APPROVED' && (canManage || canFinance) && (
                        <MfgBtn
                          size="sm"
                          variant="secondary"
                          onClick={() => approvePayroll.mutate({ id: r.id as string, status: 'PAID' })}
                        >
                          Mark paid
                        </MfgBtn>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!payRuns.length ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-stone-500">No payroll runs yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </MfgResponsiveTable>
      </MfgCard>

      {selectedRunId && payRunDetail && (
        <MfgCard className="space-y-4 border-emerald-200/80">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                <FileText className="h-5 w-5 text-emerald-800" />
                Run detail
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                {String(payRunDetail.periodFrom).slice(0, 10)} – {String(payRunDetail.periodTo).slice(0, 10)} ·{' '}
                {payrollStatusChip(String(payRunDetail.status))}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <MfgBtn size="sm" variant="secondary" onClick={printAllPayslips} disabled={!runLines.length}>
                Print all payslips
              </MfgBtn>
            </div>
          </div>

          <MfgResponsiveTable>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                  <th className="py-2 pr-2">Employee</th>
                  <th className="py-2 pr-2">Days</th>
                  <th className="py-2 pr-2">Basic</th>
                  <th className="py-2 pr-2">Branch inc.</th>
                  <th className="py-2 pr-2">Deductions</th>
                  {canFinance ? <th className="py-2 pr-2">TDS</th> : null}
                  <th className="py-2 pr-2 text-right">Net</th>
                  <th className="py-2 text-right">Payslip</th>
                </tr>
              </thead>
              <tbody>
                {runLines.map((line) => (
                  <tr key={line.id} className="border-b border-stone-100">
                    <td className="py-2 pr-2 font-medium">{line.employee?.fullName}</td>
                    <td className="py-2 pr-2">{line.daysPresent}</td>
                    <td className="py-2 pr-2 tabular-nums">{formatInr(line.salaryBasic ?? line.baseAmount)}</td>
                    <td className="py-2 pr-2 tabular-nums">
                      {formatInr(Number(line.branchIncentive ?? 0) + Number(line.incentives ?? 0))}
                    </td>
                    <td className="py-2 pr-2 tabular-nums text-rose-800">{formatInr(line.deductions)}</td>
                    {canFinance ? (
                      <td className="py-2 pr-2 tabular-nums">{formatInr(Number(line.tdsDeduction ?? 0))}</td>
                    ) : null}
                    <td className="py-2 pr-2 text-right font-bold tabular-nums">{formatInr(line.netPay)}</td>
                    <td className="py-2 text-right">
                      <MfgBtn
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          openPayslip(line, {
                            periodFrom: String(payRunDetail.periodFrom),
                            periodTo: String(payRunDetail.periodTo),
                            status: String(payRunDetail.status),
                            runId: String(payRunDetail.id),
                          })
                        }
                      >
                        Payslip
                      </MfgBtn>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgResponsiveTable>

          {canManage ? (
            <HrmPayrollLineEditor
              runId={selectedRunId}
              lines={runLines as Record<string, unknown>[]}
              status={String(payRunDetail.status)}
              showTds={canFinance}
            />
          ) : null}
        </MfgCard>
      )}
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  highlight,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-4 shadow-sm',
        highlight ? 'border-emerald-200 bg-emerald-50/60' : 'border-stone-200 bg-white',
      )}
    >
      <div className="flex items-center gap-2 text-stone-600 text-xs font-bold uppercase tracking-wide">{icon}{label}</div>
      <p className="mt-2 text-xl font-extrabold text-stone-900 tabular-nums">{value}</p>
    </div>
  );
}
