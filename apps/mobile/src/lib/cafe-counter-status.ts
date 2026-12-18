export type CounterSessionStatus =
  | 'NOT_OPENED'
  | 'OPEN'
  | 'CLOSED_PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | string;

export function counterStatusMeta(status: CounterSessionStatus) {
  switch (status) {
    case 'OPEN':
      return {
        label: 'Counter open',
        short: 'OPEN',
        color: '#15803d',
        bg: '#dcfce7',
        hint: 'Billing allowed · close when shift ends',
      };
    case 'CLOSED_PENDING':
      return {
        label: 'Closing — awaiting approval',
        short: 'PENDING',
        color: '#c2410c',
        bg: '#ffedd5',
        hint: 'Manager must approve settlement',
      };
    case 'APPROVED':
      return {
        label: 'Shift settled',
        short: 'CLOSED',
        color: '#0f172a',
        bg: '#f1f5f9',
        hint: 'Drawer cleared · cash in office account',
      };
    case 'REJECTED':
      return {
        label: 'Settlement rejected',
        short: 'REJECTED',
        color: '#b91c1c',
        bg: '#fee2e2',
        hint: 'Recount and close again',
      };
    default:
      return {
        label: 'Counter closed',
        short: 'CLOSED',
        color: '#64748b',
        bg: '#f1f5f9',
        hint: 'Open counter to start billing, or settle a prior day shift if one is still open',
      };
  }
}

export function canBillOnCounter(status: CounterSessionStatus) {
  return status === 'OPEN';
}

function billingOpenFlag(v: unknown): boolean {
  return v === true || v === 'true' || v === 1;
}

/** Desk / Bill: only OPEN blocks reopen; APPROVED is a settled shift, not “blocking open”. */
export function resolveCafeBillingStatus(
  billingStatus?: string | null,
  sessionStatus?: string | null,
  requiresPriorSettlement?: boolean,
  billingOpen?: boolean,
): CounterSessionStatus {
  if (billingOpenFlag(billingOpen)) return 'OPEN';
  if (sessionStatus === 'CLOSED_PENDING' || billingStatus === 'CLOSED_PENDING') {
    return 'CLOSED_PENDING';
  }
  if (requiresPriorSettlement) return 'NOT_OPENED';
  if (sessionStatus === 'OPEN') return 'OPEN';
  if (billingStatus) return billingStatus;
  return 'NOT_OPENED';
}

/** Desk-summary / counter-today → billing state (tenant-wide shift, not per login). */
export function resolveCafeBillingFromDesk(desk: {
  billingStatus?: string | null;
  billingOpen?: boolean;
  requiresPriorSettlement?: boolean;
  session?: { status?: string } | null;
  todaySession?: { status?: string } | null;
}): CounterSessionStatus {
  const sessionStatus = desk.todaySession?.status ?? desk.session?.status ?? null;
  if (
    desk.billingStatus === 'CLOSED_PENDING' ||
    sessionStatus === 'CLOSED_PENDING'
  ) {
    return 'CLOSED_PENDING';
  }
  if (desk.requiresPriorSettlement) {
    return resolveCafeBillingStatus(desk.billingStatus, desk.session?.status, true, false);
  }
  return resolveCafeBillingStatus(
    desk.billingStatus,
    sessionStatus,
    false,
    desk.billingOpen,
  );
}

/** True when an older calendar day shift is still OPEN (must close before today). */
export function hasPriorShiftBlocking(desk: {
  requiresPriorSettlement?: boolean;
  carryover?: boolean;
  billingOpen?: boolean;
}) {
  return Boolean(desk.requiresPriorSettlement || (desk.carryover && !desk.billingOpen));
}

export function canOpenCafeCounter(status: CounterSessionStatus) {
  if (status === 'CLOSED_PENDING') return false;
  return status === 'NOT_OPENED' || status === 'REJECTED' || status === 'APPROVED';
}

/** Show counter shift row on desk only when user must act (open, close, or approve). */
export function showDeskCounterShiftCard(
  status: CounterSessionStatus,
  carryover: boolean,
) {
  if (carryover) return true;
  if (status === 'OPEN') return true;
  if (status === 'CLOSED_PENDING') return true;
  return false;
}
