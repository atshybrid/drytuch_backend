import { useEffect, useRef } from 'react';
import { cafeApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';
import { speakKitchenNewOrder } from '../lib/cafe-speak';

function toLines(items: Array<{ name?: string; qty?: number }>) {
  return items.map((i) => ({
    itemName: String(i.name ?? 'item').trim(),
    quantity: Number(i.qty ?? 1),
  }));
}

/** Kitchen board: voice-announce new KOTs (token + items) for the chef. */
export function useCafeKitchenOrderVoice(enabled: boolean) {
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
          if (status !== 'PENDING' && status !== 'PRINTED') continue;
          const billedAt = (k.order as { billedAt?: string | null })?.billedAt;
          if (!billedAt) continue;
          const id = String(k.id);
          if (announced.current.has(id)) continue;
          announced.current.add(id);
          const token = String((k.order as { tokenNo?: string })?.tokenNo ?? '').trim();
          const rawItems = k.items ?? k.itemsJson;
          const items = Array.isArray(rawItems)
            ? (rawItems as Array<{ name?: string; qty?: number }>)
            : [];
          void speakKitchenNewOrder(token, toLines(items));
        }
      } catch {
        // ignore
      }
    }

    poll();
    const timer = setInterval(poll, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled]);
}
