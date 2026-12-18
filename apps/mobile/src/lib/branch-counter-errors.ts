import { ApiError } from '@gumasta/mobile-api';

const COUNTER_MESSAGES: Record<string, string> = {
  COUNTER_NOT_OPEN:
    'Your counter is not open. Open counter with opening cash on the dashboard before billing or handover.',
  COUNTER_SETTLEMENT_PENDING:
    'Your previous handover is still pending manager approval. Wait for approval before closing again.',
  PRIOR_SETTLEMENT_PENDING:
    'Branch manager must approve your cash handover in the app (Home → Biller counters). Bank transfer approval is different.',
  COUNTER_ALREADY_OPEN: 'Counter is already open for today. Pull down to refresh the dashboard.',
  COUNTER_ALREADY_SETTLED:
    'Today’s counter is already closed and approved. Open a new counter tomorrow after face check-in.',
  COUNTER_CLOSE_NOT_ALLOWED: 'You are not allowed to close the counter on this account.',
  HANDOVER_MANAGER_REQUIRED:
    'This branch has more than one manager. Pick who receives the cash, or ask HQ to set a default handover manager on the branch.',
  INVALID_HANDOVER_MANAGER: 'That person is not an active branch manager on this outlet.',
};

/** User-friendly message from counter API 4xx */
export function counterApiMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const code = extractCounterErrorCode(err.message);
    if (code && COUNTER_MESSAGES[code]) return COUNTER_MESSAGES[code];
    if (err.errors?.length) return err.errors.join(', ');
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Try again.';
}

function extractCounterErrorCode(message: string): string | undefined {
  for (const code of Object.keys(COUNTER_MESSAGES)) {
    if (message.includes(code)) return code;
  }
  if (message.includes('HANDOVER_MANAGER_REQUIRED')) return 'HANDOVER_MANAGER_REQUIRED';
  if (message.includes('INVALID_HANDOVER_MANAGER')) return 'INVALID_HANDOVER_MANAGER';
  if (message.includes('PRIOR_SETTLEMENT_PENDING')) return 'PRIOR_SETTLEMENT_PENDING';
  if (message.includes('COUNTER_ALREADY_SETTLED')) return 'COUNTER_ALREADY_SETTLED';
  if (message.includes('COUNTER_ALREADY_OPEN')) return 'COUNTER_ALREADY_OPEN';
  const lower = message.toLowerCase();
  if (lower.includes('not open')) return 'COUNTER_NOT_OPEN';
  if (lower.includes('pending') && lower.includes('approval')) return 'COUNTER_SETTLEMENT_PENDING';
  return undefined;
}
