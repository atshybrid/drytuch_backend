import { notifyMfgDeskAlert } from './mfg-desk-notify';

/** Local push when new branch expense needs owner / approver sign-off. */
export async function notifyMfgExpensePending(
  userId: string,
  pendingCount: number,
  branchName?: string,
): Promise<void> {
  const n = Math.max(1, pendingCount);
  const where = branchName?.trim() ? ` · ${branchName.trim()}` : '';
  await notifyMfgDeskAlert({
    userId,
    channel: 'mfg-expense-approval',
    title: 'Expense needs approval',
    body:
      n === 1
        ? `New branch expense submitted${where} — open Inbox or Expenses.`
        : `${n} branch expenses waiting${where} — tap to review.`,
    route: { target: 'BranchExpenses' },
    kind: 'expense_pending',
    dedupeKey: 'expense_pending',
    fingerprint: String(n),
  });
}
