import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';

type AuditorDesk = {
  employee: { id: string; fullName: string; employeeCode: string; roleCode?: string };
  branches: Array<{ id: string; code: string; name: string }>;
  openAudits: number;
  recentVisits: Array<{ id: string; visitedAt: string; branch?: { name: string } }>;
};

type Ctx = {
  desk: AuditorDesk | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const AuditorCtx = createContext<Ctx | null>(null);

export function AuditorProvider({ children }: { children: React.ReactNode }) {
  const [desk, setDesk] = useState<AuditorDesk | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await manufacturingApi.branchAuditorDeskMe();
      setDesk(unwrapData<AuditorDesk>(res.data));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load auditor desk');
      setDesk(null);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ desk, loading, error, refresh }), [desk, loading, error, refresh]);
  return <AuditorCtx.Provider value={value}>{children}</AuditorCtx.Provider>;
}

export function useAuditorDesk() {
  const ctx = useContext(AuditorCtx);
  if (!ctx) throw new Error('useAuditorDesk outside AuditorProvider');
  return ctx;
}
