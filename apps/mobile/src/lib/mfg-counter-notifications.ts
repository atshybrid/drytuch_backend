import { notifyMfgDeskAlert } from './mfg-desk-notify';

/** Local alert when a biller submits counter handover (manager desk polling). */
export async function notifyMfgCounterHandoverPending(
  userId: string,
  pendingCount: number,
): Promise<void> {
  const n = Math.max(1, pendingCount);
  await notifyMfgDeskAlert({
    userId,
    channel: 'mfg-counter-handover',
    title: 'Counter handover pending',
    body:
      n === 1
        ? 'A biller closed counter — tap to approve cash handover.'
        : `${n} biller counter handovers need your approval.`,
    route: { target: 'BranchCounterHandover' },
    kind: 'manager_handover',
    dedupeKey: 'manager_handover_pending',
    fingerprint: String(n),
  });
}
