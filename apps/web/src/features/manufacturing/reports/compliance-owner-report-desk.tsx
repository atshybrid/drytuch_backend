'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Camera, Download, Printer, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { cn } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';

type Tab = 'summary' | 'odometer' | 'ops-logs' | 'ops-schedule';

function monthStartIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function PhotoLightbox({ urls, onClose }: { urls: string[]; onClose: () => void }) {
  const [idx, setIdx] = useState(0);
  const src = urls[idx] ? resolveUploadMediaUrl(urls[idx]) : null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal
      onClick={onClose}
    >
      <button
        type="button"
        className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
        onClick={onClose}
        aria-label="Close"
      >
        <X size={22} />
      </button>
      <div className="max-h-[90vh] max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Proof" className="mx-auto max-h-[85vh] w-auto rounded-lg object-contain" />
        ) : (
          <p className="text-center text-white">No image</p>
        )}
      </div>
    </div>
  );
}

type BranchSummary = {
  retailBranchId: string;
  code: string;
  name: string;
  odometer: {
    vehicleDays: number;
    completeDays: number;
    completePct: number | null;
    missingStart: number;
    missingEnd: number;
  };
  ops: {
    logsInPeriod: number;
    scheduledDueEvents: number;
    missedDueEvents: number;
    submittedDueEvents: number;
  };
};

export function ComplianceOwnerReportDesk({ initialTab }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab ?? 'summary');
  const [from, setFrom] = useState(monthStartIso());
  const [to, setTo] = useState(todayIso());
  const [branchId, setBranchId] = useState('');
  const [lightbox, setLightbox] = useState<string[] | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches-list'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const branches = (branchesQ.data?.branches ?? []) as Array<{ id: string; name: string; code: string }>;

  const reportQ = useQuery({
    queryKey: ['compliance-owner-report', from, to, branchId],
    queryFn: () =>
      manufacturingApi.branchOpsComplianceReport({
        from,
        to,
        retailBranchId: branchId || undefined,
      }),
  });

  const data = reportQ.data as {
    period?: { from: string; to: string; dayCount: number };
    summary?: {
      odometer?: { vehicleDaySlots?: number; completeVehicleDays?: number; completePct?: number | null };
      ops?: { logsInPeriod?: number; scheduledDueEvents?: number; missedDueEvents?: number };
      branches?: BranchSummary[];
    };
    odometerRows?: Array<Record<string, unknown>>;
    opsLogRows?: Array<Record<string, unknown>>;
    opsScheduleRows?: Array<Record<string, unknown>>;
  };

  const branchRows = data?.summary?.branches ?? [];
  const odometerRows = (data?.odometerRows ?? []) as Array<{
    logDate: string;
    retailBranchCode: string;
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
  }>;

  const opsLogRows = data?.opsLogRows ?? [];
  const opsScheduleRows = (data?.opsScheduleRows ?? []) as Array<{
    dueDate: string;
    retailBranchCode: string;
    retailBranchName: string;
    catalogItemName: string;
    kind: string;
    submitted: boolean;
    submittedEventDate: string | null;
    submittedAt: string | null;
    photoUrls: string[];
  }>;

  const missedSchedule = useMemo(
    () => opsScheduleRows.filter((r) => !r.submitted),
    [opsScheduleRows],
  );

  const runExport = async (
    section: 'all' | 'odometer' | 'ops-logs' | 'ops-schedule' | 'summary',
  ) => {
    try {
      const out = await manufacturingApi.exportBranchOpsComplianceCsv({
        from,
        to,
        retailBranchId: branchId || undefined,
        section,
      });
      downloadCsv(out.csv, out.filename);
      setExportOpen(false);
      toast.success('Download started');
    } catch {
      toast.error('Export failed');
    }
  };

  return (
    <div className="space-y-6 pb-10 print:pb-0">
      {lightbox?.length ? <PhotoLightbox urls={lightbox} onClose={() => setLightbox(null)} /> : null}

      <div className="flex flex-wrap items-start gap-3 print:hidden">
        <Link
          href="/manufacturing/branches/compliance-desk"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200"
        >
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Branch compliance report"
          subtitle="Odometer & tools/hygiene — submitted or missing, with photo proof · owner view"
        />
        <div className="ml-auto flex flex-wrap gap-2">
          <MfgBtn variant="secondary" type="button" onClick={() => window.print()}>
            <Printer size={14} className="mr-1" /> Print / PDF
          </MfgBtn>
          <div className="relative">
            <MfgBtn variant="secondary" type="button" onClick={() => setExportOpen((v) => !v)}>
              <Download size={14} className="mr-1" /> Export CSV
            </MfgBtn>
            {exportOpen ? (
              <div className="absolute right-0 top-full z-20 mt-1 min-w-[220px] rounded-xl border border-stone-200 bg-white py-1 shadow-lg">
                {(
                  [
                    ['all', 'Full workbook (all sheets)'],
                    ['summary', 'Branch summary'],
                    ['odometer', 'Odometer detail'],
                    ['ops-schedule', 'Tools/hygiene due vs submitted'],
                    ['ops-logs', 'Tools/hygiene log lines'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className="block w-full px-4 py-2 text-left text-sm hover:bg-stone-50"
                    onClick={() => runExport(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <MfgCard className="p-4 flex flex-wrap gap-3 items-end print:hidden">
        <label className="text-xs font-medium text-stone-600">
          From
          <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1" />
        </label>
        <label className="text-xs font-medium text-stone-600">
          To
          <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1" />
        </label>
        <label className="text-xs font-medium text-stone-600 min-w-[200px]">
          Outlet
          <select
            className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            <option value="">All outlets</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        </label>
        <MfgBtn type="button" onClick={() => reportQ.refetch()} disabled={reportQ.isFetching}>
          Refresh
        </MfgBtn>
      </MfgCard>

      {reportQ.isLoading ? <MfgLoadingPanel label="Building report…" /> : null}
      {reportQ.isError ? (
        <MfgCard className="p-6 text-sm text-red-700">Could not load report. Check date range and permissions.</MfgCard>
      ) : null}

      {!reportQ.isLoading && data?.period ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4">
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Period</p>
              <p className="text-lg font-bold tabular-nums">
                {data.period.from} → {data.period.to}
              </p>
              <p className="text-xs text-stone-500">{data.period.dayCount} days</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Odometer complete</p>
              <p className="text-2xl font-bold tabular-nums">{data.summary?.odometer?.completePct ?? '—'}%</p>
              <p className="text-xs text-stone-500">
                {data.summary?.odometer?.completeVehicleDays ?? 0} / {data.summary?.odometer?.vehicleDaySlots ?? 0}{' '}
                vehicle-days
              </p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Tools & hygiene logs</p>
              <p className="text-2xl font-bold tabular-nums">{data.summary?.ops?.logsInPeriod ?? 0}</p>
              <p className="text-xs text-stone-500">submissions with photos in period</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Missed due tasks</p>
              <p className="text-2xl font-bold tabular-nums text-red-800">
                {data.summary?.ops?.missedDueEvents ?? 0}
              </p>
              <p className="text-xs text-stone-500">
                of {data.summary?.ops?.scheduledDueEvents ?? 0} scheduled due dates
              </p>
            </MfgCard>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            {(
              [
                ['summary', 'By branch'],
                ['odometer', 'Odometer'],
                ['ops-schedule', 'Due vs submitted'],
                ['ops-logs', 'Log detail'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  'rounded-full px-4 py-2 text-sm font-semibold transition',
                  tab === id ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'summary' ? (
            <MfgCard className="overflow-hidden p-0">
              <MfgResponsiveTable>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                      <th className="px-4 py-3">Outlet</th>
                      <th className="px-4 py-3 text-right">Odometer %</th>
                      <th className="px-4 py-3 text-right">Missing start</th>
                      <th className="px-4 py-3 text-right">Missing end</th>
                      <th className="px-4 py-3 text-right">Ops logs</th>
                      <th className="px-4 py-3 text-right">Missed due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branchRows.map((b) => (
                      <tr key={b.retailBranchId} className="border-b border-stone-100">
                        <td className="px-4 py-3">
                          <span className="font-semibold">{b.name}</span>
                          <span className="block text-xs text-stone-500">{b.code}</span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{b.odometer.completePct ?? '—'}%</td>
                        <td className="px-4 py-3 text-right tabular-nums">{b.odometer.missingStart}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{b.odometer.missingEnd}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{b.ops.logsInPeriod}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-red-800">
                          {b.ops.missedDueEvents}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>
          ) : null}

          {tab === 'odometer' ? (
            <MfgCard className="overflow-hidden p-0">
              <MfgResponsiveTable>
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
                    {odometerRows.map((r, i) => (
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
                            <span className="text-red-700 font-semibold">Not submitted</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {r.endSubmitted ? (
                            <span className="text-emerald-800 font-medium">{r.endKm ?? '—'} km</span>
                          ) : r.startSubmitted ? (
                            <span className="text-amber-800 font-semibold">Pending end</span>
                          ) : (
                            <span className="text-stone-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{r.dayKm ?? '—'}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            {r.startPhotoUrl ? (
                              <button
                                type="button"
                                className="text-xs text-emerald-800 underline inline-flex items-center gap-0.5"
                                onClick={() => setLightbox([r.startPhotoUrl!])}
                              >
                                <Camera size={12} /> Start
                              </button>
                            ) : null}
                            {r.endPhotoUrl ? (
                              <button
                                type="button"
                                className="text-xs text-emerald-800 underline inline-flex items-center gap-0.5"
                                onClick={() => setLightbox([r.endPhotoUrl!])}
                              >
                                <Camera size={12} /> End
                              </button>
                            ) : null}
                            {!r.startPhotoUrl && !r.endPhotoUrl ? (
                              <span className="text-xs text-stone-400">—</span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>
          ) : null}

          {tab === 'ops-schedule' ? (
            <>
              {missedSchedule.length ? (
                <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2">
                  {missedSchedule.length} due date(s) in this period had no submission on time.
                </p>
              ) : null}
              <MfgCard className="overflow-hidden p-0">
                <MfgResponsiveTable>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                        <th className="px-4 py-3">Due date</th>
                        <th className="px-4 py-3">Outlet</th>
                        <th className="px-4 py-3">Task</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Submitted</th>
                        <th className="px-4 py-3">Photo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {opsScheduleRows.map((r, i) => (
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
                          <td className="px-4 py-3 text-xs">
                            {r.submittedEventDate ?? '—'}
                            {r.submittedAt ? (
                              <span className="block text-stone-500">
                                {new Date(r.submittedAt).toLocaleString('en-IN')}
                              </span>
                            ) : null}
                          </td>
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
                </MfgResponsiveTable>
              </MfgCard>
            </>
          ) : null}

          {tab === 'ops-logs' ? (
            <MfgCard className="overflow-hidden p-0">
              <MfgResponsiveTable>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                      <th className="px-4 py-3">Event date</th>
                      <th className="px-4 py-3">Submitted at</th>
                      <th className="px-4 py-3">Outlet</th>
                      <th className="px-4 py-3">Task</th>
                      <th className="px-4 py-3">By</th>
                      <th className="px-4 py-3">Photos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {opsLogRows.map((l) => {
                      const photos = (l.photoUrls as string[] | undefined)?.filter(Boolean) ?? [];
                      return (
                        <tr key={String(l.id)} className="border-b border-stone-100">
                          <td className="px-4 py-3">{String(l.eventDate)}</td>
                          <td className="px-4 py-3 text-xs">
                            {l.submittedAt
                              ? new Date(String(l.submittedAt)).toLocaleString('en-IN')
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-xs">{String(l.retailBranchName ?? '—')}</td>
                          <td className="px-4 py-3">{String(l.catalogItemName)}</td>
                          <td className="px-4 py-3 text-xs">{String(l.loggedByName ?? '—')}</td>
                          <td className="px-4 py-3">
                            {photos.length ? (
                              <button
                                type="button"
                                className="text-xs text-emerald-800 underline inline-flex items-center gap-0.5"
                                onClick={() => setLightbox(photos)}
                              >
                                <Camera size={12} /> View ({photos.length})
                              </button>
                            ) : (
                              <span className="text-xs text-stone-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
