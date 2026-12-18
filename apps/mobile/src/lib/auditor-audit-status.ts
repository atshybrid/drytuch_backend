const LABELS: Record<string, string> = {
  DRAFT: 'Draft — counting stock',
  SUBMITTED: 'Submitted — waiting for accounts',
  ACCOUNTANT_APPROVED: 'Accounts approved — owner pending',
  APPROVED: 'Approved — stock adjusted',
  REJECTED: 'Rejected — contact accounts',
};

export function auditorAuditStatusLabel(status: string): string {
  return LABELS[status] ?? status.replace(/_/g, ' ');
}
