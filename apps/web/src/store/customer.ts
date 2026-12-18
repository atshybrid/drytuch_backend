'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useEffect, useState } from 'react';

export type ShopCustomer = {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  avatarUrl: string | null;
  hasPassword?: boolean;
  authProvider?: 'google' | 'password' | 'both';
};

type CustomerState = {
  token: string | null;
  customer: ShopCustomer | null;
  _hasHydrated: boolean;
  setHasHydrated: (v: boolean) => void;
  setSession: (token: string, customer: ShopCustomer) => void;
  logout: () => void;
};

export const useCustomer = create<CustomerState>()(
  persist(
    (set) => ({
      token: null,
      customer: null,
      _hasHydrated: false,
      setHasHydrated: (v) => set({ _hasHydrated: v }),
      setSession: (token, customer) => set({ token, customer }),
      logout: () => set({ token: null, customer: null }),
    }),
    {
      name: 'drytuch_customer',
      partialize: (s) => ({ token: s.token, customer: s.customer }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);

export function useCustomerReady() {
  const hydrated = useCustomer((s) => s._hasHydrated);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (hydrated) setReady(true);
  }, [hydrated]);
  return ready;
}
