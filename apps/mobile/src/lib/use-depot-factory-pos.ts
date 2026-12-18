import { useCallback, useEffect, useMemo, useState } from 'react';
import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';
import {
  type DepotFactoryPoRow,
  poInwardProgress,
  transferReadyForInward,
} from './depot-child-flow';

export function useDepotFactoryPos() {
  const [orders, setOrders] = useState<DepotFactoryPoRow[]>([]);
  const [receivedPayable, setReceivedPayable] = useState(0);
  const [onOrderValue, setOnOrderValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await manufacturingApi.tradeDepotDeskPurchasePayables();
      const pay = unwrapData<{
        orders?: DepotFactoryPoRow[];
        receivedPayable?: number;
        onOrderValue?: number;
      }>(res.data);
      setOrders(pay.orders ?? []);
      setReceivedPayable(Number(pay.receivedPayable ?? 0));
      setOnOrderValue(Number(pay.onOrderValue ?? 0));
    } catch (e) {
      setOrders([]);
      setError(e instanceof Error ? e.message : 'Could not load factory POs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    let needsInward = 0;
    let waitingTransfer = 0;
    let waitingPlant = 0;
    for (const po of orders) {
      const p = poInwardProgress(po);
      if (p.needsInward) needsInward += 1;
      else if (p.billed > 0 && !p.readyInward) waitingTransfer += 1;
      else if (!p.billed && p.ordered > 0) waitingPlant += 1;
    }
    return {
      open: orders.length,
      needsInward,
      waitingTransfer,
      waitingPlant,
      readyToInward: orders.filter((po) => poInwardProgress(po).needsInward),
    };
  }, [orders]);

  return {
    orders,
    receivedPayable,
    onOrderValue,
    loading,
    error,
    refresh: load,
    stats,
    transferReadyForInward,
  };
}
