'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Factory } from 'lucide-react';
import { getManufacturingToken, manufacturingApi } from '@/lib/api/manufacturing';
import { canShowTenantProductLogin, getPortalLoginUrl, getTenantLoginUrl } from '@/lib/api/config';
import { logoutToPortal } from '@/lib/portal-routing';
import { getMfgPermissions } from '@/lib/mfg-permissions';
import { getMfgMpinMustChange } from '@/lib/mfg-auth';
import { resolveMobileMoreModules, resolveMobilePrimaryNav } from '@/lib/navigation/manufacturing.mobile-nav';
import { ChangeMpinSheet } from './ChangeMpinSheet';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileHeader } from './MobileHeader';
import { MobilePwaInstall } from './MobilePwaInstall';

type Props = {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  backHref?: string;
  onBack?: () => void;
  headerActions?: ReactNode;
  hideBottomNav?: boolean;
};

export function MobileShell({
  children,
  title,
  subtitle,
  backHref,
  onBack,
  headerActions,
  hideBottomNav,
}: Props) {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [mpinSheetOpen, setMpinSheetOpen] = useState(false);
  const perms = getMfgPermissions();
  const primaryNav = useMemo(() => resolveMobilePrimaryNav(perms), [perms]);
  const moreModules = useMemo(() => resolveMobileMoreModules(primaryNav, perms), [primaryNav, perms]);

  const settingsQ = useQuery({
    queryKey: ['mfg-settings'],
    queryFn: manufacturingApi.settings,
    enabled: ready,
    staleTime: 120_000,
  });

  const brandName = String(settingsQ.data?.settings?.businessName ?? 'Manufacturing');

  useEffect(() => {
    if (!getManufacturingToken()) {
      window.location.replace('/m/manufacturing/login');
      return;
    }
    setMpinSheetOpen(getMfgMpinMustChange());
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-emerald-50/40 text-stone-700">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
      </div>
    );
  }

  const isMorePage = pathname.startsWith('/m/manufacturing/more');
  const showPageHeader = Boolean(title);

  return (
    <div className="min-h-dvh bg-emerald-50/30 text-stone-900">
      {showPageHeader ? (
        <MobileHeader
          title={title!}
          subtitle={subtitle}
          backHref={backHref}
          onBack={onBack}
          actions={headerActions}
        />
      ) : (
        <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur-sm pt-safe">
          <div className="flex min-h-14 items-center justify-between gap-2 px-4 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
                <Factory size={18} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-stone-900">{brandName}</p>
                <p className="truncate text-2xs text-stone-500">Mobile desk</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => logoutToPortal('manufacturing')}
              className="min-h-11 rounded-xl px-3 text-xs font-semibold text-stone-600 hover:bg-stone-100"
            >
              Logout
            </button>
          </div>
        </header>
      )}

      <main className={hideBottomNav ? 'px-4 py-4' : 'workspace-main px-4 py-4 space-y-4'}>
        <MobilePwaInstall appName={brandName} />
        {children}
      </main>

      <ChangeMpinSheet
        open={mpinSheetOpen}
        forced
        onComplete={() => setMpinSheetOpen(false)}
      />

      {!hideBottomNav ? (
        <MobileBottomNav
          items={primaryNav}
          moreActive={isMorePage || moreModules.some((m) => pathname.startsWith(m.href))}
        />
      ) : null}
    </div>
  );
}
