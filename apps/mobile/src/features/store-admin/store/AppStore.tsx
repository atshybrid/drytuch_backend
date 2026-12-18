import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { CATALOG, Order, Product, sampleOrders } from '../data/sample';
import { useStoreTheme } from '../theme/ThemeProvider';
import { storeApi, USE_SAMPLE } from '../api/client';
import { Account, can as canRole, DEMO_ACCOUNTS, Permission, Role, roleFromUser } from '../lib/roles';
import { mapApiOrders, mapApiProducts } from '../lib/map-api';
import { useAuth } from '../../../lib/auth-context';

export type { Role } from '../lib/roles';
type Toast = { id: number; text: string } | null;

export type StoreDashboardStats = {
  todayRevenue: number;
  monthRevenue: number;
  todayOrders: number;
  totalOrders: number;
  productCount: number;
};

export type DeskQueueCounts = Partial<Record<'unpaid' | 'pack' | 'ready' | 'transit', number>>;

export type DelhiveryShipBody = {
  pickupLocationId?: string;
  weightKg?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  shippingMode?: 'Surface' | 'Express';
};

type Store = {
  signedIn: boolean;
  role: Role;
  account: Account;
  signOut: () => void;
  locked: boolean;
  lock: () => void;
  unlock: () => void;
  updateAccount: (patch: Partial<Account>) => void;
  can: (p: Permission) => boolean;
  team: Account[];
  addMember: (a: Account) => void;
  products: Product[];
  orders: Order[];
  dashboardStats: StoreDashboardStats | null;
  deskQueueCounts: DeskQueueCounts | null;
  toggleProduct: (id: string) => void;
  updateOrder: (id: string, patch: Partial<Order>) => void;
  fulfill: (id: string, body: DelhiveryShipBody) => Promise<{ awb: string; pickupRequested?: boolean }>;
  shipDelhivery: (id: string, body: DelhiveryShipBody) => Promise<string>;
  requestDelhiveryPickup: (id: string) => Promise<void>;
  collectCod: (id: string) => Promise<void>;
  refund: (id: string) => Promise<void>;
  cancelOrder: (id: string) => Promise<void>;
  toast: Toast;
  showToast: (t: string) => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

function accountFromAuth(user: NonNullable<ReturnType<typeof useAuth>['user']>): Account {
  const role = roleFromUser(user);
  const mobile = (user as { mobile?: string }).mobile?.replace(/\D/g, '').slice(-10) ?? '';
  return {
    mobile,
    name: user.fullName || user.firstName || 'User',
    role,
    hasMpin: true,
  };
}

export function StoreAdminProvider({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { store } = useStoreTheme();
  const signedIn = !!user;
  const [account, setAccount] = useState<Account>(() =>
    user ? accountFromAuth(user) : DEMO_ACCOUNTS[0],
  );
  const [team, setTeam] = useState<Account[]>(DEMO_ACCOUNTS);
  const [products, setProducts] = useState<Product[]>(() => (USE_SAMPLE ? CATALOG[store.key] : []));
  const [orders, setOrders] = useState<Order[]>(() =>
    USE_SAMPLE ? sampleOrders(CATALOG[store.key]) : [],
  );
  const [dashboardStats, setDashboardStats] = useState<StoreDashboardStats | null>(null);
  const [deskQueueCounts, setDeskQueueCounts] = useState<DeskQueueCounts | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [locked, setLocked] = useState(false);
  const role = account.role;
  const hideContact = role === 'packer';

  useEffect(() => {
    if (user) setAccount(accountFromAuth(user));
  }, [user]);

  const awayAt = useRef<number | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') awayAt.current = Date.now();
      if (st === 'active' && awayAt.current && Date.now() - awayAt.current > 60_000 && signedIn) {
        setLocked(true);
      }
      if (st === 'active') awayAt.current = null;
    });
    return () => sub.remove();
  }, [signedIn]);

  useEffect(() => {
    if (!USE_SAMPLE) return;
    setProducts(CATALOG[store.key]);
    setOrders(sampleOrders(CATALOG[store.key]));
  }, [store.key]);

  const showToast = useCallback((text: string) => setToast({ id: Date.now(), text }), []);

  const refresh = useCallback(async () => {
    if (USE_SAMPLE || !signedIn) return;
    const errors: string[] = [];
    if (role !== 'ca') {
      try {
        const oRes = await storeApi.orders();
        const list = oRes.orders ?? (Array.isArray(oRes) ? oRes : []);
        setOrders(mapApiOrders(list, hideContact));
      } catch (e) {
        errors.push(e instanceof Error ? e.message : 'Orders failed');
        if (__DEV__) console.warn('[store-desk] orders refresh failed', e);
      }
    }
    if (canRole(role, 'products') || role === 'packer' || role === 'owner') {
      try {
        const pRes = await storeApi.products();
        const plist = pRes.products ?? (Array.isArray(pRes) ? pRes : []);
        setProducts(mapApiProducts(plist));
      } catch (e) {
        errors.push(e instanceof Error ? e.message : 'Products failed');
        if (__DEV__) console.warn('[store-desk] products refresh failed', e);
      }
    }
    if (errors.length) {
      showToast(errors[0]!.slice(0, 120));
    }
    if (canRole(role, 'revenue')) {
      try {
        const dash = await storeApi.dashboard();
        const st = (dash.stats ?? dash) as Record<string, number>;
        setDashboardStats({
          todayRevenue: Number(st.todayRevenue ?? 0),
          monthRevenue: Number(st.monthRevenue ?? 0),
          todayOrders: Number(st.todayOrders ?? 0),
          totalOrders: Number(st.orders ?? 0),
          productCount: Number(st.products ?? 0),
        });
      } catch (e) {
        if (__DEV__) console.warn('[store-desk] dashboard refresh failed', e);
      }
    }
    if (role !== 'ca') {
      try {
        const snap = await storeApi.deskSnapshot();
        const cards = snap.cards ?? [];
        const counts: DeskQueueCounts = {};
        for (const c of cards) {
          const k = c.key as keyof DeskQueueCounts;
          if (k) counts[k] = c.count;
        }
        setDeskQueueCounts(counts);
        if (snap.stats?.todayRevenue != null && role !== 'packer') {
          setDashboardStats((prev) => ({
            todayRevenue: Number(snap.stats?.todayRevenue ?? prev?.todayRevenue ?? 0),
            monthRevenue: prev?.monthRevenue ?? 0,
            todayOrders: Number(snap.stats?.todayOrders ?? prev?.todayOrders ?? 0),
            totalOrders: prev?.totalOrders ?? 0,
            productCount: prev?.productCount ?? 0,
          }));
        }
      } catch (e) {
        if (__DEV__) console.warn('[store-desk] desk-snapshot failed', e);
      }
    }
  }, [signedIn, role, hideContact, showToast]);

  useEffect(() => {
    if (USE_SAMPLE || !signedIn || role === 'ca') return;
    void refresh();
    const t = setInterval(() => void refresh(), 12000);
    return () => clearInterval(t);
  }, [signedIn, role, refresh]);

  const updateOrder = useCallback(
    (id: string, patch: Partial<Order>) =>
      setOrders((os) => os.map((o) => (o.id === id ? { ...o, ...patch } : o))),
    [],
  );

  const value = useMemo<Store>(
    () => ({
      signedIn,
      role,
      account,
      signOut: () => void logout(),
      locked,
      lock: () => setLocked(true),
      unlock: () => setLocked(false),
      updateAccount: (patch) => {
        setAccount((a) => ({ ...a, ...patch }));
        setTeam((t) => t.map((m) => (m.mobile === account.mobile ? { ...m, ...patch } : m)));
      },
      can: (p) => canRole(role, p),
      team,
      addMember: (a) => setTeam((t) => [...t, a]),
      products,
      orders,
      dashboardStats,
      deskQueueCounts,
      toast,
      showToast,
      updateOrder,
      refresh,
      toggleProduct: async (id) => {
        const p = products.find((x) => x.id === id);
        if (!p) return;
        const next = !p.active;
        setProducts((ps) => ps.map((x) => (x.id === id ? { ...x, active: next } : x)));
        if (!USE_SAMPLE) {
          try {
            await storeApi.updateProduct(id, { active: next });
          } catch {
            setProducts((ps) => ps.map((x) => (x.id === id ? { ...x, active: p.active } : x)));
            showToast('Could not update product');
          }
        }
      },
      fulfill: async (id, body) => {
        if (USE_SAMPLE) {
          await new Promise((r) => setTimeout(r, 1400));
          const awb = `1490 22${Math.floor(10 + Math.random() * 89)} ${Math.floor(1000 + Math.random() * 8999)}`;
          updateOrder(id, { status: 'SHIPPED', awb });
          return { awb, pickupRequested: true };
        }
        const res = await storeApi.fulfill(id, body);
        if (res.awb) updateOrder(id, { status: 'SHIPPED', awb: res.awb });
        await refresh();
        return res;
      },
      shipDelhivery: async (id, body) => {
        if (USE_SAMPLE) {
          await new Promise((r) => setTimeout(r, 900));
          const awb = `1490 22${Math.floor(10 + Math.random() * 89)} ${Math.floor(1000 + Math.random() * 8999)}`;
          updateOrder(id, { status: 'SHIPPED', awb });
          return awb;
        }
        const { awb } = await storeApi.shipDelhivery(id, body);
        if (awb) updateOrder(id, { status: 'SHIPPED', awb });
        await refresh();
        return awb;
      },
      requestDelhiveryPickup: async (id) => {
        if (USE_SAMPLE) {
          await new Promise((r) => setTimeout(r, 600));
          return;
        }
        await storeApi.delhiveryPickupRequest(id);
        await refresh();
      },
      collectCod: async (id) => {
        if (!USE_SAMPLE) await storeApi.collectCod(id);
        updateOrder(id, { paymentStatus: 'PAID' });
      },
      refund: async (id) => {
        if (!USE_SAMPLE) await storeApi.refund(id);
        updateOrder(id, { status: 'CANCELLED', paymentStatus: 'REFUNDED' });
      },
      cancelOrder: async (id) => {
        if (!USE_SAMPLE) await storeApi.setStatus(id, 'CANCELLED');
        updateOrder(id, { status: 'CANCELLED' });
      },
    }),
    [
      signedIn,
      locked,
      role,
      account,
      team,
      products,
      orders,
      dashboardStats,
      deskQueueCounts,
      toast,
      showToast,
      updateOrder,
      refresh,
      logout,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useApp = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside StoreAdminProvider');
  return v;
};

/** Alias for clarity in new code */
export const useStoreAdmin = useApp;
