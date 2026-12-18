'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  LayoutDashboard,
  LogOut,
  Settings,
  Grid3X3,
  Users,
  FileText,
  Receipt,
  BarChart3,
  FileSpreadsheet,
  Wallet,
  ExternalLink,
  Plus,
  Menu,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { clearWorkspaceToken, getWorkspaceToken, getWorkspaceSession, workspaceApi } from '@/lib/api/workspace';
import { getPortalLoginUrl } from '@/lib/api/config';
import { logoutToPortal } from '@/lib/portal-routing';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/workspace', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/workspace/units', label: 'Offices', icon: Grid3X3 },
  { href: '/workspace/lessees', label: 'Tenants', icon: Users },
  { href: '/workspace/leases', label: 'Leases', icon: FileText },
  { href: '/workspace/billing', label: 'Billing', icon: Receipt },
  { href: '/workspace/expenses', label: 'Expenses', icon: Wallet },
  { href: '/workspace/landlords', label: 'Landlords', icon: Building2 },
  { href: '/workspace/reports', label: 'Reports', icon: BarChart3 },
  { href: '/workspace/accounting', label: 'GST reports', icon: FileSpreadsheet },
  { href: '/workspace/settings', label: 'Settings', icon: Settings },
];

const MOBILE_PRIMARY_HREFS = [
  '/workspace',
  '/workspace/units',
  '/workspace/billing',
  '/workspace/lessees',
];

export default function WorkspaceAdminChrome({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const isLogin = pathname === '/workspace/login';

  const settingsQ = useQuery({
    queryKey: ['workspace-settings-brand'],
    queryFn: workspaceApi.settings,
    enabled: !isLogin && ready,
    staleTime: 120_000,
  });
  const brandName = String(settingsQ.data?.settings?.propertyName ?? 'DaxinSpace');
  const brandTagline = String(settingsQ.data?.settings?.tagline ?? 'Property admin');
  const publicSlug = String(settingsQ.data?.settings?.slug ?? 'daxinspace');
  const publicRentHref = `/rent/${publicSlug}`;
  const session = getWorkspaceSession();
  const roleCodes = session?.roles?.map((r) => r.code) ?? [];
  const isAccountantOnly =
    roleCodes.includes('ACCOUNTANT') &&
    !roleCodes.includes('TENANT_ADMIN') &&
    !roleCodes.includes('WORKSPACE_MANAGER');
  const navItems = isAccountantOnly
    ? NAV.filter((n) => n.href === '/workspace/accounting' || n.href === '/workspace/reports')
    : NAV;

  const mobilePrimary = useMemo(
    () => navItems.filter((n) => MOBILE_PRIMARY_HREFS.includes(n.href)),
    [navItems],
  );
  const mobileMore = useMemo(
    () => navItems.filter((n) => !MOBILE_PRIMARY_HREFS.includes(n.href)),
    [navItems],
  );

  useEffect(() => {
    if (isLogin) {
      setReady(true);
      return;
    }
    if (!getWorkspaceToken()) {
      window.location.href = getPortalLoginUrl('workspace');
      return;
    }
    setReady(true);
  }, [isLogin, router, pathname]);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [moreOpen]);

  if (isLogin) return <>{children}</>;
  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-slate-600">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-900 border-t-transparent" />
          <p className="text-sm">Loading workspace…</p>
        </div>
      </div>
    );
  }

  function logout() {
    logoutToPortal('workspace');
  }

  function navActive(item: { href: string; exact?: boolean }) {
    return item.exact ? pathname === item.href : pathname.startsWith(item.href);
  }

  return (
    <div className="workspace-shell min-h-dvh bg-[#f4f7fb] text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-4">
          <Building2 className="shrink-0 text-blue-900" size={22} />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-blue-950">{brandName}</p>
            <p className="truncate text-2xs text-slate-500">{brandTagline}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {navItems.map((item) => {
            const active = navActive(item);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  active
                    ? 'bg-blue-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                )}
              >
                <Icon size={18} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-slate-100 p-3">
          <Link
            href={publicRentHref}
            target="_blank"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <ExternalLink size={14} className="shrink-0" /> Public listing
          </Link>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut size={16} className="shrink-0" /> Logout
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm pt-safe lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Building2 className="shrink-0 text-blue-900" size={20} />
            <div className="min-w-0">
              <span className="block truncate font-semibold text-blue-950">{brandName}</span>
              <span className="block truncate text-2xs text-slate-500">{brandTagline}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href="/workspace/billing"
              className="inline-flex items-center gap-1 rounded-lg bg-blue-900 px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              <Plus size={14} /> Bill
            </Link>
            <button
              type="button"
              onClick={logout}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Logout"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      <div className="lg:pl-56">
        <div className="hidden border-b border-slate-200 bg-white/80 px-6 py-2 lg:block">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-2">
            <Link
              href="/workspace/units"
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              + Unit
            </Link>
            <Link
              href="/workspace/leases"
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              + Lease
            </Link>
            <Link
              href="/workspace/billing"
              className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Generate bills
            </Link>
            <Link
              href={publicRentHref}
              target="_blank"
              className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <ExternalLink size={12} /> Public page
            </Link>
          </div>
        </div>

        <main className="workspace-main mx-auto max-w-6xl px-4 py-5 sm:py-6">{children}</main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/98 backdrop-blur-sm pb-safe lg:hidden"
        aria-label="Main navigation"
      >
        <div className="flex items-stretch justify-around">
          {mobilePrimary.map((item) => {
            const active = navActive(item);
            const Icon = item.icon;
            const shortLabel =
              item.href === '/workspace' ? 'Home' : item.label.split(' ')[0];
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2.5 text-3xs font-semibold transition',
                  active ? 'text-blue-900' : 'text-slate-500',
                )}
              >
                <Icon size={20} className={cn(active && 'text-blue-900')} />
                <span className="truncate max-w-full">{shortLabel}</span>
              </Link>
            );
          })}
          {mobileMore.length > 0 ? (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={cn(
                'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2.5 text-3xs font-semibold transition',
                moreOpen || mobileMore.some((i) => navActive(i))
                  ? 'text-blue-900'
                  : 'text-slate-500',
              )}
              aria-expanded={moreOpen}
            >
              <Menu size={20} />
              <span>More</span>
            </button>
          ) : null}
        </div>
      </nav>

      {moreOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white shadow-2xl ring-1 ring-slate-200 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <p className="font-semibold text-slate-900">Menu</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 p-4">
              {mobileMore.map((item) => {
                const active = navActive(item);
                const Icon = item.icon;
                const label =
                  item.href === '/workspace/accounting' ? 'GST' : item.label.split(' ')[0];
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-center text-xs font-medium transition',
                      active
                        ? 'bg-blue-900 text-white'
                        : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-white',
                    )}
                    onClick={() => setMoreOpen(false)}
                  >
                    <Icon size={20} />
                    <span className="leading-tight">{label}</span>
                  </Link>
                );
              })}
              <Link
                href={publicRentHref}
                target="_blank"
                className="flex flex-col items-center gap-1.5 rounded-xl bg-slate-50 px-2 py-3 text-center text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-white"
                onClick={() => setMoreOpen(false)}
              >
                <ExternalLink size={20} />
                <span className="leading-tight">Public</span>
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
