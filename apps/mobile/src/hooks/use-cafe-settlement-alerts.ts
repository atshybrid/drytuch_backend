import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { cafeApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';
import { cafeCanCashApprove } from '../lib/cafe-permissions';
import { useAuth } from '../lib/auth-context';
import { ensureCafeNotificationPermission, notifyCafeSettlement } from '../lib/cafe-notifications';

/**
 * Manager / owner / admin: local notification when settlement is submitted or biller nudges.
 */
export function useCafeSettlementAlerts(enabled: boolean) {
  const { user } = useAuth();
  const canApprove = cafeCanCashApprove(user);
  const lastHandoverCount = useRef(0);
  const lastHandoverLatestAt = useRef<string | null>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (!enabled || !canApprove) return;

    let cancelled = false;

    async function poll() {
      try {
        const res = await cafeApi.cashPendingCounts();
        const data = unwrapData<{ handover?: number; handoverLatestAt?: string | null }>(res.data);
        const handover = Number(data.handover ?? 0);
        const latestAt = data.handoverLatestAt ?? null;
        if (!initialized.current) {
          initialized.current = true;
          lastHandoverCount.current = handover;
          lastHandoverLatestAt.current = latestAt;
          return;
        }
        const countUp = handover > lastHandoverCount.current;
        const nudge =
          handover > 0 &&
          latestAt &&
          lastHandoverLatestAt.current &&
          latestAt > lastHandoverLatestAt.current &&
          !countUp;
        if (!cancelled && (countUp || nudge)) {
          await ensureCafeNotificationPermission();
          await notifyCafeSettlement(
            'Counter settlement',
            nudge
              ? 'Biller asked for approval — open Finance to review.'
              : handover === 1
                ? 'A biller closed their shift — tap to approve.'
                : `${handover} settlements waiting for approval.`,
          );
        }
        lastHandoverCount.current = handover;
        if (latestAt) lastHandoverLatestAt.current = latestAt;
      } catch {
        /* offline */
      }
    }

    void ensureCafeNotificationPermission();
    void poll();
    const interval = setInterval(() => void poll(), 30_000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void poll();
    });
    return () => {
      cancelled = true;
      clearInterval(interval);
      sub.remove();
    };
  }, [enabled, canApprove, user?.id]);
}
