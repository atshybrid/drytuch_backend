import { useCallback, useEffect, useState } from 'react';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';

export type FilterChip = { value: string; label: string };

export function useHrPeopleFilterOptions() {
  const [companies, setCompanies] = useState<FilterChip[]>([]);
  const [branches, setBranches] = useState<FilterChip[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [entRes, brRes] = await Promise.all([
        manufacturingApi.listLegalEntities?.().catch(() => null),
        manufacturingApi.retailBranches('ACTIVE').catch(() => manufacturingApi.myRetailBranches()),
      ]);
      const entRaw = entRes?.data != null ? unwrapData<{ entities?: unknown[]; legalEntities?: unknown[] }>(entRes.data) : null;
      const entList = (entRaw?.entities ?? entRaw?.legalEntities ?? []) as Array<Record<string, unknown>>;
      setCompanies(
        entList.map((e) => ({
          value: String(e.id),
          label: String(e.legalName ?? e.tradeName ?? e.code ?? 'Company'),
        })),
      );
      const brList =
        unwrapData<{ branches?: Array<Record<string, unknown>> }>(brRes?.data)?.branches ?? [];
      setBranches(
        brList.map((b) => ({
          value: String(b.id),
          label: String(b.name ?? b.code ?? 'Outlet'),
        })),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { companies, branches, loading, refresh };
}
