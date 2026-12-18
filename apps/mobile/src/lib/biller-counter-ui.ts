import type { BranchCounterTodayPayload } from './branch-counter-types';
import type { BillerCounterBlockReason } from '../hooks/use-biller-counter-gate';
import { isQuietStaleCounter } from './branch-counter-utils';
import { daysAgoIso, todayIso } from './format';

export type BillerCounterUiKind =
  | 'ready'
  | 'start_today'
  | 'handover'
  | 'pending'
  | 'closed';

export type DayRowTone = 'ok' | 'wait' | 'action' | 'muted';

export type CounterDayRow = {
  label: string;
  status: string;
  tone: DayRowTone;
};

export type BillerCounterDayBoard = {
  yesterday: CounterDayRow | null;
  today: CounterDayRow;
};

export type BillerCounterUi = {
  kind: BillerCounterUiKind;
  title: string;
  subtitle: string;
  primaryLabel: string;
  primaryAction: 'open_counter' | 'handover' | 'bill';
  secondaryLabel?: string;
  secondaryAction?: 'handover';
  dayBoard: BillerCounterDayBoard;
};

function formatDay(iso: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso.slice(0, 10)}T12:00:00+05:30`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}

/** Yesterday / Today lines — only show yesterday when it blocks or needs action. */
export function getBillerCounterDayBoard(
  payload: BranchCounterTodayPayload,
  blockReason: BillerCounterBlockReason,
): BillerCounterDayBoard {
  const todayIsoStr = payload.todayCalendarDate || todayIso();
  const stale =
    payload.blockingSessionDate || payload.staleSession?.businessDate || payload.businessDate;
  const pendingDate = payload.pendingSettlementDate ?? null;

  const today: CounterDayRow = { label: `Today · ${formatDay(todayIsoStr)}`, status: '', tone: 'muted' };

  if (blockReason === 'none') {
    today.status = 'Open — bill on Bill tab';
    today.tone = 'ok';
    return { yesterday: null, today };
  }

  if (blockReason === 'pending_approval') {
    const d = pendingDate ?? stale;
    const pendingN = payload.pendingHandoverCount ?? 1;
    const pendingStatus =
      pendingN > 1
        ? `${pendingN} old handovers in queue (should be 1) — manager approve oldest date first`
        : 'Pending — manager must approve handover (Biller counters)';
    if (d === todayIsoStr) {
      today.status = pendingStatus;
      today.tone = 'wait';
      return { yesterday: null, today };
    }
    const dayLabel =
      d === daysAgoIso(1)
        ? `Yesterday · ${formatDay(d)}`
        : `Handover · ${formatDay(d)}`;
    return {
      yesterday: {
        label: dayLabel,
        status: pendingStatus,
        tone: 'wait',
      },
      today: {
        label: today.label,
        status: 'Not started — wait for approval',
        tone: 'wait',
      },
    };
  }

  if (blockReason === 'stale_shift' && !isQuietStaleCounter(payload)) {
    return {
      yesterday: {
        label: `Yesterday · ${formatDay(stale)}`,
        status: 'Handover cash first',
        tone: 'action',
      },
      today: {
        label: today.label,
        status: 'Not started — after handover',
        tone: 'muted',
      },
    };
  }

  if (blockReason === 'stale_shift' && isQuietStaleCounter(payload)) {
    return {
      yesterday: {
        label: `Yesterday · ${formatDay(stale)}`,
        status: 'Closing… refresh if this stays',
        tone: 'muted',
      },
      today: {
        label: today.label,
        status: 'Not started — tap Start below',
        tone: 'action',
      },
    };
  }

  if (blockReason === 'wrong_date') {
    return {
      yesterday: {
        label: `Previous · ${formatDay(stale)}`,
        status: 'Handover needed',
        tone: 'action',
      },
      today: {
        label: today.label,
        status: 'Not started',
        tone: 'muted',
      },
    };
  }

  const settledToday =
    (payload.shiftTotals?.billCount ?? 0) > 0 || (payload.shiftTotals?.totalSales ?? 0) > 0;
  if (settledToday) {
    today.status = 'Closed — handover done';
    today.tone = 'ok';
    return { yesterday: null, today };
  }

  today.status = 'Not started — tap Start below';
  today.tone = 'action';
  return { yesterday: null, today };
}

export function getBillerCounterUi(
  payload: BranchCounterTodayPayload,
  blockReason: BillerCounterBlockReason,
): BillerCounterUi {
  const today = payload.todayCalendarDate || todayIso();
  const dayBoard = getBillerCounterDayBoard(payload, blockReason);

  if (blockReason === 'none') {
    const managerDesk = payload.permissions.canBillWithoutCounterOpen;
    return {
      kind: 'ready',
      title: 'Counter open',
      subtitle: managerDesk
        ? 'Drawer session is open. Close & handover when done — you can still bill as manager without reopening tomorrow.'
        : 'Use Bill tab to sell. Close & handover when you finish.',
      primaryLabel: '',
      primaryAction: 'bill',
      secondaryLabel: 'Close today & handover',
      secondaryAction: 'handover',
      dayBoard,
    };
  }

  if (blockReason === 'pending_approval') {
    const n = payload.pendingHandoverCount ?? 1;
    return {
      kind: 'pending',
      title: 'Pending approval',
      subtitle:
        n > 1
          ? `Only one handover should be due — ${n} found (old backlog). Manager approves oldest date in Biller counters first.`
          : 'Branch manager must approve your cash handover in Biller counters (not bank transfer). Then you can start today.',
      primaryLabel: '',
      primaryAction: 'handover',
      dayBoard,
    };
  }

  if (blockReason === 'stale_shift' && !isQuietStaleCounter(payload)) {
    const bills = payload.shiftTotals?.billCount ?? 0;
    return {
      kind: 'handover',
      title: 'Finish yesterday first',
      subtitle:
        bills > 0
          ? `${bills} bill(s) on yesterday — count cash and submit handover.`
          : 'Submit yesterday’s cash handover, then start today.',
      primaryLabel: 'Handover yesterday',
      primaryAction: 'handover',
      dayBoard,
    };
  }

  if (blockReason === 'stale_shift' && isQuietStaleCounter(payload)) {
    return {
      kind: 'start_today',
      title: 'Start today’s counter',
      subtitle:
        'Yesterday is cleared automatically when you open the app. Tap Start to enter opening cash for today.',
      primaryLabel: 'Start today',
      primaryAction: 'open_counter',
      dayBoard,
    };
  }

  if (blockReason === 'wrong_date') {
    return {
      kind: 'handover',
      title: 'Finish previous shift',
      subtitle: 'Complete handover, then start today.',
      primaryLabel: 'Cash handover',
      primaryAction: 'handover',
      dayBoard,
    };
  }

  const managerDesk = payload.permissions.canBillWithoutCounterOpen;
  const settledToday =
    (payload.shiftTotals?.billCount ?? 0) > 0 && payload.billingStatus === 'NOT_OPENED';
  return {
    kind: 'closed',
    title: settledToday ? 'Counter closed for today' : 'Start today’s counter',
    subtitle: settledToday
      ? managerDesk
        ? 'Shift handover is done. Open a new counter tomorrow or bill without opening (manager).'
        : 'Shift handover is done. Open counter again when you start the next session.'
      : managerDesk
        ? 'Open counter for cash tracking, or bill directly (manager desk).'
        : 'Enter opening cash in the drawer. Then billing works on Bill tab.',
    primaryLabel: settledToday ? '' : 'Start today',
    primaryAction: 'open_counter',
    dayBoard,
  };
}
