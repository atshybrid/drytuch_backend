const LABEL: Record<string, string> = {
  OPEN: 'New',
  KOT_SENT: 'Sent to kitchen',
  PREPARING: 'Preparing',
  READY: 'Ready to serve',
  BILLED: 'Billed',
  CANCELLED: 'Cancelled',
};

const COLOR: Record<string, string> = {
  OPEN: '#2563eb',
  KOT_SENT: '#7c3aed',
  PREPARING: '#c2410c',
  READY: '#15803d',
  BILLED: '#64748b',
  CANCELLED: '#94a3b8',
};

export function cafeOrderStatusLabel(status: string): string {
  return LABEL[status] ?? status.replace(/_/g, ' ');
}

export function cafeOrderStatusColor(status: string): string {
  return COLOR[status] ?? '#64748b';
}

export function cafeOrderItemsSummary(
  lines: Array<{ itemName?: string; quantity?: number }>,
): string {
  if (!lines.length) return '—';
  return lines
    .map((l) => {
      const q = Number(l.quantity ?? 1);
      const name = String(l.itemName ?? 'Item').trim();
      return q > 1 ? `${q}× ${name}` : name;
    })
    .join(', ');
}
