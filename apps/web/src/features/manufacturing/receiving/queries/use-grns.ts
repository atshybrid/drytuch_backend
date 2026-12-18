'use client';

import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import type { GrnRecord } from '../receiving.types';

export function useGrns() {
  return useQuery({
    queryKey: ['mfg-grns'],
    queryFn: async () => {
      const data = await manufacturingApi.grns();
      return (data.grns ?? []) as GrnRecord[];
    },
    staleTime: 20_000,
  });
}
