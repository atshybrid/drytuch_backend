import { useCallback, useEffect, useRef } from 'react';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import { getUserPermissions } from '../../lib/branch-permissions';
import type { BranchCounterBillingStatus } from '../../lib/branch-counter-types';
import { useBillerCounterGate } from '../../hooks/use-biller-counter-gate';
import {
  notifyBillerCounterOpenReminder,
  notifyBillerHandoverApproved,
} from '../../lib/mfg-biller-notifications';
import { useIntervalWhileAppActive } from '../../hooks/use-interval-while-app-active';

function wasAwaitingHandover(status: BranchCounterBillingStatus): boolean {
  return status === 'CLOSED_PENDING';
}

/** Biller: handover approved + morning counter-open reminder while app is open. */
export function MfgBillerDeskPoller() {
  const { user } = useAuth();
  const { branch } = useBranch();
  const permissions = getUserPermissions(user);
  const profile = getBranchNavProfile(permissions, branch?.deskRole, (user?.roles ?? []).map((r) => r.code));
  const enabled = profile === 'biller' && Boolean(branch?.id && user?.id);
  const { reload } = useBillerCounterGate(branch?.id);
  const prevStatusRef = useRef<BranchCounterBillingStatus | null>(null);
  const openReminderDateRef = useRef<string | null>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    initializedRef.current = false;
    prevStatusRef.current = null;
    openReminderDateRef.current = null;
  }, [branch?.id, user?.id]);

  const tick = useCallback(async () => {
    if (!enabled || !branch?.id || !user?.id) return;
    try {
      const latest = await reload();
      const status = latest.billingStatus;
      const businessDate = latest.businessDate || latest.todayCalendarDate;

      if (!initializedRef.current) {
        initializedRef.current = true;
        prevStatusRef.current = status;
        if (status === 'NOT_OPENED' && businessDate) {
          openReminderDateRef.current = businessDate;
          await notifyBillerCounterOpenReminder(user.id, businessDate);
        }
        return;
      }

      const prev = prevStatusRef.current;
      if (prev && wasAwaitingHandover(prev) && status === 'OPEN') {
        await notifyBillerHandoverApproved(user.id);
      }

      if (status === 'NOT_OPENED' && businessDate && openReminderDateRef.current !== businessDate) {
        openReminderDateRef.current = businessDate;
        await notifyBillerCounterOpenReminder(user.id, businessDate);
      }

      prevStatusRef.current = status;
    } catch {
      /* offline */
    }
  }, [branch?.id, enabled, reload, user?.id]);

  useIntervalWhileAppActive(20_000, enabled, () => {
    void tick();
  });

  return null;
}
