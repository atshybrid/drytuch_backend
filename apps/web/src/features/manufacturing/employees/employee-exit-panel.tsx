'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MfgBtn, MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { formatInr } from '@/lib/utils';

type Props = {
  employeeId: string;
  fullName: string;
  isActive?: boolean;
  resignedAt?: string | null;
  lastWorkingDate?: string | null;
};

function sliceDate(v: string | null | undefined) {
  if (!v) return '—';
  return String(v).slice(0, 10);
}

export function EmployeeExitPanel({ employeeId, fullName, isActive, resignedAt, lastWorkingDate }: Props) {
  const exitQ = useQuery({
    queryKey: ['mfg-exit-employee', employeeId],
    queryFn: async () => {
      const [open, cleared] = await Promise.all([
        manufacturingApi.hrmExitClearances('IN_PROGRESS'),
        manufacturingApi.hrmExitClearances('CLEARED'),
      ]);
      const all = [
        ...((open as { clearances?: Array<Record<string, unknown>> }).clearances ?? []),
        ...((cleared as { clearances?: Array<Record<string, unknown>> }).clearances ?? []),
      ];
      return all.find((c) => String(c.employeeId ?? '') === employeeId) ?? null;
    },
  });

  const clearance = exitQ.data as {
    status?: string;
    finalSettlement?: number | null;
    checklist?: Array<{ done: boolean }>;
  } | null;

  const exitHref = `/manufacturing/hrm/exit?employeeId=${encodeURIComponent(employeeId)}`;
  const inExit = Boolean(clearance);
  const done = clearance?.checklist?.filter((i) => i.done).length ?? 0;
  const total = clearance?.checklist?.length ?? 0;

  return (
    <MfgCard className="mb-6 border-amber-100/80 bg-gradient-to-br from-amber-50/50 to-white p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-stone-900">Resignation & full & final</p>
          <p className="text-xs text-stone-600 mt-0.5">
            Mobile app login ends after last working day or when HR marks exit cleared.
          </p>
        </div>
        {isActive === false && !inExit ? (
          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-600">Inactive</span>
        ) : null}
      </div>

      {(resignedAt || lastWorkingDate || inExit) && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
          <motionDt label="Resigned" value={sliceDate(resignedAt ?? undefined)} />
          <motionDt label="Last working day" value={sliceDate(lastWorkingDate ?? undefined)} />
          {inExit ? (
            <>
              <motionDt label="Exit status" value={String(clearance?.status ?? 'IN_PROGRESS')} />
              <motionDt label="Checklist" value={total ? `${done}/${total}` : '—'} />
            </>
          ) : null}
          {clearance?.finalSettlement != null ? (
            <motionDt label="F&F" value={formatInr(Number(clearance.finalSettlement))} />
          ) : null}
        </dl>
      )}

      <div className="flex flex-wrap gap-2">
        <Link href={exitHref}>
          <MfgBtn size="sm">{inExit ? 'Open exit desk' : 'Start resignation'}</MfgBtn>
        </Link>
        {inExit ? (
          <p className="text-xs text-stone-500 self-center">
            Managing {fullName} — checklist &amp; F&F on exit desk.
          </p>
        ) : null}
      </div>
    </MfgCard>
  );
}

function motionDt({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-wide text-stone-500">{label}</dt>
      <dd className="font-medium text-stone-900 tabular-nums">{value}</dd>
    </div>
  );
}
