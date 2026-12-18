'use client';

import { useEffect, useState } from 'react';
import {
  getApiUrl,
  hasTenantCustomDomain,
  hydrateManufacturingLoginScope,
  MANUFACTURING_UI_HOST,
  readStoredMfgLoginBrand,
  type MfgLoginBrand,
} from '@/lib/api/config';

export function useManufacturingLoginBrand() {
  const [brand, setBrand] = useState<MfgLoginBrand | null>(() => readStoredMfgLoginBrand());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void hydrateManufacturingLoginScope(getApiUrl()).then((b) => {
      if (!cancelled) {
        setBrand(b);
        setReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const host =
    typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  const whiteLabelErp =
    hasTenantCustomDomain(host) && host !== MANUFACTURING_UI_HOST;

  return {
    brand: brand ?? { displayName: '…', accent: '#2F6B47' },
    ready,
    /** Custom domain manufacturing ERP — light login (not cofoods dark demo). */
    whiteLabelErp,
  };
}
