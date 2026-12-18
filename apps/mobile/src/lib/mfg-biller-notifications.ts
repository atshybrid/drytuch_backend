import { notifyMfgDeskAlert } from './mfg-desk-notify';

export async function notifyBillerHandoverApproved(userId: string): Promise<void> {
  await notifyMfgDeskAlert({
    userId,
    channel: 'mfg-biller-desk',
    title: 'Handover approved',
    body: 'Manager approved your cash handover — you can bill now.',
    route: { target: 'BranchTabs', tab: 'BranchHome' },
    kind: 'biller_handover_approved',
    dedupeKey: 'biller_handover_approved',
    fingerprint: 'approved',
  });
}

export async function notifyBillerHandoverRejected(userId: string): Promise<void> {
  await notifyMfgDeskAlert({
    userId,
    channel: 'mfg-biller-desk',
    title: 'Handover needs attention',
    body: 'Manager sent your counter handover back — open Dashboard to fix.',
    route: { target: 'BranchTabs', tab: 'BranchHome' },
    kind: 'biller_handover_rejected',
    dedupeKey: 'biller_handover_rejected',
    fingerprint: String(Date.now()),
  });
}

export async function notifyBillerCounterOpenReminder(userId: string, businessDate: string): Promise<void> {
  await notifyMfgDeskAlert({
    userId,
    channel: 'mfg-biller-desk',
    title: 'Open your counter',
    body: 'Start the day — open counter with opening cash before billing.',
    route: { target: 'BranchTabs', tab: 'BranchHome' },
    kind: 'biller_open_counter',
    dedupeKey: 'biller_open_counter',
    fingerprint: businessDate,
  });
}
