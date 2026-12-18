import { formatInr } from './format';

export function financeStatusLabel(status: string): string {
  const s = status.toUpperCase();
  if (s === 'SUBMITTED') return 'Pending';
  if (s === 'DRAFT') return 'Draft';
  if (s === 'APPROVED') return 'Approved';
  if (s === 'VERIFIED') return 'Verified';
  if (s === 'REJECTED') return 'Rejected';
  return status;
}

export function fmtFinanceDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(iso).slice(0, 16);
  }
}

export function fmtFinanceDay(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return String(iso).slice(0, 10);
  }
}

export type FinanceActivity = {
  id: string;
  kind: 'expense' | 'deposit' | 'handover' | 'sale';
  title: string;
  subtitle?: string;
  amount: number;
  direction: 'in' | 'out' | 'neutral';
  at: string;
  status?: string;
  handoverId?: string;
  expenseId?: string;
};

export function buildRecentFinanceActivity(input: {
  expenses: Array<Record<string, unknown>>;
  deposits: Array<Record<string, unknown>>;
  handovers: Array<Record<string, unknown>>;
}): FinanceActivity[] {
  const items: FinanceActivity[] = [];
  for (const e of input.expenses) {
    const st = String(e.status ?? '');
    if (st === 'DRAFT') continue;
    items.push({
      id: `exp-${e.id}`,
      kind: 'expense',
      title: `Expense — ${String(e.category ?? 'General')}`,
      subtitle: String(e.vendor ?? e.notes ?? ''),
      amount: Number(e.amount ?? 0),
      direction: 'out',
      at: String(e.submittedAt ?? e.expenseDate ?? e.createdAt ?? ''),
      status: st,
      expenseId: String(e.id),
    });
  }
  for (const d of input.deposits) {
    items.push({
      id: `dep-${d.id}`,
      kind: 'deposit',
      title: `Bank deposit — ${String(d.bankName ?? 'Bank')}`,
      subtitle: String(d.referenceNo ?? ''),
      amount: Number(d.amount ?? 0),
      direction: 'out',
      at: String(d.depositDate ?? d.createdAt ?? ''),
      status: String(d.status ?? ''),
    });
  }
  for (const h of input.handovers) {
    items.push({
      id: `ho-${h.id}`,
      kind: 'handover',
      title: 'Cash handover',
      subtitle: String(h.businessDate ?? '').slice(0, 10),
      amount: Number(h.actualCash ?? 0),
      direction: 'neutral',
      at: String(h.submittedAt ?? h.businessDate ?? ''),
      status: String(h.status ?? ''),
      handoverId: String(h.id),
    });
  }
  items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  return items.slice(0, 12);
}

export function signedAmount(n: number, direction: 'in' | 'out' | 'neutral') {
  const v = formatInr(Math.abs(n));
  if (direction === 'in') return `+${v}`;
  if (direction === 'out') return `−${v}`;
  return v;
}
