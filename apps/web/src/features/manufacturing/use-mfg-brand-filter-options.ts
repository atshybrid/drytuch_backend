'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';

export type MfgBrandFilterRef = {
  tenantBrandId?: string | null;
  tenantBrandName?: string | null;
  tenantBrand?: { id: string; name: string } | null;
};

const PLANT_ID = '__plant__';

function brandIdFromRef(ref: MfgBrandFilterRef | null | undefined) {
  return ref?.tenantBrandId ?? ref?.tenantBrand?.id ?? PLANT_ID;
}

function brandLabelFromRef(ref: MfgBrandFilterRef | null | undefined) {
  const id = brandIdFromRef(ref);
  if (id === PLANT_ID) return 'Plant / shared (no brand)';
  return ref?.tenantBrandName?.trim() ?? ref?.tenantBrand?.name?.trim() ?? 'Brand';
}

/** All active tenant brands (child companies) + optional refs from BOMs/lots/FG rows. */
export function useMfgBrandFilterOptions(extraRefs: MfgBrandFilterRef[] = []) {
  const brandsQ = useQuery({
    queryKey: ['mfg-org-brands'],
    queryFn: () => manufacturingApi.orgBrands(),
    staleTime: 60_000,
  });

  const options = useMemo(() => {
    const seen = new Map<string, string>();

    for (const b of brandsQ.data?.brands ?? []) {
      const company = b.legalEntityName?.trim();
      const label =
        company && company.toLowerCase() !== b.name.trim().toLowerCase()
          ? `${b.name} (${company})`
          : b.name;
      if (!seen.has(b.id)) seen.set(b.id, label);
    }

    for (const ref of extraRefs) {
      const id = brandIdFromRef(ref);
      const label = brandLabelFromRef(ref);
      if (!seen.has(id)) seen.set(id, label);
    }

    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [brandsQ.data, extraRefs]);

  return { options, isLoading: brandsQ.isLoading };
}

export { PLANT_ID as MFG_PLANT_BRAND_ID };
