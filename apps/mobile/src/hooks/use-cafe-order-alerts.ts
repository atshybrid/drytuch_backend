import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { cafeApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';
import { ensureCafeNotificationPermission, notifyCafeOrder } from '../lib/cafe-notifications';
import {
  speakKitchenLateReminder,
  speakKitchenNewOrder,
  speakServerOrderReady,
  speakServerPartialReady,
  speakTokenCall,
} from '../lib/cafe-speak';
import { parseKotItemsFromJson } from '../lib/cafe-kot-items';

type TokenRow = {
  id: string;
  tokenNo?: string | null;
  pickupPhase?: string;
  orderKitchenComplete?: boolean;
  billedAt?: string | null;
  billedByUserId?: string | null;
  readyLines?: Array<{ itemName?: string; quantity?: number }>;
};

type KotRow = {
  id: string;
  status?: string;
  orderId?: string;
  order?: { tokenNo?: string; billedAt?: string | null };
  itemsJson?: unknown;
  items?: unknown;
  createdAt?: string;
};

type Profile = 'kitchen' | 'biller' | 'manager' | 'owner' | 'other';

const SERVER_READY_REMIND_MS = 50_000;
const KITCHEN_LATE_MINUTES = 7;
const KITCHEN_LATE_REMIND_MS = 90_000;
const POLL_MS = 3000;

function readySnapshotKey(lines: Array<{ itemName?: string; quantity?: number }>): string {
  return lines
    .map((l) => `${String(l.itemName ?? '')}:${Number(l.quantity ?? 0)}`)
    .sort()
    .join('|');
}

function kotItemsAllReady(raw: unknown): boolean {
  const items = parseKotItemsFromJson(raw);
  return items.length > 0 && items.every((i) => (i.readyQty ?? 0) >= i.qty);
}

function minutesSinceIso(iso?: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 60000));
}

/** Voice / notify only the employee who billed this token (not all counters). */
function isBillingEmployeeForToken(token: TokenRow, userId?: string): boolean {
  if (!userId) return false;
  const billedBy = token.billedByUserId;
  if (!billedBy) return false;
  return billedBy === userId;
}

/**
 * Polls KOTs + token queue: kitchen (new bill + late reminders),
 * biller who created the bill (short "token N order ready" voice).
 */
export function useCafeOrderAlerts(profile: Profile, enabled: boolean, userId?: string) {
  const announcedKitchen = useRef(new Set<string>());
  const partialSnapshot = useRef(new Map<string, string>());
  const completeLastSpoke = useRef(new Map<string, number>());
  const kitchenLateSpoke = useRef(new Map<string, number>());

  useEffect(() => {
    announcedKitchen.current.clear();
    partialSnapshot.current.clear();
    completeLastSpoke.current.clear();
    kitchenLateSpoke.current.clear();
  }, [userId]);

  useEffect(() => {
    if (!enabled) return;
    void ensureCafeNotificationPermission();
    const sub = AppState.addEventListener('change', (_s: AppStateStatus) => {
      /* keep polling while app process runs */
    });
    return () => sub.remove();
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    async function poll() {
      if (cancelled) return;
      try {
        if (profile === 'kitchen') {
          const res = await cafeApi.kots();
          const data = unwrapData<{ kots?: KotRow[] }>(res.data);
          const now = Date.now();
          const lateByOrder = new Map<string, { token: string; mins: number }>();

          for (const k of data.kots ?? []) {
            const status = String(k.status ?? '');
            if (status === 'SERVED' || status === 'CANCELLED') continue;

            const rawItems = k.items ?? k.itemsJson;
            const billedAt = k.order?.billedAt;
            const token = String(k.order?.tokenNo ?? '').trim();

            if ((status === 'PENDING' || status === 'PRINTED') && billedAt) {
              const id = String(k.id);
              if (!announcedKitchen.current.has(id)) {
                announcedKitchen.current.add(id);
                const items = Array.isArray(rawItems)
                  ? (rawItems as Array<{ name?: string; qty?: number; itemName?: string; quantity?: number }>)
                  : [];
                const lines = items.map((i) => ({
                  itemName: i.name ?? i.itemName,
                  quantity: i.qty ?? i.quantity,
                }));
                const title = token ? `Token ${token} — new order` : 'Master — new order';
                await notifyCafeOrder(title, 'Kitchen');
                await speakKitchenNewOrder(token, lines);
              }
            }

            if (!kotItemsAllReady(rawItems)) {
              const since = minutesSinceIso(billedAt ?? k.createdAt);
              if (since != null && since >= KITCHEN_LATE_MINUTES && token) {
                const orderKey = String((k as { orderId?: string }).orderId ?? k.id);
                const prev = lateByOrder.get(orderKey);
                if (!prev || since > prev.mins) {
                  lateByOrder.set(orderKey, { token, mins: since });
                }
              }
            }
          }

          for (const [orderKey, { token, mins }] of lateByOrder) {
            const last = kitchenLateSpoke.current.get(orderKey) ?? 0;
            if (now - last < KITCHEN_LATE_REMIND_MS) continue;
            kitchenLateSpoke.current.set(orderKey, now);
            await notifyCafeOrder(`Token ${token} — late`, `${mins} min waiting`);
            await speakKitchenLateReminder(token, mins);
          }
        }

        if (profile !== 'kitchen' && userId) {
          const res = await cafeApi.tokenQueue();
          const data = unwrapData<{ tokens?: TokenRow[] }>(res.data);
          const now = Date.now();

          for (const t of data.tokens ?? []) {
            if (!isBillingEmployeeForToken(t, userId)) continue;

            const id = String(t.id);
            const token = String(t.tokenNo ?? '').trim();
            const phase = t.pickupPhase ?? '';

            if (phase === 'PARTIAL_READY') {
              const readyLines = (t.readyLines ?? []).map((l) => ({
                itemName: l.itemName,
                quantity: l.quantity,
              }));
              const snap = readySnapshotKey(readyLines.length > 0 ? readyLines : [{ itemName: 'x', quantity: 1 }]);
              if (partialSnapshot.current.get(id) !== snap) {
                partialSnapshot.current.set(id, snap);
                const itemSummary = readyLines
                  .map((l) => {
                    const n = l.itemName?.trim();
                    if (!n) return '';
                    const q = Number(l.quantity ?? 0);
                    return q > 1 ? `${n} ×${q}` : n;
                  })
                  .filter(Boolean)
                  .slice(0, 4)
                  .join(', ');
                await notifyCafeOrder(
                  token ? `Token ${token} — partial ready` : 'Partial ready',
                  itemSummary || 'Serve at counter',
                );
                await speakServerPartialReady(token, readyLines);
              }
              continue;
            }

            if (phase !== 'READY' && !t.orderKitchenComplete) continue;

            const last = completeLastSpoke.current.get(id) ?? 0;
            if (now - last < SERVER_READY_REMIND_MS) continue;
            completeLastSpoke.current.set(id, now);

            await notifyCafeOrder(
              token ? `Token ${token} — order ready` : 'Order ready',
              'Serve at counter',
            );
            await speakServerOrderReady(token);
          }
        }
      } catch {
        // ignore
      }
    }

    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled, profile, userId]);
}

export async function callTokenAtCounter(token: string) {
  await speakTokenCall(token);
  await notifyCafeOrder(`Calling ${token}`, 'Please collect at counter');
}
