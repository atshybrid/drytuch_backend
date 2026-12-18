'use client';

import { useSyncExternalStore } from 'react';
import { TenantLoginGate } from '@/components/auth/tenant-login-gate';
import { TenantProductLogin } from '@/components/auth/tenant-product-login';
import { ManufacturingMobileLogin } from '@/components/auth/manufacturing-mobile-login';
import { MANUFACTURING_UI_HOST } from '@/lib/api/config';
import { useManufacturingLoginBrand } from '@/features/manufacturing/use-manufacturing-login-brand';

function showManufacturingDemoLogins(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1') return true;
  if (h === MANUFACTURING_UI_HOST) return false;
  if (process.env.NEXT_PUBLIC_SHOW_MFG_DEMO_LOGINS === 'true') return true;
  return false;
}

function useShowManufacturingDemoLogins() {
  return useSyncExternalStore(
    () => () => {},
    showManufacturingDemoLogins,
    () => false,
  );
}

const DEMO_LOGINS = [
  { role: 'Owner (HQ — all units)', mobile: '9876543210', mpin: '3210' },
  { role: 'TS unit admin', mobile: '9876543221', mpin: '3221' },
  { role: 'KA unit admin', mobile: '9876543222', mpin: '3222' },
  { role: 'Branch manager (pride)', mobile: '9876543299', mpin: '3299' },
  { role: 'Procurement (L1)', mobile: '9876543211', mpin: '3211' },
  { role: 'Plant Mgr (L2)', mobile: '9876543212', mpin: '3212' },
  { role: 'Store Keeper', mobile: '9876543213', mpin: '3213' },
  { role: 'QC Inspector', mobile: '9876543214', mpin: '3214' },
  { role: 'Accounts', mobile: '9876543215', mpin: '3215' },
  { role: 'Sales exec', mobile: '9876543216', mpin: '3216' },
];

export default function ManufacturingLoginPage() {
  const showDemoLogins = useShowManufacturingDemoLogins();
  const { brand, ready, whiteLabelErp } = useManufacturingLoginBrand();
  const variant = whiteLabelErp ? 'erp-light' : 'dark';
  const loginProps = {
    propertyName: brand.displayName,
    accent: brand.accent,
    logoUrl: brand.logoUrl,
    tagline: brand.tagline,
    loginBackgroundUrl: brand.loginBackgroundUrl,
    loginBackgroundFade: brand.loginBackgroundFade,
    variant,
  } as const;

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-white text-sm text-stone-600">
        Loading sign-in…
      </div>
    );
  }

  return (
    <TenantLoginGate product="manufacturing">
      <div className="lg:hidden">
        <ManufacturingMobileLogin {...loginProps} />
      </div>
      <div className="hidden lg:block">
        <TenantProductLogin product="manufacturing" {...loginProps} />
        {showDemoLogins ? (
          <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md rounded-2xl border border-emerald-500/30 bg-emerald-950/90 p-4 text-emerald-50 shadow-xl backdrop-blur-md md:left-auto md:right-6 md:max-w-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-1">Demo logins</p>
            <p className="text-2xs text-emerald-100/70 mb-2">
              Branch staff use their HRM mobile + MPIN (owner provisions in HRM → employee → invite login).
              Demo numbers below work only after seed scripts on that server.
            </p>
            <ul className="space-y-1 text-xs">
              {DEMO_LOGINS.map((d) => (
                <li key={d.mobile} className="flex justify-between gap-2">
                  <span className="text-emerald-100/90">{d.role}</span>
                  <span className="font-mono text-emerald-200">
                    {d.mobile} / {d.mpin}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </TenantLoginGate>
  );
}
