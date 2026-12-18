'use client';

import { SuspenseBoundary } from '@/components/suspense-boundary';
import { TenantLoginGate } from '@/components/auth/tenant-login-gate';
import { AdminMobileLogin } from '@/components/admin/admin-mobile-login';

export default function AdminLoginPage() {
  return (
    <TenantLoginGate product="admin">
      <SuspenseBoundary
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#FAF9F6] text-[#6B6459]">
            Loading…
          </div>
        }
      >
        <AdminMobileLogin />
      </SuspenseBoundary>
    </TenantLoginGate>
  );
}
