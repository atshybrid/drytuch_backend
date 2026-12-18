'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Factory, LogOut, ShieldCheck, ChevronDown } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  clearManufacturingToken,
  getManufacturingToken,
  manufacturingApi,
} from '@/lib/api/manufacturing';
import {
  canShowTenantProductLogin,
  getPortalLoginUrl,
  getTenantLoginUrl,
} from '@/lib/api/config';
import { logoutToPortal } from '@/lib/portal-routing';
import { ChangeMpinSheet } from '@/components/mobile/ChangeMpinSheet';
import { MobileBottomNav } from '@/components/mobile/MobileBottomNav';
import { MobilePwaInstall } from '@/components/mobile/MobilePwaInstall';
import { getMfgMpinMustChange, isMobileViewport } from '@/lib/mfg-auth';
import { getMfgLegalEntityId } from '@/lib/mfg-permissions';
import { cn } from '@/lib/utils';
import { MfgHoneyLoader } from '@/components/manufacturing/mfg-honey-loader';
import { useMfgHoneyLoaderEnabled } from '@/features/manufacturing/use-mfg-honey-loader';
import {
  getMfgPermissions,
  getMfgRoleCodesFromToken,
  syncMfgPermissionsFromToken,
} from '@/lib/mfg-permissions';
import {
  childTradeDeskPath,
  isManufacturingLoginPath,
  manufacturingPostLoginPath,
} from '@/lib/mfg-auth';
import { filterWebNavGroups, isNavActive, mfgNavCollapsedDefaults } from '@/lib/navigation/manufacturing.nav-utils';
import { resolveWebMobilePrimaryNav } from '@/lib/navigation/manufacturing.mobile-nav';
import { resolveMfgNavScope } from '@/lib/navigation/manufacturing.nav-context';
import { MANUFACTURING_WEB_NAV_GROUPS } from '@/lib/navigation/manufacturing.web-nav';
import { BranchDeskChrome } from '@/features/manufacturing/branches/branch-desk-chrome';
import { MfgAgentFab } from '@/features/manufacturing/agent/mfg-agent-fab';
import {
  branchDeskHomePath,
  isBranchDeskAllowedPath,
  isMfgBranchDeskOnly,
} from '@/features/manufacturing/branches/branch-permissions';

const WEB_MORE_HREF = '/manufacturing/more';

export default function ManufacturingAdminChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [authRedirect, setAuthRedirect] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [mpinSheetOpen, setMpinSheetOpen] = useState(false);
  const isLogin = isManufacturingLoginPath(pathname);
  const isPublic = pathname.startsWith('/manufacturing/public/');
  const [perms, setPerms] = useState<string[]>(() => getMfgPermissions());
  const branchDeskOnly = useMemo(() => isMfgBranchDeskOnly(perms), [perms]);
  const primaryNav = useMemo(() => resolveWebMobilePrimaryNav(perms), [perms]);
  const honeyLoader = useMfgHoneyLoaderEnabled();

  const settingsQ = useQuery({
    queryKey: ['mfg-settings'],
    queryFn: manufacturingApi.settings,
    enabled: !isLogin && ready,
    staleTime: 120_000,
  });

  const dashQ = useQuery({
    queryKey: ['mfg-dashboard'],
    queryFn: manufacturingApi.dashboard,
    enabled: !isLogin && ready,
    staleTime: 60_000,
  });

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities-nav'],
    queryFn: manufacturingApi.orgLegalEntities,
    enabled: !isLogin && ready,
    staleTime: 300_000,
  });

  const navScope = useMemo(
    () => resolveMfgNavScope(entitiesQ.data?.legalEntities, pathname),
    [entitiesQ.data?.legalEntities, pathname],
  );

  const sidebarGroups = useMemo(
    () => filterWebNavGroups(MANUFACTURING_WEB_NAV_GROUPS, perms, navScope),
    [perms, navScope],
  );

  useEffect(() => {
    if (!pathname.startsWith('/manufacturing')) return;
    setCollapsed(mfgNavCollapsedDefaults(sidebarGroups, pathname));
  }, [pathname, sidebarGroups]);

  const moreActive = useMemo(() => {
    if (pathname.startsWith(WEB_MORE_HREF)) return true;
    if (!pathname.startsWith('/manufacturing')) return false;
    if (primaryNav.some((item) => isNavActive(pathname, item))) return false;
    const allItems = sidebarGroups.flatMap((group) => group.items);
    return allItems.some((item) => isNavActive(pathname, item));
  }, [pathname, primaryNav, sidebarGroups]);

  const brandName = String(settingsQ.data?.settings?.businessName ?? 'Manufacturing');
  const deskLabel = navScope.childCompanyDesk
    ? `${navScope.legalEntityName ?? 'Child company'} · Trade`
    : 'Manufacturing ERP';
  const stats = dashQ.data?.stats as Record<string, number> | undefined;
  const honeyQcPending = stats?.honeyCansQuarantine ?? 0;
  const rawQcPending = stats?.quarantineLots ?? 0;
  const qcAlertHref =
    honeyQcPending > 0
      ? '/manufacturing/quality'
      : rawQcPending > 0
        ? '/manufacturing/lots'
        : '/manufacturing/quality';
  const qcAlertCount = honeyQcPending + rawQcPending;

  useEffect(() => {
    if (isLogin) {
      const token = getManufacturingToken();
      if (token) {
        syncMfgPermissionsFromToken(token);
        router.replace(
          manufacturingPostLoginPath(getMfgPermissions(), token, getMfgRoleCodesFromToken(token)),
        );
        return;
      }
      setReady(true);
      setAuthRedirect(null);
      return;
    }
    if (isPublic) {
      setReady(true);
      setAuthRedirect(null);
      return;
    }
    const token = getManufacturingToken();
    syncMfgPermissionsFromToken(token);
    setPerms(getMfgPermissions());
    if (!token) {
      const loginUrl = isMobileViewport()
        ? '/m/manufacturing/login'
        : canShowTenantProductLogin()
          ? getTenantLoginUrl('manufacturing')
          : getPortalLoginUrl('manufacturing');
      setAuthRedirect(loginUrl);
      router.replace(loginUrl);
      return;
    }
    setMpinSheetOpen(getMfgMpinMustChange() && isMobileViewport());
    setAuthRedirect(null);
    setReady(true);
  }, [isLogin, isPublic, pathname, router]);

  useEffect(() => {
    if (!ready || isLogin || isPublic) return;
    void qc.invalidateQueries({ queryKey: ['mfg-employees'] });
    void qc.invalidateQueries({ queryKey: ['mfg-trade-depot-desk'] });
  }, [ready, isLogin, isPublic, qc]);

  useEffect(() => {
    if (!ready || isLogin || !branchDeskOnly) return;
    if (!isBranchDeskAllowedPath(pathname)) {
      window.location.replace(branchDeskHomePath());
    }
  }, [ready, isLogin, branchDeskOnly, pathname]);

  useEffect(() => {
    if (!ready || isLogin || branchDeskOnly) return;
    if (!navScope.childCompanyDesk) return;
    if (pathname === '/manufacturing' || pathname === '/manufacturing/') {
      router.replace(childTradeDeskPath(getMfgLegalEntityId()));
    }
  }, [ready, isLogin, branchDeskOnly, navScope.childCompanyDesk, pathname, router]);

  if (isLogin || isPublic) return <>{children}</>;
  if (!ready) {
    const bootLabel = authRedirect ? 'Redirecting to manufacturing sign-in…' : 'Loading manufacturing desk…';
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-stone-50 px-4 text-center text-stone-800">
        {honeyLoader ? (
          <MfgHoneyLoader label={bootLabel} size={180} />
        ) : (
          <>
            <div
              className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent"
              role="status"
              aria-label="Loading"
            />
            <p className="text-sm text-stone-600">{bootLabel}</p>
          </>
        )}
        {authRedirect ? (
          <Link
            href={authRedirect}
            className="text-sm font-semibold text-emerald-800 underline underline-offset-2"
          >
            Tap here if not redirected
          </Link>
        ) : null}
      </div>
    );
  }

  const toggleGroup = (title: string) => {
    setCollapsed((c) => ({ ...c, [title]: !c[title] }));
  };

  if (branchDeskOnly) {
    return <BranchDeskChrome>{children}</BranchDeskChrome>;
  }

  return (
    <div className="min-h-dvh bg-white text-stone-900" data-mfg-desk>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-stone-200 bg-white lg:flex lg:flex-col">
        <div className="border-b border-stone-100 px-4 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <Factory size={18} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-stone-900">{brandName}</p>
              <p className="truncate text-2xs text-stone-500">{deskLabel}</p>
            </div>
          </div>
          {honeyQcPending > 0 ? (
            <Link
              href="/manufacturing/quality"
              className="mt-3 flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900"
            >
              <span>{honeyQcPending} honey can{honeyQcPending === 1 ? '' : 's'} — QC</span>
              <span className="rounded-full bg-emerald-800 px-2 py-0.5 text-white">{honeyQcPending}</span>
            </Link>
          ) : null}
          {rawQcPending > 0 ? (
            <Link
              href="/manufacturing/lots"
              className={cn(
                'flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950',
                honeyQcPending > 0 ? 'mt-2' : 'mt-3',
              )}
            >
              <span>{rawQcPending} raw lot{rawQcPending === 1 ? '' : 's'} — QC</span>
              <span className="rounded-full bg-amber-800 px-2 py-0.5 text-white">{rawQcPending}</span>
            </Link>
          ) : null}
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-3" aria-label="Manufacturing desktop navigation">
          {sidebarGroups.map((group) => {
            const items = group.items;
            if (!items.length) return null;
            const isOpen = !collapsed[group.title];
            return (
              <div key={group.title}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.title)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between px-2 py-1 text-2xs font-bold uppercase tracking-wider text-stone-400 hover:text-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30 rounded-lg"
                >
                  {group.title}
                  <ChevronDown
                    size={14}
                    className={cn('mfg-transition', isOpen ? 'rotate-0' : '-rotate-90')}
                    aria-hidden="true"
                  />
                </button>
                {isOpen ? (
                  <ul className="mt-1 space-y-0.5">
                    {items.map((item) => {
                      const active = isNavActive(pathname, item);
                      const Icon = item.icon;
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium mfg-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40',
                              active
                                ? 'bg-emerald-700 text-white shadow-sm'
                                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900',
                            )}
                          >
                            <Icon size={17} className="shrink-0" aria-hidden="true" />
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-stone-100 p-3">
          <button
            type="button"
            onClick={() => logoutToPortal('manufacturing')}
            className="flex w-full min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm text-stone-600 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/40"
          >
            <LogOut size={16} aria-hidden="true" /> Logout
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur-sm pt-safe lg:hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <Factory size={18} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-stone-900">{brandName}</p>
              <p className="truncate text-2xs text-stone-500">{navScope.childCompanyDesk ? 'Trade desk' : 'ERP'}</p>
            </div>
          </div>
          {qcAlertCount > 0 ? (
            <Link
              href={qcAlertHref}
              className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900 min-h-11 flex items-center"
            >
              QC {qcAlertCount}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => logoutToPortal('manufacturing')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
              aria-label="Logout"
            >
              <LogOut size={18} />
            </button>
          )}
        </div>
      </header>

      <div className="lg:pl-60 min-h-dvh bg-white">
        <main className="workspace-main mx-auto w-full min-w-0 max-w-6xl bg-white px-3 py-4 sm:px-4 sm:py-6 lg:px-6 pb-mobile-cta lg:pb-6">
          <div className="lg:hidden mb-4">
            <MobilePwaInstall appName={brandName} />
          </div>
          {children}
        </main>
      </div>

      <div className="lg:hidden">
        <MobileBottomNav items={primaryNav} moreHref={WEB_MORE_HREF} moreActive={moreActive} />
      </div>

      <MfgAgentFab />

      <ChangeMpinSheet open={mpinSheetOpen} forced onComplete={() => setMpinSheetOpen(false)} />
    </div>
  );
}
