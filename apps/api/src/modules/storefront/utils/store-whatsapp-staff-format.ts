import type { StorePaymentMethod, StorePaymentStatus } from '@prisma/client';

export type StaffOrderWhatsAppRow = {
  orderNumber: string;
  customerName: string;
  status: string;
  paymentStatus: StorePaymentStatus | string;
  paymentMethod: StorePaymentMethod | string;
  total: unknown;
  codPrepayRequired?: unknown;
  codPrepaidAmount?: unknown;
  createdAt: Date;
};

export function staffPaymentLabel(o: StaffOrderWhatsAppRow): string {
  const total = Math.round(Number(o.total));
  const method = String(o.paymentMethod);
  const ps = String(o.paymentStatus);
  if (method === 'COD') {
    const req = Math.round(Number(o.codPrepayRequired ?? 0));
    const got = Math.round(Number(o.codPrepaidAmount ?? 0));
    if (ps === 'PAID') return 'COD paid online';
    if (ps === 'PARTIAL' && got > 0) {
      const due = Math.max(0, req > 0 ? req - got : total - got);
      return due > 0
        ? `COD prepay ₹${got}/₹${req || total} · due ₹${due}`
        : `COD prepay ₹${got} received`;
    }
    if (req > 0 && (ps === 'PENDING' || ps === 'FAILED' || got === 0)) {
      return `COD prepay NOT PAID (need ₹${req})`;
    }
    if (ps === 'PENDING' || ps === 'FAILED') return `COD · payment pending · ₹${total}`;
    return `COD · ${ps}`;
  }
  if (ps === 'PAID') return 'Paid online';
  if (ps === 'PARTIAL') return `Partial paid · due on order`;
  if (ps === 'PENDING') return `${method} · payment pending`;
  if (ps === 'FAILED') return `${method} · payment failed`;
  return `${method} · ${ps}`;
}

export function staffOrderActionHint(o: StaffOrderWhatsAppRow): string {
  const method = String(o.paymentMethod);
  const ps = String(o.paymentStatus);
  const req = Math.round(Number(o.codPrepayRequired ?? 0));
  const got = Math.round(Number(o.codPrepaidAmount ?? 0));
  if (method === 'COD' && req > 0 && got < req && ps !== 'PAID') {
    return 'Collect COD prepay in app before packing';
  }
  if (ps === 'PENDING' || ps === 'FAILED') return 'Confirm or cancel payment in Gumasta app';
  if (ps === 'PAID' || (method === 'COD' && ps === 'PARTIAL')) return 'Ready to pack in app';
  return 'Open Gumasta app → Orders';
}

export function formatStaffOrderBlock(
  o: StaffOrderWhatsAppRow,
  queueLabel: string,
  opts?: { hideCustomer?: boolean },
): string {
  const cust = opts?.hideCustomer ? '' : ` · ${(o.customerName || 'Guest').split(' ')[0]}`;
  const pay = staffPaymentLabel(o);
  const day = o.createdAt.toISOString().slice(0, 10);
  return [
    `${o.orderNumber}`,
    `  ${queueLabel} · ${o.status}`,
    `  ${pay} · ₹${Math.round(Number(o.total))}${cust} · ${day}`,
  ].join('\n');
}

export function staffListRowDescription(o: StaffOrderWhatsAppRow, queueLabel: string): string {
  const pay = staffPaymentLabel(o);
  return `${queueLabel} · ${pay}`.slice(0, 72);
}
