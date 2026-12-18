'use client';

import { TenantLoginGate } from '@/components/auth/tenant-login-gate';
import { TenantProductLogin } from '@/components/auth/tenant-product-login';

export default function SalonLoginPage() {
  return (
    <TenantLoginGate product="salon">
      <TenantProductLogin product="salon" />
    </TenantLoginGate>
  );
}
