import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { platformApi } from './api';
import { unwrapData } from './unwrap';
import {
  DEFAULT_APP_LANGUAGE,
  getCachedLanguage,
  isAppLanguage,
  setCachedLanguage,
  type AppLanguage,
} from './language-storage';
import { useAuth } from './auth-context';

type LanguageState = {
  language: AppLanguage;
  loading: boolean;
  saveLanguage: (lang: AppLanguage) => Promise<void>;
  /** Called from voice billing when speech language is detected — saves only if changed */
  persistLanguageFromVoice: (lang: AppLanguage) => Promise<void>;
};

const LanguageContext = createContext<LanguageState | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, refreshProfile } = useAuth();
  const [language, setLanguage] = useState<AppLanguage>(DEFAULT_APP_LANGUAGE);
  const [loading, setLoading] = useState(true);
  const languageRef = useRef<AppLanguage>(DEFAULT_APP_LANGUAGE);

  const applyLanguage = useCallback(async (lang: AppLanguage) => {
    languageRef.current = lang;
    setLanguage(lang);
    await setCachedLanguage(lang);
  }, []);

  useEffect(() => {
    void (async () => {
      if (!isAuthenticated) {
        setLanguage(DEFAULT_APP_LANGUAGE);
        languageRef.current = DEFAULT_APP_LANGUAGE;
        setLoading(false);
        return;
      }

      setLoading(true);
      const cached = await getCachedLanguage();
      const fromUser = user?.preferredLanguage;
      const resolved =
        (isAppLanguage(fromUser) ? fromUser : null) ??
        cached ??
        DEFAULT_APP_LANGUAGE;

      await applyLanguage(resolved);
      setLoading(false);
    })();
  }, [isAuthenticated, user?.id, user?.preferredLanguage, applyLanguage]);

  const saveLanguage = useCallback(
    async (lang: AppLanguage) => {
      if (languageRef.current === lang) return;
      await applyLanguage(lang);
      try {
        const res = await platformApi.updateMobilePreferences(lang);
        const profile = unwrapData<{ preferredLanguage?: AppLanguage | null }>(res.data);
        if (isAppLanguage(profile.preferredLanguage)) {
          await applyLanguage(profile.preferredLanguage);
        }
        await refreshProfile();
      } catch {
        // Local cache is enough — backend syncs on next profile refresh
      }
    },
    [applyLanguage, refreshProfile],
  );

  const persistLanguageFromVoice = useCallback(
    async (lang: AppLanguage) => {
      if (languageRef.current === lang) return;
      await saveLanguage(lang);
    },
    [saveLanguage],
  );

  const value = useMemo(
    () => ({
      language,
      loading,
      saveLanguage,
      persistLanguageFromVoice,
    }),
    [language, loading, saveLanguage, persistLanguageFromVoice],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useAppLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useAppLanguage must be used within LanguageProvider');
  return ctx;
}
