import * as SecureStore from 'expo-secure-store';
import { ApiClient, PlatformApi, SessionStorage } from '@gumasta/mobile-api';
import { API_BASE_URL } from '../config';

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

export function onUnauthorized(listener: AuthListener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function notifyUnauthorized() {
  unauthorizedListeners.forEach((fn) => fn());
}

export const apiClient = new ApiClient({
  baseUrl: API_BASE_URL,
  storage,
  onUnauthorized: notifyUnauthorized,
});

export const platformApi = new PlatformApi(apiClient);
