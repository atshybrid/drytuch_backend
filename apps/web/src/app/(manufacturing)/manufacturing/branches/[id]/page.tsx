'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Banknote,
  CalendarCheck,
  ClipboardList,
  Package,
  Receipt,
  Send,
  Sparkles,
  TrendingUp,
  Users,
  Truck,
} from 'lucide-react';
import {
  branchDocumentsCount,
  isBranchPremisesComplete,
  premisesFromProfile,
} from '@/features/manufacturing/branches/branch-premises';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgCard } from '@/components/manufacturing/manufacturing-ui';
import {
  mfgCanBranchHq,
  mfgCanBranchManage,
  mfgCanBranchOps,
} from '@/features/manufacturing/branches/branch-permissions';
import { getMfgPermissions } from '@/lib/mfg-permissions';
import { useMobileViewport } from '@/lib/use-mobile-viewport';
import { cn } from '@/lib/utils';

type ActionCard = {
  href: string;
  label: string;
  desc: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  primary?: boolean;
  warn?: boolean;
};

export default function BranchOverviewPage() {
  const { id } = useParams<{ id: string }>();
  const perms = getMfgPermissions();
  const mobileLayout = useMobileViewport();

  const q = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const stockQ = useQuery({
    queryKey: ['mfg-branch-stock', id],
    queryFn: () => manufacturingApi.branchStock(id),
  });

  const opsDeskQ = useQuery({
    queryKey: ['branch-ops-desk', id, 'ALL'],
    queryFn: () => manufacturingApi.branchOpsDesk(id),
    enabled: mfgCanBranchManage(perms) || mfgCanBranchOps(perms),
  });

  const branch = q.data?.branch as Record<string, unknown> | undefined;
  const branchType = String(branch?.branchType ?? 'DIRECT');
  const stock = (branch?.stockSummary ?? {}) as { skuCount?: number; totalQty?: number };
  const items = (stockQ.data?.items ?? []) as Array<{ lowStock?: boolean }>;
  const lowCount = items.filter((i) => i.lowStock).length;
  const warehouse = branch?.warehouse as { name?: string; gstin?: string } | null;
  const profile = (branch?.branchProfile ?? {}) as Record<string, unknown>;
  const opsCounts = (opsDeskQ.data as { counts?: { overdue: number; due: number } })?.counts;
  const premisesIncomplete = !isBranchPremisesComplete(profile);
  const docsMissing = branchDocumentsCount(profile) === 0;
  const opsAttention = (opsCounts?.overdue ?? 0) > 0 || (opsCounts?.due ?? 0) > 0;
  const premises = premisesFromProfile(profile);

  const dailyActions: ActionCard[] = [];

  if (mfgCanBranchOps(perms)) {
    dailyActions.push(
      { href: `/manufacturing/branches/${id}/sale`, label: 'Counter sale', desc: 'Bill customer & print 80mm receipt', icon: Receipt, primary: true },
      { href: `/manufacturing/branches/${id}/sale-returns`, label: 'Sale returns', desc: 'Submit / approve customer refunds at this outlet', icon: Receipt },
      { href: `/manufacturing/branches/${id}/stock`, label: 'Stock levels', desc: lowCount ? `${lowCount} SKU(s) low — request FG` : 'View on-hand finished goods', icon: Package, warn: lowCount > 0 },
      { href: `/manufacturing/branches/${id}/stock-request`, label: 'Request stock', desc: 'Ask HQ to send finished goods from factory', icon: Send },
      { href: `/manufacturing/branches/${id}/expenses`, label: 'Branch expenses', desc: 'Submit rent, utilities, petty cash', icon: Banknote },
      {
        href: `/manufacturing/branches/${id}/operations`,
        label: 'Tools & hygiene',
        desc: opsAttention
          ? `${opsCounts?.overdue ?? 0} overdue · ${opsCounts?.due ?? 0} due — log service & cleaning`
          : 'Generator, SIM, deep cleaning logs',
        icon: Sparkles,
        warn: opsAttention,
      },
      { href: `/manufacturing/branches/${id}/audits`, label: 'Stock audit', desc: 'Physical count vs system', icon: ClipboardList },
    );
    if (branchType === 'MOVING') {
      dailyActions.push({
        href: `/manufacturing/branches/${id}/day-close`,
        label: 'Day close',
        desc: 'End stall — sales & stock snapshot',
        icon: CalendarCheck,
      });
    }
  }

  const manageActions: ActionCard[] = [];
  if (mfgCanBranchManage(perms)) {
    manageActions.push(
      { href: `/manufacturing/branches/${id}/team`, label: 'Branch team', desc: 'Assign manager, sales & assistants', icon: Users },
      { href: `/manufacturing/branches/${id}/vehicles`, label: 'Fleet vehicles', desc: 'Odometer logs & assign vans/bikes', icon: Truck },
    );
  }

  const hqActions: ActionCard[] = [];
  if (mfgCanBranchHq(perms)) {
    hqActions.push(
      { href: `/manufacturing/branches/${id}/admin`, label: 'HQ control panel', desc: 'Incentives, GST, agreements & reports', icon: TrendingUp },
    );
  }

  return (
    <div className="space-y-6">
      {/* Status strip */}
      {(opsAttention || premisesIncomplete || docsMissing) && (mfgCanBranchManage(perms) || mfgCanBranchOps(perms)) && (
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/60 flex items-start gap-3">
          <AlertTriangle size={18} className="text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <p className="font-medium text-amber-900">Needs attention</p>
            <ul className="text-amber-900/90 list-disc pl-4 space-y-0.5">
              {opsAttention && (
                <li>
                  <Link href={`/manufacturing/branches/${id}/operations`} className="underline font-medium">
                    Tools & hygiene
                  </Link>
                  — {opsCounts?.overdue ?? 0} overdue, {opsCounts?.due ?? 0} due
                </li>
              )}
              {premisesIncomplete && (
                <li>
                  <Link href={`/manufacturing/branches/${id}/settings?tab=premises`} className="underline font-medium">
                    Place & rent
                  </Link>
                  — add owner & rent/advance for accounts
                </li>
              )}
              {docsMissing && (
                <li>
                  <Link href={`/manufacturing/branches/${id}/settings?tab=documents`} className="underline font-medium">
                    Branch documents
                  </Link>
                  — upload rent deed / licenses
                </li>
              )}
            </ul>
            {premises?.monthlyRentInr != null && premises.monthlyRentInr > 0 && (
              <p className="pt-1">
                <Link
                  href={`/manufacturing/branches/${id}/expenses?prefill=rent`}
                  className="text-emerald-900 font-semibold underline"
                >
                  Record monthly rent expense
                </Link>
              </p>
            )}
          </div>
        </MfgCard>
      )}

      {lowCount > 0 && (
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/60 flex items-start gap-3">
          <AlertTriangle size={18} className="text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-medium text-amber-900">{lowCount} product(s) below reorder level</p>
            <p className="text-amber-800/80 mt-0.5">
              Request stock from HQ on the{' '}
              <Link href={`/manufacturing/branches/${id}/stock`} className="underline font-medium">Stock</Link> tab.
            </p>
          </div>
        </MfgCard>
      )}

      {!mobileLayout && (
        <MfgCard className="p-4 text-sm text-stone-600 grid gap-1 sm:grid-cols-2">
          <p><span className="text-stone-400">Warehouse ·</span> {warehouse?.name ?? '—'}</p>
          <p><span className="text-stone-400">GSTIN ·</span> {String(profile.gstin ?? warehouse?.gstin ?? '—')}</p>
          <p><span className="text-stone-400">Stock ·</span> {stock.skuCount ?? 0} SKUs · {stock.totalQty ?? 0} units</p>
          <p><span className="text-stone-400">This month ·</span> {formatInr(Number(branch?.monthSales ?? 0))} · {Number(branch?.monthBillCount ?? 0)} bills</p>
        </MfgCard>
      )}

      {dailyActions.length > 0 && (
        <section>
          {!mobileLayout && (
            <h2 className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-3">Daily operations</h2>
          )}
          <div className={cn('grid gap-2.5', mobileLayout ? 'grid-cols-2' : 'gap-3 sm:grid-cols-2 lg:grid-cols-3')}>
            {dailyActions.map((a) => {
              const Icon = a.icon;
              return (
                <Link
                  key={a.href}
                  href={a.href}
                  className={cn(
                    'group flex flex-col items-center justify-center gap-2 rounded-2xl border text-center transition active:scale-[0.98]',
                    mobileLayout ? 'min-h-[100px] p-4' : 'p-4 items-start text-left gap-3',
                    a.primary
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-md'
                      : a.warn
                        ? 'border-amber-300 bg-amber-50'
                        : 'border-stone-200 bg-white',
                  )}
                >
                  <Icon
                    size={mobileLayout ? 28 : 22}
                    className={
                      a.primary
                        ? 'text-white'
                        : a.warn
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }
                  />
                  <div>
                    <p className={cn('font-semibold', a.primary ? 'text-white' : 'text-stone-900', mobileLayout && 'text-sm')}>
                      {a.label}
                    </p>
                    {!mobileLayout && (
                      <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">{a.desc}</p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {manageActions.length > 0 && (
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-3">Branch management</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {manageActions.map((a) => {
              const Icon = a.icon;
              return (
                <Link key={a.href} href={a.href} className="rounded-2xl border border-stone-200 bg-white p-4 flex flex-col gap-3 hover:border-emerald-300 transition">
                  <Icon size={22} className="text-stone-500" />
                  <div>
                    <p className="font-semibold">{a.label}</p>
                    <p className="text-xs text-stone-500 mt-0.5">{a.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {hqActions.length > 0 && (
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-3">Company HQ only</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {hqActions.map((a) => {
              const Icon = a.icon;
              return (
                <Link key={a.href} href={a.href} className="rounded-2xl border border-stone-200 bg-stone-50 p-4 flex flex-col gap-3 hover:border-stone-400 transition">
                  <Icon size={22} className="text-stone-600" />
                  <div>
                    <p className="font-semibold">{a.label}</p>
                    <p className="text-xs text-stone-500 mt-0.5">{a.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
