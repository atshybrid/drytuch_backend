import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';

export type TradeDepotDeskContext = {
  employee: {
    id: string;
    fullName: string;
    employeeCode: string;
    legalEntityId?: string | null;
    legalEntityName?: string | null;
  };
  warehouse: { id: string; name: string; code: string };
  legalEntity: { id: string; legalName: string; isPrimary: boolean } | null;
  retailBranches: Array<{ id: string; code: string; name: string }>;
  summary: {
    skuWithStock: number;
    pendingBranchStockRequests: number;
    openTransfers: number;
    openInterCompanyOrders: number;
    /** Approved outlet requests still waiting on plant dispatch */
    awaitingFactoryRequests?: number;
    /** SKUs in this child company's brand catalog */
    brandSkuCount?: number;
    /** Plant dispatched stock — child should record inward on Purchase */
    incomingToReceive?: number;
  };
};

type State = {
  desk: TradeDepotDeskContext | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const Ctx = createContext<State | null>(null);

export function DepotProvider({ children }: { children: React.ReactNode }) {
  const [desk, setDesk] = useState<TradeDepotDeskContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await manufacturingApi.tradeDepotDeskMe();
      const data = unwrapData<TradeDepotDeskContext>(res.data);
      setDesk(data);
    } catch (e) {
      setDesk(null);
      setError(e instanceof Error ? e.message : 'Could not load depot desk');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ desk, loading, error, refresh }), [desk, loading, error, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTradeDepotDesk() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useTradeDepotDesk must be used within DepotProvider');
  return ctx;
}
