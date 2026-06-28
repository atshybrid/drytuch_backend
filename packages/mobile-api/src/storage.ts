/** Implement in React Native with expo-secure-store or react-native-keychain */
export interface TokenStorage {
  getAccessToken(): Promise<string | null>;
  setAccessToken(token: string): Promise<void>;
  getRefreshToken(): Promise<string | null>;
  setRefreshToken(token: string): Promise<void>;
  clear(): Promise<void>;
}

export interface SessionStorage extends TokenStorage {
  getSelectedTenantId(): Promise<string | null>;
  setSelectedTenantId(tenantId: string | null): Promise<void>;
}
