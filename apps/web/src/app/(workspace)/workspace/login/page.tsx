'use client';

import { useQuery } from '@tanstack/react-query';
import { TenantLoginGate } from '@/components/auth/tenant-login-gate';
import { TenantProductLogin } from '@/components/auth/tenant-product-login';
import {
  getApiUrl,
  getStoreDomainHeader,
  getStoreSlug,
  getTenantDisplayName,
} from '@/lib/api/config';

async function fetchWorkspaceBranding() {
  const domain = getStoreDomainHeader();
  const slug = getStoreSlug();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (domain) headers['x-workspace-domain'] = domain;

  const res = await fetch(
    `${getApiUrl()}/api/v1/workspace/public/config?slug=${encodeURIComponent(slug)}`,
    { headers, cache: 'no-store' },
  );
  if (!res.ok) return null;
  const json = (await res.json()) as {
    data?: { propertyName?: string; primaryColor?: string };
    propertyName?: string;
    primaryColor?: string;
  };
  const data = json.data ?? json;
  return {
    propertyName: data.propertyName ?? getTenantDisplayName(),
    primaryColor: data.primaryColor,
  };
}

export default function WorkspaceLoginPage() {
  const { data } = useQuery({
    queryKey: ['workspace-login-branding', typeof window !== 'undefined' ? window.location.hostname : ''],
    queryFn: fetchWorkspaceBranding,
    staleTime: 60_000,
  });

  return (
    <TenantLoginGate product="workspace">
      <TenantProductLogin
        product="workspace"
        propertyName={data?.propertyName}
        accent={data?.primaryColor}
      />
    </TenantLoginGate>
  );
}
