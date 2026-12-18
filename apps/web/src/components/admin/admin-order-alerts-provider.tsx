'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useAdminOrderAlerts } from '@/hooks/use-admin-order-alerts';

type AdminOrderAlertsContextValue = ReturnType<typeof useAdminOrderAlerts>;

const AdminOrderAlertsContext = createContext<AdminOrderAlertsContextValue | null>(null);

export function AdminOrderAlertsProvider({ children }: { children: ReactNode }) {
  const value = useAdminOrderAlerts();
  return (
    <AdminOrderAlertsContext.Provider value={value}>{children}</AdminOrderAlertsContext.Provider>
  );
}

export function useAdminOrderAlertsContext() {
  const ctx = useContext(AdminOrderAlertsContext);
  if (!ctx) {
    throw new Error('useAdminOrderAlertsContext must be used within AdminOrderAlertsProvider');
  }
  return ctx;
}
