export type MfgRetailBranchOption = { id: string; name: string; code: string };

/** React Query cache may hold `{ branches }` or a bare array — normalize. */
export function normalizeRetailBranches(data: unknown): MfgRetailBranchOption[] {
  if (Array.isArray(data)) {
    return data as MfgRetailBranchOption[];
  }
  if (data && typeof data === 'object' && Array.isArray((data as { branches?: unknown }).branches)) {
    return (data as { branches: MfgRetailBranchOption[] }).branches;
  }
  return [];
}

export function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA');
  const to = now.toLocaleDateString('en-CA');
  return { from, to };
}

export function approvalStatusLabel(s: string) {
  if (s === 'APPROVED') return 'approved';
  if (s === 'PENDING_APPROVAL') return 'pending';
  if (s === 'REJECTED') return 'cancelled';
  return s.toLowerCase();
}
