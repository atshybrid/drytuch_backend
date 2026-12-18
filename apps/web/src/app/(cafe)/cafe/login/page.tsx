'use client';

import { useEffect, useState } from 'react';
import { TenantLoginGate } from '@/components/auth/tenant-login-gate';
import { TenantProductLogin } from '@/components/auth/tenant-product-login';
import { hydrateCafeLoginScope, type CafeLoginBrand } from '@/lib/cafe-login-scope';

export default function CafeLoginPage() {
  const [brand, setBrand] = useState<CafeLoginBrand | null>(null);

  useEffect(() => {
    void hydrateCafeLoginScope().then(setBrand);
  }, []);

  return (
    <TenantLoginGate product="cafe">
      <TenantProductLogin
        product="cafe"
        propertyName={brand?.cafeName}
        accent={brand?.accent}
        logoUrl={brand?.logoUrl}
        tagline={brand?.tagline ?? undefined}
      />
    </TenantLoginGate>
  );
}
