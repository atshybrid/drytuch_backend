'use client';

import { TenantLoginGate } from '@/components/auth/tenant-login-gate';
import { ManufacturingMobileLogin } from '@/components/auth/manufacturing-mobile-login';
import { useManufacturingLoginBrand } from '@/features/manufacturing/use-manufacturing-login-brand';

export default function ManufacturingMobileLoginPage() {
  const { brand, ready, whiteLabelErp } = useManufacturingLoginBrand();

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-white text-sm text-stone-600">
        Loading sign-in…
      </div>
    );
  }

  return (
    <TenantLoginGate product="manufacturing">
      <ManufacturingMobileLogin
        propertyName={brand.displayName}
        accent={brand.accent}
        logoUrl={brand.logoUrl}
        tagline={brand.tagline}
        loginBackgroundUrl={brand.loginBackgroundUrl}
        loginBackgroundFade={brand.loginBackgroundFade}
        variant={whiteLabelErp ? 'erp-light' : 'dark'}
      />
    </TenantLoginGate>
  );
}
