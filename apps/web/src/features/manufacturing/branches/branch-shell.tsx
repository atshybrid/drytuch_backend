'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Banknote,
  LayoutGrid,
  LogOut,
  MoreHorizontal,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  type LucideIcon,
} from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgLoadingPanel, MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';
import {
  branchDeskBackPath,
  isMfgBranchDeskOnly,
  mfgCanBranchHq,
  mfgCanBranchManage,
  mfgCanBranchOps,
  mfgCanBranchTeam,
} from '@/features/manufacturing/branches/branch-permissions';
import { getMfgPermissions } from '@/lib/mfg-permissions';
import { logoutToPortal } from '@/lib/portal-routing';
import { useMobileViewport } from '@/lib/use-mobile-viewport';
import { cn } from '@/lib/utils';

const TYPE_LABEL: Record<string, string> = {
  DIRECT: 'Direct outlet',
  CHANNEL_PARTNER: 'Partner outlet',
  MOVING: 'Moving stall',
};

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (path: string) => boolean;
};

function buildMobileNav(branchId: string, branchType: string, perms: string[]): NavItem[] {
  const base = `/manufacturing/branches/${branchId}`;
  const items: NavItem[] = [
    { href: base, label: 'Home', icon: LayoutGrid, match: (p) => p === base },
    { href: `${base}/sale`, label: 'Sale', icon: Receipt, match: (p) => p.startsWith(`${base}/sale`) },
    {
      href: `${base}/stock`,
      label: 'Stock',
      icon: Package,
      match: (p) =>
        p.startsWith(`${base}/stock`) || p.startsWith(`${base}/stock-request`),
    },
    { href: `${base}/expenses`, label: 'Expense', icon: Banknote, match: (p) => p.startsWith(`${base}/expenses`) },
  ];

  if (mfgCanBranchManage(perms) || mfgCanBranchTeam(perms)) {
    items.push({
      href: mfgCanBranchManage(perms) ? `${base}/settings` : `${base}/team`,
      label: 'More',
      icon: MoreHorizontal,
      match: (p) =>
        p.startsWith(`${base}/settings`) ||
        p.startsWith(`${base}/team`) ||
        p.startsWith(`${base}/admin`),
    });
  }

  return items;
}

function buildDesktopTabs(branchId: string, branchType: string, perms: string[]) {
  const base = `/manufacturing/branches/${branchId}`;
  const tabs: { href: string; label: string; match: (path: string) => boolean }[] = [
    { href: base, label: 'Overview', match: (p) => p === base },
    { href: `${base}/sale`, label: 'Counter sale', match: (p) => p.startsWith(`${base}/sale`) },
    {
      href: `${base}/stock`,
      label: 'Stock',
      match: (p) => p.startsWith(`${base}/stock`) && !p.includes('stock-request'),
    },
    { href: `${base}/expenses`, label: 'Expenses', match: (p) => p.startsWith(`${base}/expenses`) },
  ];
  if (mfgCanBranchManage(perms) || mfgCanBranchOps(perms)) {
    tabs.push({
      href: `${base}/operations`,
      label: 'Tools & hygiene',
      match: (p) => p.startsWith(`${base}/operations`),
    });
  }
  if (branchType === 'MOVING') {
    tabs.push({ href: `${base}/day-close`, label: 'Day close', match: (p) => p.startsWith(`${base}/day-close`) });
  }
  if (mfgCanBranchTeam(perms)) {
    tabs.push({ href: `${base}/team`, label: 'Team', match: (p) => p.startsWith(`${base}/team`) });
  }
  if (mfgCanBranchManage(perms)) {
    tabs.push({ href: `${base}/settings`, label: 'Settings', match: (p) => p.startsWith(`${base}/settings`) });
  }
  if (mfgCanBranchHq(perms)) {
    tabs.push({ href: `${base}/admin`, label: 'HQ', match: (p) => p.startsWith(`${base}/admin`) });
  }
  return tabs;
}

export function BranchShell({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname() ?? '';
  const perms = getMfgPermissions();
  const branchDeskUser = isMfgBranchDeskOnly(perms);
  const mobileLayout = useMobileViewport();
  const backHref = branchDeskUser ? branchDeskBackPath() : '/manufacturing/branches';
  const isSubPage = pathname !== `/manufacturing/branches/${id}`;

  const q = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const branch = q.data?.branch as Record<string, unknown> | undefined;
  const profile = (branch?.branchProfile ?? {}) as Record<string, unknown>;
  const stock = (branch?.stockSummary ?? {}) as Record<string, unknown>;
  const displayName = String(profile.displayName || branch?.name || 'Branch');
  const branchType = String(branch?.branchType ?? 'DIRECT');
  const mobileNav = buildMobileNav(id, branchType, perms);
  const desktopTabs = buildDesktopTabs(id, branchType, perms);

  if (q.isLoading) return <MfgLoadingPanel label="Loading branch…" />;

  if (mobileLayout) {
    return (
      <div className="flex min-h-[calc(100dvh-4rem)] flex-col lg:min-h-0">
        {/* Compact branch header */}
        <div className="bg-gradient-to-br from-emerald-900 to-emerald-950 text-white px-4 pt-3 pb-4">
          <div className="flex items-center gap-3">
            <Link
              href={isSubPage ? `/manufacturing/branches/${id}` : backHref}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 active:bg-white/20"
            >
              <ArrowLeft size={18} />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold truncate">{displayName}</h1>
                {branch ? <MfgStatusChip status={String(branch.status)} /> : null}
              </div>
              <p className="text-xs text-emerald-100/80 truncate">
                {TYPE_LABEL[branchType] ?? branchType} · {String(branch?.code ?? '')}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {mfgCanBranchOps(perms) && (
                <Link
                  href={`/manufacturing/branches/${id}/sale`}
                  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-emerald-900 shadow-md active:scale-95"
                  aria-label="New sale"
                >
                  <ShoppingCart size={20} />
                </Link>
              )}
              <button
                type="button"
                onClick={() => logoutToPortal('manufacturing')}
                className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 active:bg-white/20"
                aria-label="Logout"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>

          {branch && (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {[
                { label: 'Sales', value: formatInr(Number(branch.monthSales ?? 0)) },
                { label: 'Bills', value: String(Number(branch.monthBillCount ?? 0)) },
                { label: 'Stock', value: String(Number(stock.totalQty ?? 0)) },
                { label: 'Team', value: String(((branch.staff as unknown[]) ?? []).length) },
              ].map((k) => (
                <div key={k.label} className="rounded-xl bg-white/10 px-2 py-2 text-center">
                  <p className="text-[10px] uppercase tracking-wide text-emerald-100/70">{k.label}</p>
                  <p className="text-xs font-bold tabular-nums truncate">{k.value}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 px-4 py-4 pb-28">{children}</div>

        {/* Bottom tab bar — native app style */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur-md pb-safe"
          aria-label="Branch navigation"
        >
          <div className="mx-auto flex max-w-3xl items-stretch justify-around">
            {mobileNav.map((item) => {
              const active = item.match(pathname);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-2xs font-medium transition active:bg-stone-50',
                    active ? 'text-emerald-800' : 'text-stone-500',
                  )}
                >
                  <Icon size={22} className={active ? 'text-emerald-700' : undefined} />
                  <span>{item.label}</span>
                  {active ? <span className="h-0.5 w-5 rounded-full bg-emerald-600" /> : <span className="h-0.5" />}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  /* Desktop / HQ branch view */
  return (
    <div className="space-y-0 pb-8">
      <div className="rounded-2xl bg-gradient-to-br from-emerald-900 to-emerald-950 text-white p-5 mb-5 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <Link
              href={backHref}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition"
            >
              <ArrowLeft size={18} />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold truncate">{displayName}</h1>
                {branch ? <MfgStatusChip status={String(branch.status)} /> : null}
              </div>
              <p className="text-sm text-emerald-100/90 mt-0.5">
                {TYPE_LABEL[branchType] ?? branchType} · {String(branch?.code ?? '')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {mfgCanBranchOps(perms) && (
              <Link href={`/manufacturing/branches/${id}/sale`}>
                <span className="inline-flex items-center gap-1 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-900">
                  <ShoppingCart size={16} /> New sale
                </span>
              </Link>
            )}
            {mfgCanBranchManage(perms) && (
              <Link href={`/manufacturing/branches/${id}/settings`}>
                <span className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-4 py-2 text-sm text-white border border-white/20">
                  <Settings size={16} /> Settings
                </span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => logoutToPortal('manufacturing')}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-4 py-2 text-sm text-white border border-white/20 hover:bg-white/15 transition"
            >
              <LogOut size={16} /> Logout
            </button>
          </div>
        </div>
        {branch && (
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'MTD sales', value: formatInr(Number(branch.monthSales ?? 0)) },
              { label: 'Bills', value: Number(branch.monthBillCount ?? 0) },
              { label: 'Stock units', value: Number(stock.totalQty ?? 0) },
              { label: 'Team', value: ((branch.staff as unknown[]) ?? []).length },
            ].map((k) => (
              <div key={k.label} className="rounded-xl bg-white/10 px-3 py-2 text-center">
                <p className="text-2xs text-emerald-100/70 uppercase tracking-wide">{k.label}</p>
                <p className="font-semibold tabular-nums">{k.value}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <nav className="flex gap-1 overflow-x-auto pb-1 mb-5 border-b border-stone-200 scrollbar-none">
        {desktopTabs.map((tab) => {
          const active = tab.match(pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                'shrink-0 rounded-t-lg px-4 py-2.5 text-sm font-medium transition border-b-2 -mb-px',
                active
                  ? 'border-emerald-700 text-emerald-900 bg-emerald-50/80'
                  : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-stone-50',
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {children}
    </div>
  );
}
