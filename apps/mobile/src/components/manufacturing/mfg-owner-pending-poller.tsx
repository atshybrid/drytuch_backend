import { useCallback, useEffect, useRef } from 'react';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { getUserPermissions } from '../../lib/branch-permissions';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import { ensureCafeNotificationPermission } from '../../lib/cafe-notifications';
import { notifyOwnerAlert } from '../../lib/mfg-owner-notifications';
import { fetchOwnerInboxSnapshot } from '../../lib/owner-inbox-snapshot';
import { useIntervalWhileAppActive } from '../../hooks/use-interval-while-app-active';

type Counts = {
  expenses: number;
  stockRequests: number;
  icPos: number;
  todayBills: number;
};

/** Owner: sound alerts when expenses, stock requests, IC POs, or new today sales increase. */
export function MfgOwnerPendingPoller() {
  const { user } = useAuth();
  const { branch } = useBranch();
  const permissions = getUserPermissions(user);
  const profile = getBranchNavProfile(permissions, branch?.deskRole);
  const enabled = profile === 'owner' && Boolean(user?.id);
  const prevRef = useRef<Counts>({ expenses: 0, stockRequests: 0, icPos: 0, todayBills: 0 });
  const initializedRef = useRef(false);

  useEffect(() => {
    initializedRef.current = false;
    prevRef.current = { expenses: 0, stockRequests: 0, icPos: 0, todayBills: 0 };
  }, [branch?.id, user?.id]);

  useEffect(() => {
    if (enabled) void ensureCafeNotificationPermission();
  }, [enabled]);

  const tick = useCallback(async () => {
    if (!enabled || !user?.id) return;
    try {
      const snap = await fetchOwnerInboxSnapshot(branch?.id);
      const c = snap.counts;
      const next: Counts = {
        expenses: c.expenses,
        stockRequests: c.stockRequests,
        icPos: c.icPos,
        todayBills: c.todayBills,
      };
      if (!initializedRef.current) {
        initializedRef.current = true;
        prevRef.current = next;
        return;
      }
      const prev = prevRef.current;
      const uid = user.id;
      if (next.expenses > prev.expenses) {
        const d = next.expenses - prev.expenses;
        await notifyOwnerAlert(
          uid,
          'expense',
          'Expense needs approval',
          d === 1
            ? 'New branch expense submitted — open Inbox.'
            : `${d} new expenses waiting — tap Inbox.`,
          String(next.expenses),
        );
      }
      if (next.stockRequests > prev.stockRequests) {
        const d = next.stockRequests - prev.stockRequests;
        await notifyOwnerAlert(
          uid,
          'stock',
          'Branch stock request',
          d === 1
            ? 'An outlet asked plant for stock — open Inbox.'
            : `${d} stock requests pending your approval.`,
          String(next.stockRequests),
        );
      }
      if (next.icPos > prev.icPos) {
        const d = next.icPos - prev.icPos;
        await notifyOwnerAlert(
          uid,
          'ic_po',
          'Inter-company PO',
          d === 1
            ? 'Child company raised a factory PO — open Inbox.'
            : `${d} inter-company POs need attention.`,
          String(next.icPos),
        );
      }
      if (next.todayBills > prev.todayBills) {
        const d = next.todayBills - prev.todayBills;
        await notifyOwnerAlert(
          uid,
          'sales',
          'New retail sale',
          d === 1 ? 'New bill posted today across branches.' : `${d} new bills today — see Sales report.`,
          String(next.todayBills),
        );
      }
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
