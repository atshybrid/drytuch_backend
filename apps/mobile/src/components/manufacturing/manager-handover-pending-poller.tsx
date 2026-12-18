import { useCallback, useEffect, useRef } from 'react';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import { getUserPermissions, mfgIsBranchManager } from '../../lib/branch-permissions';
import { notifyMfgCounterHandoverPending } from '../../lib/mfg-counter-notifications';
import { useIntervalWhileAppActive } from '../../hooks/use-interval-while-app-active';
import { useManagerBillerCounters } from '../../hooks/use-manager-biller-counters';

/** While app is open, notify manager when new biller handovers arrive. */
export function ManagerHandoverPendingPoller() {
  const { user } = useAuth();
  const { branch } = useBranch();
  const permissions = getUserPermissions(user);
  const profile = getBranchNavProfile(permissions, branch?.deskRole);
  const isManager = profile === 'owner' || mfgIsBranchManager(permissions);
  const enabled = isManager && Boolean(branch?.id && user?.id);
  const managerCounters = useManagerBillerCounters(enabled ? branch?.id : null);
  const prevPendingRef = useRef(0);
  const initializedRef = useRef(false);

  useEffect(() => {
    initializedRef.current = false;
    prevPendingRef.current = 0;
  }, [branch?.id, user?.id]);

  const tick = useCallback(async () => {
    if (!enabled || !user?.id) return;
    const n = await managerCounters.loadPendingCount();
    if (!initializedRef.current) {
      initializedRef.current = true;
      prevPendingRef.current = n;
      return;
    }
    if (n > prevPendingRef.current) {
      void notifyMfgCounterHandoverPending(user.id, n);
    }
    prevPendingRef.current = n;
  }, [enabled, managerCounters.loadPendingCount, user?.id]);

  useIntervalWhileAppActive(15_000, enabled, () => {
    void tick();
  });

  return null;
}
