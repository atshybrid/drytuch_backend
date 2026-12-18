import React, { createContext, useContext, useEffect } from 'react';
import { useOwnerInbox, type OwnerInboxItem } from '../hooks/use-owner-inbox';

type OwnerInboxContextValue = {
  items: OwnerInboxItem[];
  totalPending: number;
  loading: boolean;
  refresh: () => Promise<void>;
};

const OwnerInboxContext = createContext<OwnerInboxContextValue | null>(null);

export function OwnerInboxProvider({
  branchId,
  children,
}: {
  branchId?: string;
  children: React.ReactNode;
}) {
  const inbox = useOwnerInbox(branchId);
  useEffect(() => {
    if (!branchId) return;
    void inbox.refresh();
    const id = setInterval(() => void inbox.refresh(), 45_000);
    return () => clearInterval(id);
  }, [branchId, inbox.refresh]);

  return <OwnerInboxContext.Provider value={inbox}>{children}</OwnerInboxContext.Provider>;
}

export function useOwnerInboxContext(): OwnerInboxContextValue {
  const ctx = useContext(OwnerInboxContext);
  if (!ctx) {
    throw new Error('useOwnerInboxContext requires OwnerInboxProvider');
  }
  return ctx;
}

export function useOwnerInboxContextOptional(): OwnerInboxContextValue | null {
  return useContext(OwnerInboxContext);
}
