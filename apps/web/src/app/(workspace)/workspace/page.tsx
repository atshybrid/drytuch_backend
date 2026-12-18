'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { workspaceApi } from '@/lib/api/workspace';
import { formatInr } from '@/lib/utils';
import {
  WorkspaceCard,
  WorkspaceOccupancyBar,
  WorkspacePageHeader,
  WorkspaceQuickActions,
  WorkspaceStatGrid,
  WorkspaceStatusBadge,
} from '@/components/workspace/workspace-ui';
import { WorkspaceSetupStepper } from '@/components/workspace/workspace-setup-stepper';

type Dash = {
  settings?: { propertyName?: string; tagline?: string; slug?: string };
  stats?: {
    buildings?: number;
    totalUnits?: number;
    vacant?: number;
    occupied?: number;
    maintenance?: number;
    occupancyPct?: number;
    estMonthlyRent?: number;
    estMonthlyBill?: number;
    activeLeases?: number;
    draftLeases?: number;
    lessees?: number;
    pendingCollection?: number;
    overdueInvoices?: number;
  };
  units?: Array<{
    id: string;
    unitNo: string;
    status: string;
    unitType: string;
    areaSft: number;
    estMonthlyBill?: number;
    building?: { name: string };
  }>;
};

export default function WorkspaceDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['workspace-dashboard'],
    queryFn: () => workspaceApi.dashboard() as Promise<Dash>,
  });

  const alertsQ = useQuery({
    queryKey: ['workspace-billing-alerts'],
    queryFn: workspaceApi.billingAlerts,
  });

  const s = data?.stats;
  const slug = data?.settings?.slug ?? 'daxinspace';
  const alertCounts = (alertsQ.data as { counts?: { overdue?: number; dueSoon?: number } } | undefined)?.counts;

  return (
    <div className="space-y-6">
      <WorkspaceSetupStepper />

      <WorkspacePageHeader
        eyebrow="Property desk"
        title={data?.settings?.propertyName ?? 'Workspace Dashboard'}
        subtitle={data?.settings?.tagline ?? 'Units · leases · GST rent billing'}
        action={
          (s?.overdueInvoices ?? 0) > 0 ? (
            <Link
              href="/workspace/billing"
              className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-2 text-sm font-semibold text-white"
            >
              <AlertTriangle size={16} /> {s?.overdueInvoices} overdue
            </Link>
          ) : null
        }
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading dashboard…</p>
      ) : (
        <>
          <WorkspaceCard>
            <WorkspaceOccupancyBar pct={s?.occupancyPct ?? 0} />
            <p className="mt-2 text-xs text-slate-500">
              {s?.occupied ?? 0} occupied · {s?.vacant ?? 0} vacant · {s?.maintenance ?? 0} under
              maintenance
            </p>
          </WorkspaceCard>

          <WorkspaceQuickActions
            actions={[
              { href: '/workspace/units', label: 'Manage offices', desc: 'Rent, CAM, power & GST per office' },
              { href: '/workspace/leases', label: 'Leases', desc: 'Template agreement → activate → bill' },
              { href: '/workspace/billing', label: 'Generate invoices', desc: 'Monthly GST · B2B/B2C' },
              { href: `/rent/${slug}`, label: 'Public listing', desc: 'Show vacant units to prospects' },
            ]}
          />

          <WorkspaceStatGrid
            items={[
              { label: 'Est. monthly rent', value: formatInr(s?.estMonthlyRent ?? 0) },
              { label: 'Est. monthly bill', value: formatInr(s?.estMonthlyBill ?? 0) },
              { label: 'Pending collection', value: formatInr(s?.pendingCollection ?? 0), tone: 'warn' },
              {
                label: 'Overdue invoices',
                value: String(s?.overdueInvoices ?? alertCounts?.overdue ?? 0),
                tone: (s?.overdueInvoices ?? 0) > 0 ? 'warn' : 'default',
              },
              { label: 'Active leases', value: String(s?.activeLeases ?? 0), tone: 'ok' },
              { label: 'Lessees', value: String(s?.lessees ?? 0) },
              { label: 'Buildings', value: String(s?.buildings ?? 0) },
              { label: 'Total units', value: String(s?.totalUnits ?? 0) },
              { label: 'Draft leases', value: String(s?.draftLeases ?? 0) },
            ]}
          />

          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Units snapshot</h2>
            <Link
              href="/workspace/units"
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-900 hover:underline"
            >
              View all <ArrowRight size={14} />
            </Link>
          </div>

          <WorkspaceCard padding="none" className="overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Building</th>
                  <th className="px-4 py-3 hidden sm:table-cell">Type</th>
                  <th className="px-4 py-3">SFT</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Est./mo</th>
                </tr>
              </thead>
              <tbody>
                {(data?.units ?? []).slice(0, 8).map((u) => (
                  <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{u.unitNo}</td>
                    <td className="px-4 py-3 text-slate-600">{u.building?.name ?? '—'}</td>
                    <td className="px-4 py-3 hidden sm:table-cell text-slate-600">
                      {u.unitType.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3">{u.areaSft}</td>
                    <td className="px-4 py-3">
                      <WorkspaceStatusBadge status={u.status} />
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {formatInr(u.estMonthlyBill ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </WorkspaceCard>

          {(alertCounts?.dueSoon ?? 0) > 0 && (
            <WorkspaceCard className="border-amber-200 bg-amber-50/80">
              <p className="text-sm font-medium text-amber-900">
                {alertCounts?.dueSoon} invoice(s) due in the next 3 days —{' '}
                <Link href="/workspace/billing" className="underline">
                  review billing
                </Link>
              </p>
            </WorkspaceCard>
          )}
        </>
      )}
    </div>
  );
}
