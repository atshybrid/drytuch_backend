import { useEffect, useRef } from 'react';
import { cafeApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';
import { speakOrderReady } from '../lib/cafe-speak';

/** Counter: speak when kitchen marks KOT ready (token number). */
export function useCafeReadyVoice(enabled: boolean) {
  const announced = useRef(new Set<string>());

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    async function poll() {
      if (cancelled) return;
      try {
        const res = await cafeApi.kots();
        const data = unwrapData<{ kots?: Array<Record<string, unknown>> }>(res.data);
        for (const k of data.kots ?? []) {
          const status = String(k.status ?? '');
          if (status !== 'READY') continue;
          const id = String(k.id);
          if (announced.current.has(id)) continue;
          announced.current.add(id);
          const token = String((k.order as { tokenNo?: string })?.tokenNo ?? '').trim();
          void speakOrderReady(token);
        }
      } catch {
        // ignore network blips
      }
    }

    poll();
    const timer = setInterval(poll, 6000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled]);
}
