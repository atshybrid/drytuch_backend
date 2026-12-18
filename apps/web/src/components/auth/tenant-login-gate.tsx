'use client';

import { useEffect, useState } from 'react';
import {
  canShowTenantProductLogin,
  getPortalLoginUrl,
  type TenantProduct,
} from '@/lib/api/config';

/** Redirect to Gumasta portal only when this host cannot show product login (e.g. slug subdomain). */
export function TenantLoginGate({
  product,
  children,
}: {
  product: TenantProduct;
  children: React.ReactNode;
}) {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (canShowTenantProductLogin()) {
      setAllowed(true);
      return;
    }
    window.location.href = getPortalLoginUrl(product);
    setAllowed(false);
  }, [product]);

  if (allowed !== true) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#08080a] text-zinc-400">
        Redirecting to Gumasta sign-in…
      </div>
    );
  }

  return <>{children}</>;
}
