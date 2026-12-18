export type PurchaseOrderRow = {
  id: string;
  poNo: string;
  status: string;
  supplierName: string;
  totalAmount: number;
  createdAt: string;
};

export type PurchaseOrderLine = {
  id: string;
  materialId: string;
  materialName: string;
  unit: string;
  quantityOrdered: number;
  quantityReceived: number;
  rate: number;
  lineTotal: number;
};

export type PurchaseOrderDetail = {
  id: string;
  poNo: string;
  status: string;
  supplierId: string | null;
  supplierName: string;
  notes: string | null;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  rejectionReason: string | null;
  lines: PurchaseOrderLine[];
};

export function parseOrderList(data: { orders?: Array<Record<string, unknown>> }): PurchaseOrderRow[] {
  return (data.orders ?? []).map((o) => ({
    id: String(o.id),
    poNo: String(o.poNo ?? '—'),
    status: String(o.status ?? ''),
    supplierName: String((o.supplier as { name?: string })?.name ?? o.supplierName ?? '—'),
    totalAmount: Number(o.totalAmount ?? 0),
    createdAt: String(o.createdAt ?? '').slice(0, 10),
  }));
}

export function parseOrderDetail(data: { order?: Record<string, unknown> }): PurchaseOrderDetail | null {
  const o = data.order;
  if (!o) return null;
  return {
    id: String(o.id),
    poNo: String(o.poNo ?? ''),
    status: String(o.status ?? ''),
    supplierId: o.supplierId != null ? String(o.supplierId) : null,
    supplierName: String((o.supplier as { name?: string })?.name ?? o.supplierName ?? '—'),
    notes: o.notes != null ? String(o.notes) : null,
    subtotal: Number(o.subtotal ?? 0),
    taxAmount: Number(o.taxAmount ?? 0),
    discountAmount: Number(o.discountAmount ?? 0),
    totalAmount: Number(o.totalAmount ?? 0),
    rejectionReason: o.rejectionReason != null ? String(o.rejectionReason) : null,
    lines: ((o.lines as Array<Record<string, unknown>>) ?? []).map((l) => ({
      id: String(l.id),
      materialId: String(l.materialId),
      materialName: String(l.materialName ?? ''),
      unit: String(l.unit ?? ''),
      quantityOrdered: Number(l.quantityOrdered ?? 0),
      quantityReceived: Number(l.quantityReceived ?? 0),
      rate: Number(l.rate ?? 0),
      lineTotal: Number(l.lineTotal ?? 0),
    })),
  };
}

export function statusColor(status: string): string {
  if (status === 'COMPLETED' || status === 'PAID' || status === 'APPROVED') return '#15803d';
  if (status === 'REJECTED' || status === 'CANCELLED') return '#b91c1c';
  if (status === 'PENDING_APPROVAL' || status === 'PAYMENT_PENDING') return '#c2410c';
  if (status === 'ORDERED' || status === 'PARTIALLY_RECEIVED') return '#1d4ed8';
  return '#64748b';
}
