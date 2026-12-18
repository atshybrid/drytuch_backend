import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useIntervalWhileFocused } from './use-interval-while-focused';

type PendingCounterApi = {
  loadPendingCount: () => Promise<number>;
  openSheet: () => Promise<void>;
};

/** Manager desk: open approval bottom sheet when biller handovers are CLOSED_PENDING. */
export function useForcePendingCounterSheet(
  enabled: boolean,
  branchId: string | null | undefined,
  managerCounters: PendingCounterApi,
  setCountersOpen: (open: boolean) => void,
) {
  const prevPendingRef = useRef(0);

  const syncPending = useCallback(
    async (opts: { openWhenAny: boolean; openOnIncrease: boolean }) => {
      if (!enabled || !branchId) return;
      const n = await managerCounters.loadPendingCount();
      const prev = prevPendingRef.current;
      const shouldOpen = n > 0 && (opts.openWhenAny || (opts.openOnIncrease && n > prev));
      if (shouldOpen) {
        await managerCounters.openSheet();
        setCountersOpen(true);
      }
      prevPendingRef.current = n;
    },
    [enabled, branchId, managerCounters.loadPendingCount, managerCounters.openSheet, setCountersOpen],
  );

  const refreshPendingApprovals = useCallback(async () => {
    await syncPending({ openWhenAny: true, openOnIncrease: false });
  }, [syncPending]);

  useFocusEffect(
    useCallback(() => {
      void syncPending({ openWhenAny: true, openOnIncrease: false });
    }, [syncPending]),
  );

  useIntervalWhileFocused(15_000, enabled && !!branchId, () => {
    void syncPending({ openWhenAny: false, openOnIncrease: true });
  });

  return { refreshPendingApprovals };
}
