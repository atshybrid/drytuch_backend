import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AuthenticatedUser } from '@gumasta/types';
import { LoginResult, ApiError } from '@gumasta/mobile-api';
import {
  manufacturingApi,
  onTokensRefreshed,
  onUnauthorized,
  platformApi,
  storage,
} from './api';
import { getStoreAdminApi, persistStoreSlug, clearPersistedStoreSlug } from './store-admin-client';
import { AppMode, DEMO_ACCOUNTS, getAppMode } from './industry';
import { colors, themeForIndustry } from '../theme';
import { ThemeProvider } from '../theme/ThemeContext';
import { PaperProvider } from 'react-native-paper';
import { PaperMaterialIcon } from '../components/paper-material-icon';
import { paperThemeFromApp } from '../theme/paper-theme';
import { unwrapData } from './unwrap';
import {
  clearBiometricRefreshToken,
  getBiometricRefreshToken,
  isBiometricEnabled,
  saveBiometricRefreshToken,
  setBiometricEnabled,
} from '../auth/auth-device-storage';
import { clearCachedLanguage, isAppLanguage, setCachedLanguage } from './language-storage';
import { promptBiometric } from '../auth/biometric';
import { API_BASE_URL } from '../config';

type AuthState = {
  user: AuthenticatedUser | null;
  appMode: AppMode;
  isLoading: boolean;
  /** Session saved; waiting for splash then biometric unlock */
  pendingBiometricUnlock: boolean;
  isAuthenticated: boolean;
  loginMobile: (
    mobile: string,
    mpin: string,
    scope?: { industryCode?: string; tenantId?: string },
  ) => Promise<void>;
  loginWithBiometric: () => Promise<boolean>;
  enableBiometricLogin: () => Promise<boolean>;
  loginPlatform: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  /** Call after splash video — not during bootstrap (avoids lock over splash). */
  unlockSessionWithBiometric: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

async function persistLogin(result: LoginResult) {
  await storage.setAccessToken(result.tokens.accessToken);
  await storage.setRefreshToken(result.tokens.refreshToken);
}

async function refreshSessionFromToken(refreshToken: string) {
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok) throw new ApiError('Session expired. Sign in with MPIN.', response.status);
  const json = (await response.json()) as {
    data?: { accessToken: string; refreshToken: string };
    accessToken?: string;
    refreshToken?: string;
  };
  const tokens = json.data ?? json;
  if (!tokens.accessToken || !tokens.refreshToken) {
    throw new ApiError('Session expired. Sign in with MPIN.', 401);
  }
  await storage.setAccessToken(tokens.accessToken);
  await storage.setRefreshToken(tokens.refreshToken);
}

async function syncBiometricVault() {
  try {
    if (!(await isBiometricEnabled())) return;
    const refreshToken = await storage.getRefreshToken();
    if (refreshToken) await saveBiometricRefreshToken(refreshToken);
  } catch {
    await setBiometricEnabled(false);
    await clearBiometricRefreshToken();
  }
}

type StorefrontUser = AuthenticatedUser & {
  storeSlug?: string | null;
  customDomain?: string | null;
  storeName?: string | null;
};

async function applyStorefrontSlugFromUser(user: StorefrontUser | undefined) {
  const slug = user?.storeSlug?.trim();
  if (slug) await persistStoreSlug(slug);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingBiometricUnlock, setPendingBiometricUnlock] = useState(false);

  const appMode = useMemo(() => getAppMode(user), [user]);
  const theme = useMemo(() => {
    if (!user) return colors.gumasta;
    if (appMode === 'manufacturing') return themeForIndustry('MANUFACTURING');
    if (appMode === 'cafe') return themeForIndustry('CAFE_OFFICE');
    return themeForIndustry(user?.industry?.code ?? (appMode === 'platform' ? 'PLATFORM' : null));
  }, [user, appMode]);

  const paperTheme = useMemo(() => paperThemeFromApp(theme), [theme]);

  const refreshProfile = useCallback(async () => {
    const res = await platformApi.profile();
    const profile = unwrapData<StorefrontUser>(res.data);
    await applyStorefrontSlugFromUser(profile);
    setUser(profile);
    if (isAppLanguage(profile.preferredLanguage)) {
      await setCachedLanguage(profile.preferredLanguage);
    }
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const token = await storage.getAccessToken();
      if (!token) return;
      if (await isBiometricEnabled()) {
        setPendingBiometricUnlock(true);
        return;
      }
      await refreshProfile();
    } catch {
      await storage.clear();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [refreshProfile]);

  const unlockSessionWithBiometric = useCallback(async () => {
    try {
      const { success } = await promptBiometric('Unlock Gumasta ERP');
      if (!success) {
        await storage.clear();
        setUser(null);
        return;
      }
      await refreshProfile();
    } catch {
      await storage.clear();
      setUser(null);
    } finally {
      setPendingBiometricUnlock(false);
    }
  }, [refreshProfile]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const unsubscribe = onUnauthorized(() => setUser(null));
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onTokensRefreshed(() => {
      void refreshProfile();
    });
    return () => {
      unsubscribe();
    };
  }, [refreshProfile]);

  const finalizeEcommerceSession = useCallback(
    async (platUser: StorefrontUser, mobile: string, mpin: string) => {
      const slug = platUser.storeSlug?.trim();
      if (!slug) {
        throw new ApiError('This tenant has no online store slug', 400);
      }
      await persistStoreSlug(slug);
      if (platUser.tenantId) {
        await storage.setSelectedTenantId(platUser.tenantId);
      }
      const admin = await getStoreAdminApi();
      const res = await admin.login({ mobile, mpin });
      const data = unwrapData<{ token: string; refreshToken: string }>(res.data ?? res);
      if (!data.token || !data.refreshToken) {
        throw new ApiError('Store login failed', 401);
      }
      await storage.setAccessToken(data.token);
      await storage.setRefreshToken(data.refreshToken);
      setUser({
        ...platUser,
        industry: platUser.industry ?? { id: '', code: 'ECOMMERCE', name: 'Ecommerce' },
      });
      await syncBiometricVault();
    },
    [],
  );

  const loginMobile = useCallback(async (
    mobile: string,
    mpin: string,
    scope?: { industryCode?: string; tenantId?: string },
  ) => {
    const demo = DEMO_ACCOUNTS.find((a) => a.mobile === mobile);
    const industryCode = scope?.industryCode ?? demo?.industryCode;
    const tenantId = scope?.tenantId;
    if (industryCode === 'ECOMMERCE' || demo?.mode === 'store') {
      const plat = await platformApi.loginMobile({
        mobile,
        mpin,
        industryCode: 'ECOMMERCE',
        ...(tenantId ? { tenantId } : {}),
      });
      const result = unwrapData<LoginResult>(plat.data ?? plat);
      await finalizeEcommerceSession(result.user as StorefrontUser, mobile, mpin);
      return;
    }

    const completePlatformLogin = async () => {
      const res = await platformApi.loginMobile({
        mobile,
        mpin,
        ...(industryCode ? { industryCode } : {}),
        ...(tenantId ? { tenantId } : {}),
      });
      const result = unwrapData<LoginResult>(res.data ?? res);
      if (result.user.industry?.code === 'ECOMMERCE') {
        await finalizeEcommerceSession(result.user as StorefrontUser, mobile, mpin);
        return;
      }
      await persistLogin(result);
      if (result.user.tenantId) {
        await storage.setSelectedTenantId(result.user.tenantId);
      }
      setUser(result.user);
      await syncBiometricVault();
    };

    const completeManufacturingLogin = async () => {
      if (!tenantId) {
        const check = await platformApi.checkMobile(mobile);
        const data = unwrapData<{ accounts?: { tenantId: string | null; industryCode: string }[] }>(
          check.data,
        );
        const mfgTenants = new Set(
          (data.accounts ?? [])
            .filter((a) => a.industryCode === 'MANUFACTURING' && a.tenantId)
            .map((a) => a.tenantId as string),
        );
        if (mfgTenants.size > 1) {
          throw new ApiError(
            'This number is on more than one company. Choose your business, then enter MPIN.',
            409,
          );
        }
      }
      const mfgTry = await manufacturingApi.login(
        mobile,
        mpin,
        tenantId ? { tenantId } : undefined,
      );
      const raw = unwrapData<{
        accessToken?: string;
        token?: string;
        refreshToken?: string;
        user?: AuthenticatedUser;
      }>(mfgTry);
      const access = raw.accessToken ?? raw.token;
      if (!access || !raw.refreshToken) {
        throw new ApiError('Manufacturing login failed', 401);
      }
      await storage.setAccessToken(access);
      await storage.setRefreshToken(raw.refreshToken);
      const resolvedTenant = raw.user?.tenantId ?? tenantId ?? null;
      if (resolvedTenant) {
        await storage.setSelectedTenantId(resolvedTenant);
      }
      if (raw.user) {
        setUser({
          ...raw.user,
          industry: raw.user.industry ?? { id: '', code: 'MANUFACTURING', name: 'Manufacturing' },
        });
      } else {
        await refreshProfile();
      }
      await syncBiometricVault();
    };

    if (industryCode === 'MANUFACTURING' || demo?.mode === 'manufacturing') {
      await completeManufacturingLogin();
      return;
    }

    let platformError: ApiError | null = null;
    try {
      await completePlatformLogin();
      return;
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) throw e;
      if (e instanceof ApiError && e.status === 401) {
        platformError = e;
      } else if (e instanceof ApiError && e.status === 409) {
        throw new ApiError(
          'This number is used in more than one industry. Go back and choose your business type.',
          409,
        );
      } else {
        throw e;
      }
    }

    try {
      await completeManufacturingLogin();
    } catch (mfgErr) {
      if (platformError) throw platformError;
      throw mfgErr;
    }
  }, [refreshProfile, finalizeEcommerceSession]);

  const loginWithBiometric = useCallback(async () => {
    const refreshToken = await getBiometricRefreshToken();
    if (!refreshToken) return false;
    await refreshSessionFromToken(refreshToken);
    const rotated = await storage.getRefreshToken();
    if (rotated) {
      try {
        await saveBiometricRefreshToken(rotated);
      } catch {
        /* keep MPIN session; vault sync is best-effort */
      }
    }
    await refreshProfile();
    return true;
  }, [refreshProfile]);

  const enableBiometricLogin = useCallback(async () => {
    const { success } = await promptBiometric('Enable biometric login');
    if (!success) return false;
    const refreshToken = await storage.getRefreshToken();
    if (!refreshToken) return false;
    try {
      await saveBiometricRefreshToken(refreshToken);
      return true;
    } catch {
      return false;
    }
  }, []);

  const loginPlatform = useCallback(async (email: string, password: string) => {
    const res = await platformApi.login({ email, password });
    const result = unwrapData<LoginResult>(res.data);
    await persistLogin(result);
    setUser(result.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      const refreshToken = await storage.getRefreshToken();
      if (refreshToken) await platformApi.logout(refreshToken);
    } catch {
      // ignore
    } finally {
      await storage.clear();
      await clearPersistedStoreSlug();
      await clearBiometricRefreshToken();
      await clearCachedLanguage();
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      appMode,
      isLoading,
      pendingBiometricUnlock,
      isAuthenticated: !!user,
      loginMobile,
      loginWithBiometric,
      enableBiometricLogin,
      loginPlatform,
      logout,
      refreshProfile,
      unlockSessionWithBiometric,
    }),
    [
      user,
      appMode,
      isLoading,
      pendingBiometricUnlock,
      loginMobile,
      loginWithBiometric,
      enableBiometricLogin,
      loginPlatform,
      logout,
      refreshProfile,
      unlockSessionWithBiometric,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <PaperProvider
          theme={paperTheme}
          settings={{
            icon: (props) => <PaperMaterialIcon {...props} />,
          }}
        >
          {children}
        </PaperProvider>
      </ThemeProvider>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export { ApiError };
