'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { MobileShell } from '@/components/mobile/MobileShell';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgPageLoader } from '@/components/manufacturing/manufacturing-ui';

function severityStyle(severity: string) {
  if (severity === 'critical') return 'border-rose-200 bg-rose-50';
  if (severity === 'warn') return 'border-amber-200 bg-amber-50';
  return 'border-stone-200 bg-white';
}

function severityText(severity: string) {
  if (severity === 'critical') return 'text-rose-800';
  if (severity === 'warn') return 'text-amber-900';
  return 'text-stone-700';
}

export default function MobileBranchAlertsPage() {
  const alertsQ = useQuery({
    queryKey: ['mfg-branch-health-alerts'],
    queryFn: () => manufacturingApi.branchHealthAlerts(),
  });

  const summary = alertsQ.data?.summary ?? {};
  const alerts = alertsQ.data?.alerts ?? [];

  return (
    <MobileShell title="Health alerts" subtitle="Retail branch network" backHref="/m/manufacturing/branches">
      <div className="space-y-4 p-4">
        {alertsQ.isLoading ? (
          <MfgPageLoader label="Loading alerts…" />
        ) : (
          <>
            <div className="rounded-xl border border-stone-200 bg-white p-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-2xs text-stone-500 uppercase">MTD sales</p>
                <p className="font-semibold tabular-nums">{formatInr(summary.monthSales ?? 0)}</p>
              </div>
              <div>
                <p className="text-2xs text-stone-500 uppercase">Branches</p>
                <p className="font-semibold">{summary.branchCount ?? 0}</p>
              </div>
              <div>
                <p className="text-2xs text-stone-500 uppercase">Alerts</p>
                <p className="font-semibold">{summary.alertCount ?? alerts.length}</p>
              </div>
              <div>
                <p className="text-2xs text-stone-500 uppercase">Critical</p>
                <p className="font-semibold text-rose-700">{summary.criticalCount ?? 0}</p>
              </div>
            </div>

            {alerts.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-6 text-center text-sm text-emerald-800">
                No health alerts — network looks good.
              </div>
            ) : (
              <div className="space-y-2">
                {alerts.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-xl border px-4 py-3 ${severityStyle(a.severity)}`}
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={16} className={`shrink-0 mt-0.5 ${severityText(a.severity)}`} />
                      <div className="min-w-0 flex-1">
                        <p className={`font-semibold text-sm ${severityText(a.severity)}`}>{a.title}</p>
                        <p className="text-xs text-stone-600 mt-0.5">{a.message}</p>
                        {a.branchId ? (
                          <Link
                            href={`/m/manufacturing/branches/${a.branchId}/sale`}
                            className="inline-flex items-center gap-0.5 text-xs text-emerald-800 font-medium mt-2"
                          >
                            Open branch <ChevronRight size={14} />
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <Link
              href="/m/manufacturing/branches/filing"
              className="block rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm font-medium text-stone-800"
            >
              GST filing summary →
            </Link>
          </>
        )}
      </div>
    </MobileShell>
  );
}
