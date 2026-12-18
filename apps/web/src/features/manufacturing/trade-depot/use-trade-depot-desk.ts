'use client';

import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { getMfgLegalEntityId, isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';

/** Child-company desk: locked logins use JWT entity; HQ owner uses `?legalEntityId=` from GST companies. */
export function useChildTradeDeskPreviewId(explicitId?: string): string | undefined {
  const searchParams = useSearchParams();
  return useMemo(() => {
    if (isMfgLegalEntityScopeLocked()) {
      return getMfgLegalEntityId();
    }
    const fromUrl = searchParams.get('legalEntityId')?.trim();
    if (fromUrl) return fromUrl;
    if (explicitId?.trim()) return explicitId.trim();
    return undefined;
  }, [searchParams, explicitId]);
}

export function useTradeDepotDesk(explicitLegalEntityId?: string) {
  const previewLegalEntityId = useChildTradeDeskPreviewId(explicitLegalEntityId);
  const scopeLocked = isMfgLegalEntityScopeLocked();
  /** API treats any `?legalEntityId=` as owner preview — child logins must omit it (JWT + employee row). */
  const apiLegalEntityId = scopeLocked ? undefined : previewLegalEntityId;
  const q = useQuery({
    queryKey: ['mfg-trade-depot-desk', scopeLocked ? 'locked' : 'preview', previewLegalEntityId ?? ''],
    queryFn: () => manufacturingApi.tradeDepotDeskMe(apiLegalEntityId),
    enabled: typeof window !== 'undefined',
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  return {
    desk: q.data ?? null,
    loading: q.isLoading || (q.isFetching && !q.data),
    error: q.error instanceof Error ? q.error.message : q.isError ? 'Failed to load desk' : null,
    refresh: () => q.refetch(),
  };
}
