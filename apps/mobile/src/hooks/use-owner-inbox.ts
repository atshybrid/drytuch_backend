import { useCallback, useState } from 'react';
import type { BranchStackParamList } from '../navigation/types';
import type { MfgIconName } from '../components/mfg-icons';
import { fetchOwnerInboxSnapshot, type OwnerInboxSnapshot } from '../lib/owner-inbox-snapshot';

export type OwnerInboxItem = {
  id: string;
  title: string;
  subtitle: string;
  count: number;
  tone: 'danger' | 'warning' | 'info';
  icon?: MfgIconName;
  route?: keyof BranchStackParamList;
  params?: BranchStackParamList[keyof BranchStackParamList];
  openCounters?: boolean;
};

export function useOwnerInbox(branchId?: string) {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<OwnerInboxItem[]>([]);
  const [totalPending, setTotalPending] = useState(0);
  const [snapshot, setSnapshot] = useState<OwnerInboxSnapshot['counts'] | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchOwnerInboxSnapshot(branchId);
      setItems(data.items);
      setTotalPending(data.totalPending);
      setSnapshot(data.counts);
    } catch {
      setItems([]);
      setTotalPending(0);
      setSnapshot(null);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  return { items, totalPending, loading, refresh, snapshot };
}
