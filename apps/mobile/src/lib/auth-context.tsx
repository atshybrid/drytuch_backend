import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { LoginResult } from '@gumasta/mobile-api';
import { AuthenticatedUser } from '@gumasta/types';
import { onUnauthorized, platformApi, storage } from './api';
import { unwrapData } from './unwrap';

type AuthState = {
  user: AuthenticatedUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const res = await platformApi.profile();
    const profile = unwrapData<AuthenticatedUser>(res.data);
    setUser(profile);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const token = await storage.getAccessToken();
      if (!token) return;
      await refreshProfile();
    } catch {
      await storage.clear();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [refreshProfile]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const unsubscribe = onUnauthorized(() => {
      setUser(null);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await platformApi.login({ email, password });
    const result = unwrapData<LoginResult>(res.data);
    await storage.setAccessToken(result.tokens.accessToken);
    await storage.setRefreshToken(result.tokens.refreshToken);
    setUser(result.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      const refreshToken = await storage.getRefreshToken();
      if (refreshToken) {
        await platformApi.logout(refreshToken);
      }
    } catch {
      // ignore — clear local session anyway
    } finally {
      await storage.clear();
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: !!user,
      login,
      logout,
      refreshProfile,
    }),
    [user, isLoading, login, logout, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
