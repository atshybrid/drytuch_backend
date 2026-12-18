'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getManufacturingToken } from '@/lib/api/manufacturing';
import {
  canShowTenantProductLogin,
  getPortalLoginUrl,
  getTenantLoginUrl,
} from '@/lib/api/config';
import { syncMfgPermissionsFromToken } from '@/lib/mfg-permissions';
import { isMobileViewport } from '@/lib/mfg-auth';
import { BranchDeskChrome } from '@/features/manufacturing/branches/branch-desk-chrome';
import { MfgHoneyLoader } from '@/components/manufacturing/mfg-honey-loader';
import { useMfgHoneyLoaderEnabled } from '@/features/manufacturing/use-mfg-honey-loader';

export default function BranchManagerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [authRedirect, setAuthRedirect] = useState<string | null>(null);
  const honeyLoader = useMfgHoneyLoaderEnabled();

  useEffect(() => {
    const token = getManufacturingToken();
    syncMfgPermissionsFromToken(token);
    if (!token) {
      const loginUrl = isMobileViewport()
        ? '/m/manufacturing/login'
        : canShowTenantProductLogin()
          ? getTenantLoginUrl('manufacturing')
          : getPortalLoginUrl('manufacturing');
      setAuthRedirect(loginUrl);
      window.location.replace(loginUrl);
      return;
    }
    setAuthRedirect(null);
    setReady(true);
  }, [pathname]);

  if (!ready) {
    const bootLabel = authRedirect ? 'Redirecting to sign-in…' : 'Loading branch desk…';
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-emerald-950 px-4 text-center text-white">
        {honeyLoader ? (
          <MfgHoneyLoader label={bootLabel} size={180} labelClassName="text-emerald-100/90" />
        ) : (
          <>
            <div
              className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-300 border-t-transparent"
              role="status"
              aria-label="Loading"
            />
            <p className="text-sm text-emerald-100/90">{bootLabel}</p>
          </>
        )}
        {authRedirect ? (
          <Link href={authRedirect} className="text-sm font-semibold text-emerald-200 underline">
            Tap here if not redirected
          </Link>
        ) : null}
      </div>
    );
  }

  return <BranchDeskChrome>{children}</BranchDeskChrome>;
}
