import { useCallback, useEffect, useRef } from 'react';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import { getUserPermissions } from '../../lib/branch-permissions';
import { fetchHrInboxCounts } from '../../lib/fetch-hr-inbox-counts';
import { notifyHrInboxDeltas } from '../../lib/mfg-hr-notifications';
import type { HrInboxCounts } from '../../features/hr/adapters/useHrHomeSnapshot';
import { useIntervalWhileAppActive } from '../../hooks/use-interval-while-app-active';

const BASELINE: HrInboxCounts = {
  face: 0,
  flags: 0,
  corrections: 0,
  leave: 0,
  movements: 0,
  staff: 0,
  exit: 0,
  total: 0,
};

/** HR admin: alert when inbox queues grow (leave, face, corrections, etc.). */
export function MfgHrInboxPoller() {
  const { user } = useAuth();
  const { branch } = useBranch();
  const permissions = getUserPermissions(user);
  const profile = getBranchNavProfile(permissions, branch?.deskRole, (user?.roles ?? []).map((r) => r.code));
  const enabled = profile === 'hr_admin' && Boolean(user?.id);
  const prevRef = useRef<HrInboxCounts>(BASELINE);
  const initializedRef = useRef(false);

  useEffect(() => {
    initializedRef.current = false;
    prevRef.current = { ...BASELINE };
  }, [branch?.id, user?.id]);

  const tick = useCallback(async () => {
    if (!enabled || !user?.id) return;
    try {
      const next = await fetchHrInboxCounts(branch?.id);
      if (!initializedRef.current) {
        initializedRef.current = true;
        prevRef.current = next;
        return;
      }
      await notifyHrInboxDeltas(user.id, prevRef.current, next);
      prevRef.current = next;
    } catch {
      /* offline */
    }
  }, [branch?.id, enabled, user?.id]);

  useIntervalWhileAppActive(30_000, enabled, () => {
    void tick();
  });

  return null;
}
