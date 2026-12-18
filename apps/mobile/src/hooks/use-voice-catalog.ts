import { useEffect, useState } from 'react';
import { loadCatalogCache, syncVoiceCatalog } from '../lib/voice-catalog-cache';
import type { CatalogItem } from '../lib/voice-billing-local';

export function useVoiceCatalog(warehouseId: string | undefined) {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!warehouseId) {
      setCatalog([]);
      setReady(false);
      return;
    }

    let cancelled = false;

    void (async () => {
      const cached = await loadCatalogCache(warehouseId);
      if (!cancelled && cached.length) {
        setCatalog(cached);
        setReady(true);
      }

      const fresh = await syncVoiceCatalog(warehouseId);
      if (!cancelled) {
        setCatalog(fresh);
        setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [warehouseId]);

  return { catalog, ready, labels: catalog.map((c) => c.label) };
}
