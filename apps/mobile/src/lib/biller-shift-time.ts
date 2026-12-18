import type { BranchCounterTodayPayload } from './branch-counter-types';
import type { BillerAttendanceSummary } from '../hooks/use-biller-self-attendance-summary';

export type BillerShiftTimeAlertKind = 'ok' | 'late' | 'overtime' | 'mismatch';

export type BillerShiftTimeAlert = {
  kind: BillerShiftTimeAlertKind;
  title: string;
  message: string;
};

const DEFAULT_SHIFT_MINUTES = 9 * 60;
const LATE_WARNING_MINUTES = 8 * 60;

function minutesSinceCheckIn(checkInAt: string | null): number | null {
  if (!checkInAt) return null;
  const t = new Date(checkInAt).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 60_000));
}

export function shiftTimeAlertIsCritical(kind: BillerShiftTimeAlertKind) {
  return kind === 'overtime' || kind === 'mismatch' || kind === 'late';
}

export function computeBillerShiftTimeAlert(
  payload: BranchCounterTodayPayload,
  attendance: BillerAttendanceSummary,
): BillerShiftTimeAlert {
  const open = payload.billingStatus === 'OPEN';
  if (!open) {
    return { kind: 'ok', title: '', message: '' };
  }

  const running =
    payload.session?.runningMinutes ??
    minutesSinceCheckIn(attendance.checkInAt) ??
    0;

  const istHour = Number(
    new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }),
  );

  if (running >= DEFAULT_SHIFT_MINUTES) {
    const h = Math.floor(running / 60);
    const m = running % 60;
    return {
      kind: 'overtime',
      title: 'Shift overtime',
      message: `Counter open ${h}h ${m}m — close handover and check out to avoid attendance mismatch.`,
    };
  }

  if (running >= LATE_WARNING_MINUTES || istHour >= 21) {
    return {
      kind: 'late',
      title: 'Close counter soon',
      message: `You have been on desk ${Math.floor(running / 60)}h ${running % 60}m. Settle cash and close counter when done.`,
    };
  }

  if (attendance.nextPunch === 'DONE' && open) {
    return {
      kind: 'mismatch',
      title: 'Checked out but counter open',
      message: 'You checked out for attendance but counter is still open — close handover now.',
    };
  }

  return { kind: 'ok', title: '', message: '' };
}
