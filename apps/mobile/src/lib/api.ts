import * as SecureStore from 'expo-secure-store';
import {
  ApiClient,
  ErpApi,
  ManufacturingApi,
  CafeApi,
  PlatformApi,
  SalonApi,
  StoreAdminApi,
  WorkspaceApi,
  SessionStorage,
} from '@gumasta/mobile-api';
import { API_BASE_URL, STORE_API_BASE_URL, STORE_SLUG } from '../config';

const KEYS = {
  access: 'gumasta_access_token',
  refresh: 'gumasta_refresh_token',
  tenant: 'gumasta_selected_tenant',
} as const;

export const storage: SessionStorage = {
  getAccessToken: () => SecureStore.getItemAsync(KEYS.access),
  setAccessToken: (token) => SecureStore.setItemAsync(KEYS.access, token),
  getRefreshToken: () => SecureStore.getItemAsync(KEYS.refresh),
  setRefreshToken: (token) => SecureStore.setItemAsync(KEYS.refresh, token),
  clear: async () => {
    await SecureStore.deleteItemAsync(KEYS.access);
    await SecureStore.deleteItemAsync(KEYS.refresh);
    await SecureStore.deleteItemAsync(KEYS.tenant);
  },
  getSelectedTenantId: () => SecureStore.getItemAsync(KEYS.tenant),
  setSelectedTenantId: (tenantId) =>
    tenantId
      ? SecureStore.setItemAsync(KEYS.tenant, tenantId)
      : SecureStore.deleteItemAsync(KEYS.tenant),
};

type AuthListener = () => void;
const unauthorizedListeners = new Set<AuthListener>();
const tokensRefreshedListeners = new Set<AuthListener>();

export function onUnauthorized(listener: AuthListener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

export function onTokensRefreshed(listener: AuthListener) {
  tokensRefreshedListeners.add(listener);
  return () => tokensRefreshedListeners.delete(listener);
}

function notifyUnauthorized() {
  unauthorizedListeners.forEach((fn) => fn());
}

function notifyTokensRefreshed() {
  tokensRefreshedListeners.forEach((fn) => fn());
}

export const apiClient = new ApiClient({
  baseUrl: API_BASE_URL,
  storage,
  onUnauthorized: notifyUnauthorized,
  onTokensRefreshed: notifyTokensRefreshed,
});

export const storeApiClient = new ApiClient({
  baseUrl: STORE_API_BASE_URL,
  refreshUrl: `${API_BASE_URL}/auth/refresh`,
  storage,
  onUnauthorized: notifyUnauthorized,
  onTokensRefreshed: notifyTokensRefreshed,
});

export const platformApi = new PlatformApi(apiClient);
export const erpApi = new ErpApi(apiClient);
export const salonApi = new SalonApi(apiClient);
export const workspaceApi = new WorkspaceApi(apiClient);
export const storeAdminApi = new StoreAdminApi(storeApiClient, STORE_SLUG);
import { createManufacturingApi } from './manufacturing-api-patch';

export const manufacturingApi = createManufacturingApi(apiClient);
export const cafeApi = new CafeApi(apiClient);
