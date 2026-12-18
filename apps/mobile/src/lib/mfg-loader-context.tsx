import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { usesHoneyMfgLoader } from '@gumasta/common';
import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';
import { useAuth } from './auth-context';

type Ctx = { honeyLoader: boolean };

const MfgLoaderContext = createContext<Ctx>({ honeyLoader: false });

export function MfgLoaderProvider({ children }: { children: React.ReactNode }) {
  const { appMode } = useAuth();
  const [subIndustry, setSubIndustry] = useState<string | undefined>();

  useEffect(() => {
    if (appMode !== 'manufacturing') return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await manufacturingApi.settings();
        const data = unwrapData<{
          settings?: { branchConfig?: { subIndustry?: string } };
        }>(res.data);
        const sub = data.settings?.branchConfig?.subIndustry;
        if (!cancelled && sub) setSubIndustry(sub);
      } catch {
        /* branch desk may lack manufacture.read — default honey */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [appMode]);

  const honeyLoader = appMode === 'manufacturing' && usesHoneyMfgLoader(subIndustry);

  const value = useMemo(() => ({ honeyLoader }), [honeyLoader]);

  return <MfgLoaderContext.Provider value={value}>{children}</MfgLoaderContext.Provider>;
}

export function useMfgHoneyLoader() {
  return useContext(MfgLoaderContext).honeyLoader;
}
