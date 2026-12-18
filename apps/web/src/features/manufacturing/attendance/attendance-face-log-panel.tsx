'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { WebFormSection } from '@/components/web/forms/WebFormSection';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { formSelectClass } from '@/lib/forms/input-classes';
import type { SelectOption } from '@/lib/forms/form-types';
import { MfgResponsiveTable } from '@/components/manufacturing/mfg-responsive-data';
import { istToday, monthStart } from './attendance.utils';

type FaceLogEntry = {
  id: string;
  at: string;
  outcome: 'SUCCESS' | 'FAILED';
  punchType: string;
  reasonCode?: string;
  message?: string;
  photoUrl: string | null;
  confidenceScore: number | null;
  livenessScore: number | null;
  employee: { id: string; fullName: string; employeeCode: string };
  punchSource?: string;
};

const REASON_LABEL: Record<string, string> = {
  FACE_MISMATCH: 'Face did not match',
  FACE_NOT_ENROLLED: 'No face enrolled',
  UNKNOWN: 'Rejected',
};

function formatAt(iso: string) {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function pct(score: number | null) {
  if (score == null || Number.isNaN(score)) return '—';
  const n = score <= 1 ? score * 100 : score;
  return `${Math.round(n)}%`;
}

function FaceThumb({ rawUrl, failed }: { rawUrl: string | null; failed?: boolean }) {
  const [open, setOpen] = useState(false);
  const url = rawUrl ? resolveUploadMediaUrl(rawUrl) : null;
  if (!url) {
    return (
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-stone-300 bg-stone-50 text-[10px] text-stone-400">
        No photo
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`block shrink-0 overflow-hidden rounded-lg border-2 ${
          failed ? 'border-red-500 ring-2 ring-red-200' : 'border-stone-200'
        }`}
        title="View full photo"
      >
        <img src={url} alt="" className="h-14 w-14 object-cover" />
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[90vh] max-w-lg overflow-hidden rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`border-b px-4 py-3 ${failed ? 'bg-red-50' : 'bg-stone-50'}`}>
              <p className="text-sm font-semibold text-stone-900">
                {failed ? 'Failed attempt — face at punch' : 'Face at punch'}
              </p>
              {failed ? (
                <p className="text-xs text-red-800">This photo did not pass verification.</p>
              ) : null}
            </div>
            <img src={url} alt="" className="max-h-[70vh] w-full object-contain bg-stone-900" />
            <div className="flex justify-end gap-2 border-t px-4 py-3">
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-emerald-800 underline"
              >
                Open in new tab
              </a>
              <button
                type="button"
                className="rounded-lg bg-stone-800 px-3 py-1.5 text-sm text-white"
                onClick={() => setOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function AttendanceFaceLogPanel({
  employeeOptions = [],
  canFilterEmployee = true,
}: {
  employeeOptions?: SelectOption[];
  canFilterEmployee?: boolean;
}) {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(istToday());
  const [employeeId, setEmployeeId] = useState('');

  const q = useQuery({
    queryKey: ['mfg-face-attendance-log', from, to, employeeId],
    queryFn: () =>
      manufacturingApi.hrmAttendanceFaceLog(from, to, employeeId || undefined),
  });

  const data = q.data as {
    summary?: { total: number; success: number; failed: number };
    entries?: FaceLogEntry[];
  } | undefined;

  const entries = data?.entries ?? [];
  const summary = data?.summary;

  type Row = FaceLogEntry & {
    employeeLabel: string;
    atLabel: string;
    reasonLabel: string;
  };

  const rows: Row[] = useMemo(
    () =>
      entries.map((e) => ({
        ...e,
        employeeLabel: `${e.employee.fullName} (${e.employee.employeeCode})`,
        atLabel: formatAt(e.at),
        reasonLabel:
          e.outcome === 'FAILED'
            ? REASON_LABEL[e.reasonCode ?? ''] ?? e.reasonCode ?? 'Rejected'
            : e.punchSource ?? '—',
      })),
    [entries],
  );

  return (
    <WebFormSection
      title="Face attendance log"
      description="Every face punch with the selfie used. Failed attempts are saved here with the photo that did not match."
    >
      <div className="col-span-full flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium text-stone-600">From</span>
          <input
            type="date"
            className={formSelectClass()}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium text-stone-600">To</span>
          <input
            type="date"
            className={formSelectClass()}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        {canFilterEmployee && employeeOptions.length ? (
          <div className="min-w-[200px] flex-1">
            <span className="mb-1 block text-xs font-medium text-stone-600">Employee</span>
            <WebSearchSelect
              options={[{ value: '', label: 'All employees' }, ...employeeOptions]}
              value={employeeId}
              onChange={setEmployeeId}
              placeholder="All employees"
            />
          </div>
        ) : null}
      </div>

      {summary ? (
        <div className="col-span-full flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-stone-100 px-3 py-1 text-stone-700">
            Total <strong>{summary.total}</strong>
          </span>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-900">
            Success <strong>{summary.success}</strong>
          </span>
          <span className="rounded-full bg-red-100 px-3 py-1 text-red-900">
            Failed <strong>{summary.failed}</strong>
          </span>
        </div>
      ) : null}

      {q.isLoading ? (
        <p className="col-span-full text-sm text-stone-500">Loading face log…</p>
      ) : q.isError ? (
        <p className="col-span-full rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Could not load face attendance log.
          {q.error instanceof ApiError ? (
            <span className="mt-1 block text-red-700">{q.error.message}</span>
          ) : null}
          {q.error instanceof ApiError && q.error.status === 404 ? (
            <span className="mt-1 block text-xs text-red-600">
              Restart the API (`pnpm dev:api`) after pulling this feature — the face-log route was not
              running.
            </span>
          ) : null}
        </p>
      ) : !rows.length ? (
        <p className="col-span-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-600">
          No face punches in this period.
        </p>
      ) : (
        <div className="col-span-full">
          <MfgResponsiveTable<Row>
            rowKey={(r) => r.id}
            rows={rows}
            mobileTitle={(r) => r.employee.fullName}
            mobileSubtitle={(r) =>
              `${r.atLabel} · ${r.outcome === 'FAILED' ? 'Failed' : 'OK'}`
            }
            columns={[
              {
                key: 'photo',
                label: 'Face',
                mobilePrimary: true,
                render: (r) => <FaceThumb rawUrl={r.photoUrl} failed={r.outcome === 'FAILED'} />,
              },
              {
                key: 'at',
                label: 'When',
                mobileSecondary: true,
                render: (r) => r.atLabel,
              },
              {
                key: 'employee',
                label: 'Employee',
                render: (r) => r.employeeLabel,
              },
              {
                key: 'outcome',
                label: 'Result',
                render: (r) => (
                  <span
                    className={
                      r.outcome === 'FAILED'
                        ? 'font-semibold text-red-800'
                        : 'font-medium text-emerald-800'
                    }
                  >
                    {r.outcome === 'FAILED' ? 'Failed' : 'OK'}
                  </span>
                ),
              },
              {
                key: 'type',
                label: 'Type',
                render: (r) => r.punchType.replace(/_/g, ' '),
              },
              {
                key: 'detail',
                label: 'Detail',
                render: (r) =>
                  r.outcome === 'FAILED' ? (
                    <span className="text-red-900">
                      <span className="font-medium">{r.reasonLabel}</span>
                      {r.message ? (
                        <span className="mt-0.5 block text-xs text-red-800/90">{r.message}</span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="text-stone-600">{r.reasonLabel}</span>
                  ),
              },
              {
                key: 'conf',
                label: 'Match',
                render: (r) => pct(r.confidenceScore),
              },
              {
                key: 'live',
                label: 'Live',
                render: (r) => pct(r.livenessScore),
              },
            ]}
          />
        </div>
      )}
    </WebFormSection>
  );
}
