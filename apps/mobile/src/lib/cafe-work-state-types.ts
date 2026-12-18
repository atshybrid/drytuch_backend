export type CafeWorkStateCode =
  | 'ATTENDANCE_REQUIRED'
  | 'ATTENDANCE_CHECKED_OUT'
  | 'OPEN_SESSION_MUST_CLOSE'
  | 'SETTLEMENT_PENDING_APPROVAL'
  | 'COUNTER_OPEN'
  | 'COUNTER_NOT_OPEN'
  | 'BILLING_ALLOWED'
  | 'CHECKOUT_COUNTER_OPEN'
  | 'NO_STAFF_ROSTER'
  | 'OWNER_NO_COUNTER';

export type CafeWorkStateSnapshot = {
  role?: 'owner';
  staff?: { id: string; name: string } | null;
  attendance?: {
    status: 'NOT_CHECKED_IN' | 'CHECKED_IN' | 'CHECKED_OUT' | 'NOT_LINKED' | 'NOT_APPLICABLE';
    checkedInAt?: string | null;
    checkedOutAt?: string | null;
  };
  counter?: {
    status?: string;
    sessionId?: string | null;
    businessDate?: string | null;
    openedAt?: string | null;
    billingOpen?: boolean;
    openSession?: { businessDate?: string; status?: string } | null;
    awaitingManagerApproval?: boolean;
    pendingSettlementDate?: string | null;
  };
  billing?: { allowed?: boolean; reason?: string | null };
  checkout?: { allowed?: boolean; reason?: string | null };
  blockers?: Array<{ code: CafeWorkStateCode; message: string }>;
  labels?: { counterUi?: string };
  accountingDate?: string;
};

export function workStateOpenSessionDate(ws: CafeWorkStateSnapshot | null | undefined): string {
  if (!ws?.counter) return '';
  return (
    ws.counter.openSession?.businessDate ??
    ws.counter.pendingSettlementDate ??
    ws.counter.businessDate ??
    ws.accountingDate ??
    ''
  );
}

export function workStateHasBlocker(
  ws: CafeWorkStateSnapshot | null | undefined,
  code: CafeWorkStateCode,
): boolean {
  return Boolean(ws?.blockers?.some((b) => b.code === code));
}
