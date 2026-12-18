import { ensureCafeNotificationPermission } from './cafe-notifications';
import { notifyMfgCounterHandoverPending } from './mfg-counter-notifications';
import {
  notifyBillerCounterOpenReminder,
  notifyBillerHandoverApproved,
  notifyBillerHandoverRejected,
} from './mfg-biller-notifications';
import { notifyMfgExpensePending } from './mfg-expense-notifications';
import { notifyHrInboxDeltas } from './mfg-hr-notifications';
import { notifyOwnerAlert, type OwnerAlertKind } from './mfg-owner-notifications';
import type { HrInboxCounts } from '../features/hr/adapters/useHrHomeSnapshot';

export type MfgNotifyTestResult = { id: string; label: string; ok: boolean; error?: string };

const HR_EMPTY: HrInboxCounts = {
  face: 0,
  flags: 0,
  corrections: 0,
  leave: 0,
  movements: 0,
  staff: 0,
  exit: 0,
  total: 0,
};

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function uniqFp(suffix: string) {
  return `${Date.now()}_${suffix}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Dev-only: fire every local manufacturing desk notification (debug APK, not Expo Go). */
export async function runMfgDeskNotificationTestSuite(
  userId: string,
  branchName?: string,
  gapMs = 650,
): Promise<MfgNotifyTestResult[]> {
  const results: MfgNotifyTestResult[] = [];
  if (!userId) {
    return [{ id: 'auth', label: 'Signed-in user', ok: false, error: 'No user id' }];
  }

  const granted = await ensureCafeNotificationPermission();
  if (!granted) {
    return [{ id: 'perm', label: 'Notification permission', ok: false, error: 'Denied — allow in Settings' }];
  }

  const run = async (id: string, label: string, fn: () => Promise<void>) => {
    try {
      await fn();
      results.push({ id, label, ok: true });
    } catch (e) {
      results.push({
        id,
        label,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
    await sleep(gapMs);
  };

  const ownerKinds: OwnerAlertKind[] = ['expense', 'stock', 'ic_po', 'sales'];
  for (const kind of ownerKinds) {
    await run(`owner_${kind}`, `Owner · ${kind}`, () =>
      notifyOwnerAlert(userId, kind, `[Test] Owner ${kind}`, 'Tap to check deep link', uniqFp(kind)),
    );
  }

  await run('manager_handover', 'Manager · counter handover', () =>
    notifyMfgCounterHandoverPending(userId, 2),
  );

  await run('expense_pending', 'Owner · expense approval', () =>
    notifyMfgExpensePending(userId, 1, branchName ?? 'Test branch'),
  );

  const hrKinds: Array<keyof Omit<HrInboxCounts, 'total'>> = [
    'leave',
    'face',
    'corrections',
    'flags',
    'movements',
    'exit',
    'staff',
  ];
  for (const kind of hrKinds) {
    await run(`hr_${kind}`, `HR · ${kind}`, () => {
      const next: HrInboxCounts = { ...HR_EMPTY, [kind]: 1, total: 1 };
      return notifyHrInboxDeltas(userId, HR_EMPTY, next);
    });
  }

  await run('biller_open', 'Biller · open counter', () =>
    notifyBillerCounterOpenReminder(userId, uniqFp('date')),
  );
  await run('biller_approved', 'Biller · handover approved', () =>
    notifyBillerHandoverApproved(userId),
  );
  await run('biller_rejected', 'Biller · handover rejected', () =>
    notifyBillerHandoverRejected(userId),
  );

  return results;
}

export const MFG_NOTIFY_TEST_COUNT = 4 + 1 + 1 + 7 + 3;
