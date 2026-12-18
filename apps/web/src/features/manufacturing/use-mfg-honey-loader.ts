'use client';

import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';

function usesHoneyMfgLoader(subIndustry?: string | null): boolean {
  const key = (subIndustry?.trim() || 'honey').toLowerCase();
  return key === 'honey';
}

/** Cached tenant sub-industry — honey tenants get Winnie loader. */
export function useMfgHoneyLoaderEnabled() {
  const q = useQuery({
    queryKey: ['mfg', 'branch-config', 'loader'],
    queryFn: () => manufacturingApi.branchConfig(),
    staleTime: 30 * 60_000,
    retry: false,
  });
  const subIndustry = q.data?.branchConfig?.subIndustry;
  return usesHoneyMfgLoader(subIndustry);
}
