'use client';

import { TenantProductLogin } from '@/components/auth/tenant-product-login';

/** @deprecated Use TenantProductLogin with product="workspace" */
export function WorkspaceLoginForm({
  propertyName,
  accent,
}: {
  propertyName?: string;
  accent?: string;
}) {
  return (
    <TenantProductLogin
      product="workspace"
      propertyName={propertyName}
      accent={accent}
    />
  );
}
