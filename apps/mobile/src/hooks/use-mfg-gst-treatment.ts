import { useCallback, useEffect, useState } from 'react';
import { manufacturingApi } from '../lib/api';
import { parseDefaultGstTreatment, type MfgGstTreatment } from '../lib/mfg-gst-treatment';
import { unwrapData } from '../lib/unwrap';

let cached: MfgGstTreatment | null = null;

export function invalidateMfgGstTreatmentCache() {
  cached = null;
}

export function useMfgGstTreatment() {
  const [gstTreatment, setGstTreatment] = useState<MfgGstTreatment>(cached ?? 'INCLUSIVE');
  const [loading, setLoading] = useState(cached == null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.settings();
      const data = unwrapData<{ settings?: Record<string, unknown> }>(res.data);
      const t = parseDefaultGstTreatment(data.settings);
      cached = t;
      setGstTreatment(t);
    } catch {
      if (cached == null) setGstTreatment('INCLUSIVE');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (cached != null) return;
    void load();
  }, [load]);

  const refresh = useCallback(async () => {
    invalidateMfgGstTreatmentCache();
    await load();
  }, [load]);

  return { gstTreatment, loading, refresh };
}
