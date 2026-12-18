import { notifyMfgDeskAlert } from './mfg-desk-notify';
import type { HrInboxCounts } from '../features/hr/adapters/useHrHomeSnapshot';

type HrAlertKind = keyof Omit<HrInboxCounts, 'total'>;

const KIND_META: Record<
  HrAlertKind,
  { title: string; bodyOne: string; bodyMany: (n: number) => string }
> = {
  leave: {
    title: 'Leave needs approval',
    bodyOne: 'New leave request — open HR inbox.',
    bodyMany: (n) => `${n} new leave requests — tap HR inbox.`,
  },
  face: {
    title: 'Face enrollment pending',
    bodyOne: 'Staff waiting for face enrollment — open HR inbox.',
    bodyMany: (n) => `${n} face enrollments pending — tap HR inbox.`,
  },
  corrections: {
    title: 'Attendance correction',
    bodyOne: 'Punch correction waiting — open HR inbox.',
    bodyMany: (n) => `${n} attendance corrections — tap HR inbox.`,
  },
  flags: {
    title: 'Attendance flag',
    bodyOne: 'New attendance flag — open HR inbox.',
    bodyMany: (n) => `${n} attendance flags — tap HR inbox.`,
  },
  movements: {
    title: 'Transfer / deputation',
    bodyOne: 'Employee movement pending — open HR inbox.',
    bodyMany: (n) => `${n} movements pending — tap HR inbox.`,
  },
  staff: {
    title: 'New branch staff',
    bodyOne: 'Branch staff assignment pending — open HR inbox.',
    bodyMany: (n) => `${n} staff assignments — tap HR inbox.`,
  },
  exit: {
    title: 'Exit clearance',
    bodyOne: 'Exit clearance in progress — open HR inbox.',
    bodyMany: (n) => `${n} exit clearances — tap HR inbox.`,
  },
};

const PRIORITY: HrAlertKind[] = [
  'leave',
  'face',
  'corrections',
  'flags',
  'movements',
  'exit',
  'staff',
];

export async function notifyHrInboxDeltas(
  userId: string,
  prev: HrInboxCounts,
  next: HrInboxCounts,
): Promise<void> {
  for (const kind of PRIORITY) {
    const d = next[kind] - prev[kind];
    if (d <= 0) continue;
    const meta = KIND_META[kind];
    await notifyMfgDeskAlert({
      userId,
      channel: 'mfg-hr-inbox',
      title: meta.title,
      body: d === 1 ? meta.bodyOne : meta.bodyMany(d),
      route: { target: 'HrInbox' },
      kind: `hr_${kind}`,
      dedupeKey: `hr_inbox_${kind}`,
      fingerprint: String(next[kind]),
    });
  }
}
