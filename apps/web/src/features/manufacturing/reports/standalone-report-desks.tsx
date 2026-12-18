'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { MfgEmpty, MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';
import {
  MfgReportTableShell,
  downloadCsvText,
  rowsToCsv,
  useReportTableState,
} from '@/features/manufacturing/reports/mfg-report-table-kit';
import {
  MfgStandaloneReportPage,
  PhotoLinks,
  ReportPhotoLightbox,
  lazyPaginationFromState,
  paginationFromState,
  useReportPeriodAndBranch,
} from '@/features/manufacturing/reports/mfg-report-shared';

type OdometerRow = {
  logDate: string;
  retailBranchName: string;
  vehicleRegistrationNo: string;
  startSubmitted: boolean;
  endSubmitted: boolean;
  dayComplete: boolean;
  startKm: number | null;
  endKm: number | null;
  dayKm: number | null;
  startPhotoUrl?: string | null;
  endPhotoUrl?: string | null;
};

function useComplianceReport(from: string, to: string, branchId: string) {
  return useQuery({
    queryKey: ['mfg-report-compliance', from, to, branchId],
    queryFn: () =>
      manufacturingApi.branchOpsComplianceReport({
        from,
        to,
        retailBranchId: branchId || undefined,
      }),
  });
}

async function exportComplianceSection(
  section: 'odometer' | 'ops-schedule' | 'ops-logs',
  from: string,
  to: string,
  branchId: string,
) {
  try {
    const out = await manufacturingApi.exportBranchOpsComplianceCsv({
      from,
      to,
      retailBranchId: branchId || undefined,
      section,
    });
    downloadCsvText(out.csv, out.filename);
    toast.success('CSV downloaded');
  } catch {
    toast.error('Export failed');
  }
}

export function OdometerReportDesk() {
  const { from, setFrom, to, setTo, branchId, setBranchId, branches } = useReportPeriodAndBranch();
  const [lightbox, setLightbox] = useState<string[] | null>(null);
  const q = useComplianceReport(from, to, branchId);
  const rows = ((q.data as { odometerRows?: OdometerRow[] })?.odometerRows ?? []) as OdometerRow[];
  const table = useReportTableState(rows, (r, s) =>
    [r.logDate, r.retailBranchName, r.vehicleRegistrationNo].some((x) => String(x).toLowerCase().includes(s)),
  );

  const exportCsv = () => {
    const stamp = `${from}_${to}`;
    downloadCsvText(
      rowsToCsv(table.filtered, [
        { header: 'Date', key: 'logDate' },
        { header: 'Outlet', key: 'retailBranchName' },
        { header: 'Vehicle', key: 'vehicleRegistrationNo' },
        { header: 'Start km', key: 'startKm' },
        { header: 'End km', key: 'endKm' },
        { header: 'Day km', key: 'dayKm' },
        { header: 'Complete', key: (r) => (r.dayComplete ? 'yes' : 'no') },
      ]),
      `odometer-report-${stamp}.csv`,
    );
  };

  return (
    <>
      {lightbox?.length ? <ReportPhotoLightbox urls={lightbox} onClose={() => setLightbox(null)} /> : null}
      <MfgStandaloneReportPage
        title="Odometer report"
        subtitle="Daily start/end km with photo proof · filter by outlet and date"
        reportLabel="Odometer"
        from={from}
        to={to}
        onFrom={setFrom}
        onTo={setTo}
        branchId={branchId}
        onBranchId={setBranchId}
        branches={branches}
        search={table.search}
        onSearch={table.setSearch}
        onRefresh={() => void q.refetch()}
        refreshing={q.isFetching}
        onPrint={() => window.print()}
        onCsv={exportCsv}
      >
        {q.isLoading ? <MfgLoadingPanel label="Loading odometer report…" /> : null}
        {!q.isLoading ? (
          <MfgReportTableShell
            pagination={paginationFromState(table)}
            empty={
              table.total === 0 ? (
                <MfgEmpty title="No rows" description="Widen the date range or pick another outlet." />
              ) : undefined
            }
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Start</th>
                  <th className="px-4 py-3">End</th>
                  <th className="px-4 py-3 text-right">Day km</th>
                  <th className="px-4 py-3">Photos</th>
                </tr>
              </thead>
              <tbody>
                {table.paged.map((r, i) => (
                  <tr
                    key={`${r.logDate}-${r.vehicleRegistrationNo}-${i}`}
                    className={cn('border-b border-stone-100', !r.dayComplete && 'bg-amber-50/40')}
                  >
                    <td className="px-4 py-3">{r.logDate}</td>
                    <td className="px-4 py-3 text-xs">{r.retailBranchName}</td>
                    <td className="px-4 py-3 font-medium">{r.vehicleRegistrationNo}</td>
                    <td className="px-4 py-3">
                      {r.startSubmitted ? (
                        <span className="text-emerald-800 font-medium">{r.startKm ?? '—'} km</span>
                      ) : (
                        <span className="text-red-700 font-semibold">Missing</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.endSubmitted ? (
                        <span className="text-emerald-800 font-medium">{r.endKm ?? '—'} km</span>
                      ) : (
                        <span className="text-amber-800">Pending</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.dayKm ?? '—'}</td>
                    <td className="px-4 py-3">
                      <PhotoLinks startUrl={r.startPhotoUrl} endUrl={r.endPhotoUrl} onOpen={setLightbox} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgReportTableShell>
        ) : null}
      </MfgStandaloneReportPage>
    </>
  );
}

type OpsScheduleRow = {
  dueDate: string;
  retailBranchName: string;
  catalogItemName: string;
  kind: string;
  submitted: boolean;
  submittedEventDate: string | null;
  photoUrls: string[];
};

export function HygieneDueReportDesk() {
  const { from, setFrom, to, setTo, branchId, setBranchId, branches } = useReportPeriodAndBranch();
  const [lightbox, setLightbox] = useState<string[] | null>(null);
  const q = useComplianceReport(from, to, branchId);
  const rows = ((q.data as { opsScheduleRows?: OpsScheduleRow[] })?.opsScheduleRows ?? []) as OpsScheduleRow[];
  const table = useReportTableState(rows, (r, s) =>
    [r.dueDate, r.retailBranchName, r.catalogItemName, r.kind].some((x) => String(x).toLowerCase().includes(s)),
  );

  return (
    <>
      {lightbox?.length ? <ReportPhotoLightbox urls={lightbox} onClose={() => setLightbox(null)} /> : null}
      <MfgStandaloneReportPage
        title="Tools & hygiene — due report"
        subtitle="Scheduled tasks: submitted on time vs missing · photo when submitted"
        reportLabel="Tools & hygiene (due)"
        from={from}
        to={to}
        onFrom={setFrom}
        onTo={setTo}
        branchId={branchId}
        onBranchId={setBranchId}
        branches={branches}
        search={table.search}
        onSearch={table.setSearch}
        onRefresh={() => void q.refetch()}
        refreshing={q.isFetching}
        onPrint={() => window.print()}
        onCsv={() => void exportComplianceSection('ops-schedule', from, to, branchId)}
      >
        {q.isLoading ? <MfgLoadingPanel label="Loading due report…" /> : null}
        {!q.isLoading ? (
          <MfgReportTableShell
            pagination={paginationFromState(table)}
            empty={
              table.total === 0 ? <MfgEmpty title="No due tasks" description="No scheduled events in this period." /> : undefined
            }
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                  <th className="px-4 py-3">Due date</th>
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Submitted on</th>
                  <th className="px-4 py-3">Photo</th>
                </tr>
              </thead>
              <tbody>
                {table.paged.map((r, i) => (
                  <tr
                    key={`${r.dueDate}-${r.catalogItemName}-${i}`}
                    className={cn('border-b border-stone-100', !r.submitted && 'bg-red-50/30')}
                  >
                    <td className="px-4 py-3">{r.dueDate}</td>
                    <td className="px-4 py-3 text-xs">{r.retailBranchName}</td>
                    <td className="px-4 py-3">
                      {r.catalogItemName}
                      <span className="block text-xs text-stone-500">{r.kind}</span>
                    </td>
                    <td className="px-4 py-3">
                      {r.submitted ? (
                        <span className="text-emerald-800 font-semibold">Submitted</span>
                      ) : (
                        <span className="text-red-700 font-semibold">Missing</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">{r.submittedEventDate ?? '—'}</td>
                    <td className="px-4 py-3">
                      {r.photoUrls?.length ? (
                        <button
                          type="button"
                          className="text-xs text-emerald-800 underline"
                          onClick={() => setLightbox(r.photoUrls)}
                        >
                          View ({r.photoUrls.length})
                        </button>
                      ) : (
                        <span className="text-xs text-stone-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgReportTableShell>
        ) : null}
      </MfgStandaloneReportPage>
    </>
  );
}

type OpsLogRow = Record<string, unknown> & {
  eventDate?: string;
  retailBranchName?: string;
  catalogItemName?: string;
  kind?: string;
  notes?: string;
  photoUrls?: string[];
};

export function HygieneLogsReportDesk() {
  const { from, setFrom, to, setTo, branchId, setBranchId, branches } = useReportPeriodAndBranch();
  const [lightbox, setLightbox] = useState<string[] | null>(null);
  const q = useComplianceReport(from, to, branchId);
  const rows = ((q.data as { opsLogRows?: OpsLogRow[] })?.opsLogRows ?? []) as OpsLogRow[];
  const table = useReportTableState(rows, (r, s) =>
    [r.eventDate, r.retailBranchName, r.catalogItemName, r.kind].some((x) => String(x ?? '').toLowerCase().includes(s)),
  );

  return (
    <>
      {lightbox?.length ? <ReportPhotoLightbox urls={lightbox} onClose={() => setLightbox(null)} /> : null}
      <MfgStandaloneReportPage
        title="Tools & hygiene — log report"
        subtitle="Every submission in the period with notes and photos"
        reportLabel="Tools & hygiene (logs)"
        from={from}
        to={to}
        onFrom={setFrom}
        onTo={setTo}
        branchId={branchId}
        onBranchId={setBranchId}
        branches={branches}
        search={table.search}
        onSearch={table.setSearch}
        onRefresh={() => void q.refetch()}
        refreshing={q.isFetching}
        onPrint={() => window.print()}
        onCsv={() => void exportComplianceSection('ops-logs', from, to, branchId)}
      >
        {q.isLoading ? <MfgLoadingPanel label="Loading log report…" /> : null}
        {!q.isLoading ? (
          <MfgReportTableShell
            pagination={paginationFromState(table)}
            empty={
              table.total === 0 ? (
                <MfgEmpty title="No log lines" description="No hygiene or tools submissions in this period." />
              ) : undefined
            }
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Kind</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3">Photos</th>
                </tr>
              </thead>
              <tbody>
                {table.paged.map((r, i) => (
                  <tr key={`${r.eventDate}-${i}`} className="border-b border-stone-100">
                    <td className="px-4 py-3">{String(r.eventDate ?? '—')}</td>
                    <td className="px-4 py-3 text-xs">{String(r.retailBranchName ?? '—')}</td>
                    <td className="px-4 py-3">{String(r.catalogItemName ?? '—')}</td>
                    <td className="px-4 py-3 text-xs text-stone-600">{String(r.kind ?? '—')}</td>
                    <td className="px-4 py-3 text-xs max-w-[200px] truncate">{String(r.notes ?? '—')}</td>
                    <td className="px-4 py-3">
                      {r.photoUrls?.length ? (
                        <button
                          type="button"
                          className="text-xs text-emerald-800 underline"
                          onClick={() => setLightbox(r.photoUrls!)}
                        >
                          View ({r.photoUrls.length})
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgReportTableShell>
        ) : null}
      </MfgStandaloneReportPage>
    </>
  );
}

type ExpenseRow = {
  id: string;
  expenseNo?: string;
  expenseDate?: string;
  categoryLabel?: string;
  amount?: number;
  approvalStatus?: string;
  retailBranch?: { name?: string } | null;
  employee?: { fullName?: string; employeeCode?: string } | null;
};

export function ExpensesReportDesk() {
  const { from, setFrom, to, setTo, branchId, setBranchId, branches } = useReportPeriodAndBranch();
  const q = useQuery({
    queryKey: ['mfg-report-expenses', from, to, branchId],
    queryFn: () =>
      manufacturingApi.expenses({
        from,
        to,
        retailBranchId: branchId || undefined,
      }),
  });
  const rows = (q.data?.expenses ?? []) as ExpenseRow[];
  const table = useReportTableState(rows, (r, s) =>
    [r.expenseNo, r.categoryLabel, r.retailBranch?.name, r.employee?.fullName].some((x) =>
      String(x ?? '').toLowerCase().includes(s),
    ),
  );

  const exportCsv = async () => {
    try {
      const out = await manufacturingApi.exportExpensesCsv(from, to);
      if (out.csv) downloadCsvText(out.csv, out.filename ?? 'expenses.csv');
      toast.success('CSV downloaded');
    } catch {
      toast.error('Export failed');
    }
  };

  return (
    <MfgStandaloneReportPage
      title="Expense report"
      subtitle="All expense lines in range · approval status · outlet or employee"
      reportLabel="Expenses"
      from={from}
      to={to}
      onFrom={setFrom}
      onTo={setTo}
      branchId={branchId}
      onBranchId={setBranchId}
      branches={branches}
      search={table.search}
      onSearch={table.setSearch}
      onRefresh={() => void q.refetch()}
      refreshing={q.isFetching}
      onPrint={() => window.print()}
      onCsv={() => void exportCsv()}
    >
      {q.isLoading ? <MfgLoadingPanel label="Loading expenses…" /> : null}
      {q.isError ? <p className="text-sm text-red-700">Need expense read permission.</p> : null}
      {!q.isLoading && !q.isError ? (
        <MfgReportTableShell
          pagination={paginationFromState(table)}
          empty={table.total === 0 ? <MfgEmpty title="No expenses" description="Try another date range." /> : undefined}
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">No.</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Outlet / staff</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {table.paged.map((r) => (
                <tr key={r.id} className="border-b border-stone-100">
                  <td className="px-4 py-3">{r.expenseDate ?? '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.expenseNo ?? '—'}</td>
                  <td className="px-4 py-3">{r.categoryLabel ?? '—'}</td>
                  <td className="px-4 py-3 text-xs">
                    {r.retailBranch?.name ?? r.employee?.fullName ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-xs">{r.approvalStatus ?? '—'}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium">{formatInr(r.amount ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </MfgReportTableShell>
      ) : null}
    </MfgStandaloneReportPage>
  );
}

type AttendanceRow = {
  id: string;
  workDate: string;
  status: string;
  hoursWorked?: number | null;
  checkIn?: string | null;
  checkOut?: string | null;
  employee?: { fullName?: string; employeeCode?: string };
  shift?: { name?: string } | null;
};

export function AttendanceReportDesk() {
  const { from, setFrom, to, setTo } = useReportPeriodAndBranch();
  const q = useQuery({
    queryKey: ['mfg-report-attendance', from, to],
    queryFn: () => manufacturingApi.hrmAttendance(from, to) as Promise<{ attendance?: AttendanceRow[] }>,
  });
  const rows = q.data?.attendance ?? [];
  const table = useReportTableState(rows, (r, s) =>
    [r.workDate, r.status, r.employee?.fullName, r.employee?.employeeCode].some((x) =>
      String(x ?? '').toLowerCase().includes(s),
    ),
  );

  const exportCsv = () => {
    downloadCsvText(
      rowsToCsv(table.filtered, [
        { header: 'Date', key: 'workDate' },
        { header: 'Employee', key: (r) => r.employee?.fullName ?? '' },
        { header: 'Code', key: (r) => r.employee?.employeeCode ?? '' },
        { header: 'Status', key: 'status' },
        { header: 'Hours', key: 'hoursWorked' },
        { header: 'Check in', key: 'checkIn' },
        { header: 'Check out', key: 'checkOut' },
        { header: 'Shift', key: (r) => r.shift?.name ?? '' },
      ]),
      `attendance-report-${from}_${to}.csv`,
    );
  };

  return (
    <MfgStandaloneReportPage
      title="Attendance report"
      subtitle="Daily attendance for all employees · check-in/out times"
      reportLabel="Attendance"
      from={from}
      to={to}
      onFrom={setFrom}
      onTo={setTo}
      showOutletFilter={false}
      search={table.search}
      onSearch={table.setSearch}
      onRefresh={() => void q.refetch()}
      refreshing={q.isFetching}
      onPrint={() => window.print()}
      onCsv={exportCsv}
    >
      {q.isLoading ? <MfgLoadingPanel label="Loading attendance…" /> : null}
      {q.isError ? <p className="text-sm text-red-700">Need manufacture.hrm.read permission.</p> : null}
      {!q.isLoading && !q.isError ? (
        <MfgReportTableShell
          pagination={lazyPaginationFromState(table)}
          empty={
            table.total === 0 ? <MfgEmpty title="No attendance" description="Try another date range." /> : undefined
          }
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Hours</th>
                <th className="px-4 py-3">Check in</th>
                <th className="px-4 py-3">Check out</th>
                <th className="px-4 py-3">Shift</th>
              </tr>
            </thead>
            <tbody>
              {table.lazyVisible.map((r) => (
                <tr key={r.id} className="border-b border-stone-100">
                  <td className="px-4 py-3">{String(r.workDate).slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    {r.employee?.fullName ?? '—'}
                    {r.employee?.employeeCode ? (
                      <span className="block text-xs text-stone-500">{r.employee.employeeCode}</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">{r.status}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.hoursWorked ?? '—'}</td>
                  <td className="px-4 py-3 text-xs">
                    {r.checkIn
                      ? new Date(r.checkIn).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {r.checkOut
                      ? new Date(r.checkOut).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs">{r.shift?.name ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </MfgReportTableShell>
      ) : null}
    </MfgStandaloneReportPage>
  );
}

type FleetDayRow = {
  logDate: string;
  branchName?: string;
  vehicleRegistrationNo: string;
  km: number;
};

export function FleetKmReportDesk() {
  const { from, setFrom, to, setTo, branchId, setBranchId, branches } = useReportPeriodAndBranch();
  const q = useQuery({
    queryKey: ['mfg-report-fleet-km', from, to, branchId],
    queryFn: () => manufacturingApi.fleetKmReport(from, to, branchId || undefined),
  });
  const rows = (q.data?.days ?? []) as FleetDayRow[];
  const table = useReportTableState(rows, (r, s) =>
    [r.logDate, r.branchName, r.vehicleRegistrationNo].some((x) => String(x ?? '').toLowerCase().includes(s)),
  );

  const exportCsv = () => {
    downloadCsvText(
      rowsToCsv(table.filtered, [
        { header: 'Date', key: 'logDate' },
        { header: 'Outlet', key: 'branchName' },
        { header: 'Vehicle', key: 'vehicleRegistrationNo' },
        { header: 'Km', key: 'km' },
      ]),
      `fleet-km-report-${from}_${to}.csv`,
    );
  };

  return (
    <MfgStandaloneReportPage
      title="Fleet km report"
      subtitle="Kilometres per vehicle-day from completed odometer readings"
      reportLabel="Fleet km"
      from={from}
      to={to}
      onFrom={setFrom}
      onTo={setTo}
      branchId={branchId}
      onBranchId={setBranchId}
      branches={branches}
      search={table.search}
      onSearch={table.setSearch}
      onRefresh={() => void q.refetch()}
      refreshing={q.isFetching}
      onPrint={() => window.print()}
      onCsv={exportCsv}
    >
      {q.isLoading ? <MfgLoadingPanel label="Loading fleet km…" /> : null}
      {!q.isLoading ? (
        <MfgReportTableShell
          pagination={paginationFromState(table)}
          empty={table.total === 0 ? <MfgEmpty title="No km data" description="Try another period or outlet." /> : undefined}
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Outlet</th>
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-4 py-3 text-right">Km</th>
              </tr>
            </thead>
            <tbody>
              {table.paged.map((r, i) => (
                <tr key={`${r.logDate}-${r.vehicleRegistrationNo}-${i}`} className="border-b border-stone-100">
                  <td className="px-4 py-3">{r.logDate}</td>
                  <td className="px-4 py-3 text-xs">{r.branchName ?? '—'}</td>
                  <td className="px-4 py-3 font-medium">{r.vehicleRegistrationNo}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-semibold">{r.km}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </MfgReportTableShell>
      ) : null}
    </MfgStandaloneReportPage>
  );
}
