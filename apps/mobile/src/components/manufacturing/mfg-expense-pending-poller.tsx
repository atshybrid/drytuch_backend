import { useCallback, useEffect, useRef } from 'react';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import {
  getUserPermissions,
  mfgCanApproveExpenseAtStage,
  mfgIsManufacturingOwner,
} from '../../lib/branch-permissions';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import { resolveExpenseStage } from '../branch-expenses-ui';
import { manufacturingApi } from '../../lib/api';
import { monthStart, todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { ensureCafeNotificationPermission } from '../../lib/cafe-notifications';
import { notifyMfgExpensePending } from '../../lib/mfg-expense-notifications';
import { useIntervalWhileAppActive } from '../../hooks/use-interval-while-app-active';

function mapPendingCount(
  pending: Array<Record<string, unknown>>,
  permissions: string[],
): number {
  return pending.filter((e) => {
    const stage = resolveExpenseStage({
      approvalStatus: String(e.approvalStatus ?? 'PENDING_APPROVAL'),
      approvalStage: e.approvalStage ? String(e.approvalStage) : undefined,
    });
    return mfgCanApproveExpenseAtStage(permissions, stage);
  }).length;
}

/** Owner / approver: notify when new branch expenses need sign-off. */
export function MfgExpensePendingPoller() {
  const { user } = useAuth();
  const { branch } = useBranch();
  const permissions = getUserPermissions(user);
  const profile = getBranchNavProfile(permissions, branch?.deskRole);
  const isOwner = profile === 'owner' || mfgIsManufacturingOwner(permissions);
  const enabled = isOwner && Boolean(branch?.id && user?.id);
  const prevCountRef = useRef(0);
  const initializedRef = useRef(false);

  useEffect(() => {
    initializedRef.current = false;
    prevCountRef.current = 0;
  }, [branch?.id, user?.id]);

  useEffect(() => {
    if (enabled) void ensureCafeNotificationPermission();
  }, [enabled]);

  const tick = useCallback(async () => {
    if (!branch?.id || !enabled || !user?.id) return;
    try {
      const res = await manufacturingApi.branchExpenses(branch.id, {
        from: monthStart(),
        to: todayIso(),
      });
      const data = unwrapData<{ pendingExpenses?: Array<Record<string, unknown>> }>(res.data);
      const actionable = mapPendingCount(data.pendingExpenses ?? [], permissions);
      if (!initializedRef.current) {
        initializedRef.current = true;
        prevCountRef.current = actionable;
        return;
      }
      if (actionable > prevCountRef.current) {
        const delta = actionable - prevCountRef.current;
        await notifyMfgExpensePending(user.id, delta, branch.name);
      }
      prevCountRef.current = actionable;
    } catch {
      /* offline */
    }
  }, [branch?.id, branch?.name, enabled, permissions, user?.id]);

  useIntervalWhileAppActive(30_000, enabled, () => {
    void tick();
  });

  return null;
}
