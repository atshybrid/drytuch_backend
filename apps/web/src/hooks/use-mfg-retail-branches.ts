'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import {
  MfgRetailBranchOption,
  normalizeRetailBranches,
} from '@/components/manufacturing/mfg-finance-utils';

async function fetchMfgRetailBranchOptions(): Promise<MfgRetailBranchOption[]> {
  const perms = getMfgPermissions();
  const canListAll =
    mfgCan('manufacture.read', perms) ||
    mfgCan('manufacture.manage', perms) ||
    mfgCan('manufacture.sales.read', perms);

  if (canListAll) {
    try {
      const res = await manufacturingApi.retailBranches('ACTIVE');
      const rows = normalizeRetailBranches(res);
      if (rows.length) return rows;
    } catch {
      /* fall through to my branches */
    }
  }

  const mine = await manufacturingApi.myRetailBranches();
  return normalizeRetailBranches(mine);
}

/** HQ list or branch manager “my outlets” — avoids empty dropdown when user lacks manufacture.read. */
export function useMfgRetailBranchOptions(enabled = true) {
  const q = useQuery({
    queryKey: ['mfg-retail-branch-options'],
    queryFn: fetchMfgRetailBranchOptions,
    enabled,
    staleTime: 60_000,
  });

  const branches = useMemo(() => q.data ?? [], [q.data]);

  return { branches, isLoading: q.isLoading, isError: q.isError, refetch: q.refetch };
}
