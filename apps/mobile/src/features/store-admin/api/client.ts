import Constants from 'expo-constants';
import type { ApiResponse } from '@gumasta/types';
import { getStoreAdminApi } from '../../../lib/store-admin-client';
import { unwrapData } from '../../../lib/unwrap';
import type { StoreAdminApi } from '@gumasta/mobile-api';

/** Demo catalog when EXPO_PUBLIC_STORE_SAMPLE=true in dev. */
export const USE_SAMPLE =
  __DEV__ &&
  ((Constants.expoConfig?.extra as { storeSampleData?: boolean } | undefined)?.storeSampleData ===
    true ||
    process.env.EXPO_PUBLIC_STORE_SAMPLE === 'true');

async function getApi(): Promise<StoreAdminApi> {
  return getStoreAdminApi();
}

async function call<T>(run: (a: StoreAdminApi) => Promise<ApiResponse<unknown>>): Promise<T> {
  const res = await run(await getApi());
  return unwrapData<T>(res.data ?? res);
}

export const storeApi = {
  orders: () => call<{ orders?: unknown[] }>((a) => a.orders({ limit: 100 })),
  products: () => call<{ products?: unknown[] }>((a) => a.products({ includeInactive: true })),
  dashboard: () => call<Record<string, unknown>>((a) => a.dashboard()),
  updateProduct: (id: string, body: Record<string, unknown>) =>
    call((a) => a.updateProduct(id, body)),
  setStatus: (id: string, status: string, tracking?: string) =>
    call((a) => a.updateOrderStatus(id, { status, tracking })),
  collectCod: (id: string) => call((a) => a.collectCodBalance(id)),
  refund: (id: string) => call((a) => a.refundOrder(id)),
  shipmentEstimate: (id: string) =>
    call<{
      package?: { weightKg: number; lengthCm: number; widthCm: number; heightCm: number };
      pickupLocations?: Array<{ id: string; name: string; isDefault: boolean }>;
    }>((a) => a.shipmentEstimate(id)),
  shipDelhivery: (
    id: string,
    body: {
      pickupLocationId?: string;
      weightKg?: number;
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
      shippingMode?: 'Surface' | 'Express';
    },
  ) =>
    call<{ waybill?: string }>((a) => a.shipDelhivery(id, body)).then((r) => ({
      awb: r.waybill ?? '',
    })),
  fulfill: (
    id: string,
    body: {
      pickupLocationId?: string;
      weightKg?: number;
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
      shippingMode?: 'Surface' | 'Express';
    },
  ) =>
    call<{ waybill?: string | null; pickupRequested?: boolean }>((a) =>
      a.delhiveryFulfill(id, body),
    ).then((r) => ({ awb: r.waybill ?? '', pickupRequested: r.pickupRequested })),
  delhiveryPickupRequest: (id: string) =>
    call((a) => a.delhiveryPickupRequest(id)),
  settings: () => call<{ settings?: Record<string, unknown> }>((a) => a.settings()),
  saveSettings: (body: Record<string, unknown>) => call((a) => a.updateSettings(body)),
  gstr1: (from: string, to: string) => call<Record<string, unknown>>((a) => a.gstr1(from, to)),
  inviteAccountant: (body: { name: string; mobile: string; email?: string }) =>
    call((a) => a.inviteAccountant(body)),
  categories: () => call<{ categories?: unknown[] }>((a) => a.categories()),
  coupons: () => call<{ coupons?: unknown[] }>((a) => a.coupons()),
  banners: () => call<{ banners?: unknown[] }>((a) => a.banners()),
  suppliers: () => call<{ suppliers?: unknown[] }>((a) => a.suppliers()),
  delhiveryLocations: () => call<{ locations?: unknown[] }>((a) => a.delhiveryLocations()),
  loginMpin: async (mobile: string, mpin: string) => {
    const a = await getApi();
    await a.login({ mobile, mpin });
  },
  setMpin: async (_mpin: string) => {
    throw new Error('Change MPIN from Gumasta account settings on the web or manufacturing profile flow.');
  },
  changeMpin: async (_mobile: string, _mpin: string) => {
    throw new Error('Change MPIN from Gumasta account settings on the web or manufacturing profile flow.');
  },
};

/** Screens import `api` — same as storeApi. */
export const api = storeApi;
