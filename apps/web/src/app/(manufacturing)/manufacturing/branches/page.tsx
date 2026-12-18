'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  ChevronRight,
  FileArchive,
  Package,
  PackagePlus,
  Plus,
  Settings,
  Store,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgEmpty,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';
import { mfgCanBranchHq } from '@/features/manufacturing/branches/branch-permissions';
import { getMfgPermissions } from '@/lib/mfg-permissions';

type DashboardBranch = {
  id: string;
  code: string;
  name: string;
  branchType: string;
  city?: string | null;
  state?: string | null;
  staffCount: number;
  monthSales: number;
  monthBillCount: number;
  stockQty: number;
  lowStock: boolean;
  lowSkuCount?: number;
  pendingAudits: number;
  draftIncentiveRuns: number;
  needsDayClose?: boolean;
};

const TYPE_LABEL: Record<string, string> = {
  DIRECT: 'Direct',
  CHANNEL_PARTNER: 'Partner',
  MOVING: 'Moving',
};

const HQ_SECTIONS = [
  {
    title: 'Reports & analytics',
    icon: BarChart3,
    links: [
      { href: '/manufacturing/branches/analytics', label: 'Network analytics' },
      { href: '/manufacturing/branches/comparison', label: 'Branch comparison' },
      { href: '/manufacturing/branches/budget', label: 'Budget vs actual' },
      { href: '/manufacturing/branches/reports/performance', label: 'Performance' },
      { href: '/manufacturing/branches/reports', label: 'Sales report' },
      { href: '/manufacturing/branches/reports/compliance', label: 'Compliance (odometer & hygiene)' },
    ],
  },
  {
    title: 'Stock & people',
    icon: Truck,
    links: [
      { href: '/manufacturing/trade/child/branches', label: 'Outlet requests (child desk)' },
      { href: '/manufacturing/branches/transfers/planner', label: 'Transfer planner' },
      { href: '/manufacturing/stock-transfers', label: 'All transfers' },
      { href: '/manufacturing/branches/staff/pending', label: 'Pending staff approvals' },
      { href: '/manufacturing/expenses', label: 'All expenses' },
    ],
  },
  {
    title: 'GST & partners',
    icon: FileArchive,
    links: [
      { href: '/manufacturing/branches/filing', label: 'GST filing pack' },
      { href: '/manufacturing/branches/calendar', label: 'Filing calendar' },
      { href: '/manufacturing/branches/partners', label: 'Partner scorecards' },
      { href: '/manufacturing/branches/reports/tds', label: 'TDS (194H)' },
      { href: '/manufacturing/branches/runbook', label: 'Deploy runbook' },
    ],
  },
];

function NavLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-800 hover:border-emerald-300 hover:bg-emerald-50/50 transition-colors"
    >
      <span>{label}</span>
      <ChevronRight size={14} className="text-stone-400" />
    </Link>
  );
}

export default function RetailBranchesPage() {
  const qc = useQueryClient();
  const perms = getMfgPermissions();
  const isHq = mfgCanBranchHq(perms);
  const [view, setView] = useState<'ops' | 'hq'>('ops');

  const configQ = useQuery({
    queryKey: ['mfg-branch-config'],
    queryFn: () => manufacturingApi.branchConfig(),
  });

  const dashboardQ = useQuery({
    queryKey: ['mfg-retail-branch-dashboard'],
    queryFn: () => manufacturingApi.retailBranchDashboard(),
    enabled: configQ.data?.branchConfig?.enabled === true,
  });

  const reorderQ = useQuery({
    queryKey: ['mfg-branch-reorder'],
    queryFn: () => manufacturingApi.branchReorderSuggestions(),
    enabled: configQ.data?.branchConfig?.enabled === true && isHq,
  });

  const enableM = useMutation({
    mutationFn: () => manufacturingApi.updateBranchConfig({ enabled: true, subIndustry: 'honey' }),
    onSuccess: () => {
      toast.success('Retail branches enabled');
      qc.invalidateQueries({ queryKey: ['mfg-branch-config'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const draftTransfersM = useMutation({
    mutationFn: () => manufacturingApi.createPlannerTransferDrafts({}),
    onSuccess: (data) => {
      const count = data.transfers?.length ?? 0;
      if (count) {
        toast.success(data.message ?? `Created ${count} draft(s)`);
        window.location.href = '/manufacturing/stock-transfers?status=DRAFT';
      } else toast.message(data.message ?? 'No drafts created');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const enabled = configQ.data?.branchConfig?.enabled === true;

  if (configQ.isLoading) return <MfgLoadingPanel label="Loading branches…" />;

  if (!enabled) {
    return (
      <div className="space-y-6 max-w-2xl">
        <MfgPageHeader eyebrow="Trade & sales" title="Retail branches" subtitle="Outlets, partners & moving stalls" />
        <MfgCard className="p-6 space-y-4">
          <p className="text-sm text-stone-600">
            Enable retail branches to manage counter sales, stock, team, expenses and GST per outlet.
          </p>
          <MfgBtn onClick={() => enableM.mutate()} disabled={enableM.isPending}>
            <Store size={16} className="mr-1.5" /> Enable retail branches
          </MfgBtn>
        </MfgCard>
      </div>
    );
  }

  if (dashboardQ.isLoading) return <MfgLoadingPanel label="Loading dashboard…" />;

  const summary = dashboardQ.data?.summary;
  const healthAlerts = dashboardQ.data?.healthAlerts ?? [];
  const branches = (dashboardQ.data?.branches ?? []) as DashboardBranch[];
  const totalMonthSales = summary?.monthSales ?? branches.reduce((s, b) => s + b.monthSales, 0);
  const reorderSuggestions = (reorderQ.data?.suggestions ?? []) as Array<{ branchId: string; branchName: string }>;
  const pendingStockRequests = summary?.pendingStockRequests ?? 0;

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        eyebrow="Trade & sales"
        title="Retail branches"
        subtitle={isHq ? 'Network dashboard — open a branch for daily ops' : 'Your branch outlets'}
        action={
          isHq ? (
            <>
              <Link href="/manufacturing/branches/settings">
                <MfgBtn variant="secondary"><Settings size={16} className="mr-1" />Automation</MfgBtn>
              </Link>
              <Link href="/manufacturing/branches/new">
                <MfgBtn><Plus size={16} className="mr-1" />New branch</MfgBtn>
              </Link>
            </>
          ) : undefined
        }
      />

      {/* View switcher — HQ only */}
      {isHq && (
        <div className="flex gap-1 p-1 bg-stone-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setView('ops')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              view === 'ops' ? 'bg-white shadow text-emerald-900' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Store size={14} className="inline mr-1.5 -mt-0.5" />
            Branches
          </button>
          <button
            type="button"
            onClick={() => setView('hq')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              view === 'hq' ? 'bg-white shadow text-emerald-900' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Building2 size={14} className="inline mr-1.5 -mt-0.5" />
            HQ control
          </button>
        </div>
      )}

      {(view === 'ops' || !isHq) && (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500 font-semibold">Active branches</p>
              <p className="text-2xl font-bold">{summary?.branchCount ?? branches.length}</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500 font-semibold">MTD network sales</p>
              <p className="text-2xl font-bold tabular-nums">{formatInr(totalMonthSales)}</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-amber-700 font-semibold">Needs attention</p>
              <p className="text-2xl font-bold">
                {(summary?.lowStockBranches ?? 0) + (summary?.pendingAudits ?? 0) + pendingStockRequests}
              </p>
              <p className="text-2xs text-stone-500">low stock · audits · stock requests</p>
            </MfgCard>
            <MfgCard padding="sm" className="flex flex-col justify-center">
              <p className="text-2xs text-stone-500">Tip</p>
              <p className="text-sm font-medium text-stone-800">Open a branch → Counter sale, stock, expenses</p>
            </MfgCard>
          </div>

          {isHq && pendingStockRequests > 0 && (
            <MfgCard padding="sm" className="border-emerald-300 bg-emerald-50/60">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-semibold text-sm text-emerald-900 flex items-center gap-2">
                  <Package size={16} /> {pendingStockRequests} branch stock request(s) waiting for approval
                </p>
                <Link href="/manufacturing/trade/child/branches">
                  <MfgBtn size="sm">Review & approve</MfgBtn>
                </Link>
              </div>
              <p className="text-xs text-emerald-800/80 mt-1">
                Not the same as manual stock transfer — branches submit these from their mobile desk.
              </p>
            </MfgCard>
          )}

          {isHq && reorderSuggestions.length > 0 && (
            <MfgCard padding="sm" className="border-amber-200 bg-amber-50/50">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-semibold text-sm text-amber-900 flex items-center gap-2">
                  <PackagePlus size={16} /> {reorderSuggestions.length} branch(es) low on FG
                </p>
                <div className="flex gap-2">
                  <Link href="/manufacturing/branches/transfers/planner">
                    <MfgBtn size="sm" variant="secondary">Planner</MfgBtn>
                  </Link>
                  <MfgBtn size="sm" disabled={draftTransfersM.isPending} onClick={() => draftTransfersM.mutate()}>
                    Draft transfers
                  </MfgBtn>
                </div>
              </div>
            </MfgCard>
          )}

          {isHq && healthAlerts.length > 0 && (
            <MfgCard padding="sm" className="border-rose-200 bg-rose-50/30">
              <p className="font-semibold text-sm text-rose-900 flex items-center gap-2 mb-2">
                <AlertTriangle size={16} /> {healthAlerts.length} health alert(s)
              </p>
              <ul className="text-sm space-y-1">
                {healthAlerts.slice(0, 4).map((a) => (
                  <li key={a.id} className="flex gap-2">
                    <span className="text-stone-700">{a.title}</span>
                    {a.type === 'PENDING_STOCK_REQUEST' ? (
                      <Link href="/manufacturing/trade/child/branches" className="text-emerald-800 underline shrink-0">Approve</Link>
                    ) : a.branchId ? (
                      <Link href={`/manufacturing/branches/${a.branchId}`} className="text-emerald-800 underline shrink-0">Open</Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            </MfgCard>
          )}

          <MfgCard className="overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-100">
              <p className="font-semibold text-sm">Branches</p>
              <p className="text-2xs text-stone-500">Click to open branch dashboard — sale, stock, team</p>
            </div>
            {!branches.length ? (
              <div className="p-8">
                <MfgEmpty
                  title="No branches yet"
                  description="Create your first retail outlet"
                  action={isHq ? <Link href="/manufacturing/branches/new"><MfgBtn>New branch</MfgBtn></Link> : undefined}
                />
              </div>
            ) : (
              <MfgResponsiveTable>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-stone-50 border-b text-left text-2xs uppercase text-stone-500">
                      <th className="px-4 py-2.5">Branch</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5 text-right">Stock</th>
                      <th className="px-4 py-2.5 text-right">MTD sales</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right" />
                    </tr>
                  </thead>
                  <tbody>
                    {branches.map((b) => (
                      <tr key={b.id} className="border-b border-stone-100 hover:bg-emerald-50/30">
                        <td className="px-4 py-3">
                          <Link href={`/manufacturing/branches/${b.id}`} className="font-semibold text-emerald-900 hover:underline">
                            {b.name}
                          </Link>
                          <p className="text-2xs text-stone-500">{b.code} · {b.city ?? b.state ?? '—'} · {b.staffCount} staff</p>
                        </td>
                        <td className="px-4 py-3 text-stone-600">{TYPE_LABEL[b.branchType] ?? b.branchType}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span className={b.lowStock ? 'text-rose-700 font-medium' : ''}>{b.stockQty}</span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium">{formatInr(b.monthSales)}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {b.lowStock && <span className="text-2xs px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">Low stock</span>}
                            {b.pendingAudits > 0 && <span className="text-2xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">Audit</span>}
                            {b.needsDayClose && <span className="text-2xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">Day close</span>}
                            {!b.lowStock && !b.pendingAudits && !b.needsDayClose && <span className="text-2xs text-emerald-700">OK</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            {isHq ? (
                              <Link href={`/manufacturing/branches/${b.id}/settings`}>
                                <MfgBtn size="sm" variant="secondary">Edit</MfgBtn>
                              </Link>
                            ) : null}
                            <Link href={`/manufacturing/branches/${b.id}/sale`}>
                              <MfgBtn size="sm">Sale</MfgBtn>
                            </Link>
                            <Link href={`/manufacturing/branches/${b.id}`}>
                              <MfgBtn size="sm" variant="secondary">Open</MfgBtn>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            )}
          </MfgCard>
        </>
      )}

      {view === 'hq' && isHq && (
        <div className="space-y-4">
          <p className="text-sm text-stone-600">
            Company-level tools — GST filing, network reports, transfer planning. Branch managers don&apos;t see this tab.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            {HQ_SECTIONS.map((section) => {
              const Icon = section.icon;
              return (
                <MfgCard key={section.title} className="p-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-stone-500 flex items-center gap-1.5">
                    <Icon size={14} /> {section.title}
                  </p>
                  <div className="space-y-1.5">
                    {section.links.map((link) => (
                      <NavLink key={link.href} href={link.href} label={link.label} />
                    ))}
                  </div>
                </MfgCard>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
