export type CashDiscountPreview = {
  eligible?: boolean;
  daysSinceBill?: number;
  slabName?: string;
  discountPercent?: number;
  balanceDue?: number;
  netCollect?: number;
  discount?: {
    cashDiscountTotal?: number;
    cashDiscountTaxable?: number;
    cashDiscountTax?: number;
    invoiceGrandTotal?: number;
  };
};

export type SettlementPreview = {
  mode?: 'discount' | 'interest' | 'standard';
  daysSinceBill?: number;
  slabName?: string;
  discountPercent?: number;
  discountAmount?: number;
  balanceDue?: number;
  netCollect?: number;
  interestAmount?: number;
  interestDays?: number;
  annualRatePercent?: number;
  totalDue?: number;
  cashDiscount?: CashDiscountPreview;
};

export type SupplyBill = {
  id: string;
  billNo: string;
  billDate?: string;
  partnerId?: string | null;
  customerName?: string;
  saleChannel?: string;
  paymentMode: string;
  subtotal?: number;
  taxAmount?: number;
  grandTotal: number;
  balanceDue: number;
  amountPaid: number;
  paidPercent?: number;
  paymentCount?: number;
  status: string;
  dueDate?: string;
  gstInvoiceNo?: string;
  isOverdue?: boolean;
  paymentStatus?: string;
  pendingPaymentAmount?: number;
  cashDiscountPreview?: CashDiscountPreview;
  gatePass?: {
    passNo: string;
    status: string;
    qrToken?: string;
    exitAt?: string | null;
    vehicleNo?: string | null;
    driverName?: string | null;
  } | null;
};

export type PendingPayment = {
  id: string;
  supplyBillId?: string;
  billNo: string;
  customerName?: string;
  amount: number;
  paymentMode?: string;
  transactionRef?: string;
  documentUrl?: string;
  documentName?: string;
  notes?: string;
  billBalanceDue: number;
};

export const SALES_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'invoiced', label: 'Invoiced' },
] as const;

export function formatSalesDate(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function payModeLabel(mode: string) {
  const map: Record<string, string> = {
    CASH: 'Cash',
    CREDIT: 'Credit',
    UPI: 'UPI',
    BANK: 'Bank',
  };
  return map[mode] ?? mode;
}

export function customerKey(b: SupplyBill) {
  return b.partnerId || b.customerName?.trim() || 'walk-in';
}

export function billPendingApproval(b: SupplyBill) {
  return Number(b.pendingPaymentAmount) > 0;
}

export function billCollectable(b: SupplyBill) {
  return (
    b.balanceDue > 0 &&
    b.status !== 'INVOICED' &&
    b.status !== 'CANCELLED' &&
    !billPendingApproval(b)
  );
}

export function billDaysLeft(b: SupplyBill) {
  if (!b.dueDate || b.balanceDue <= 0) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(b.dueDate);
  due.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function daysLeftLabel(days: number | null, isOverdue?: boolean) {
  if (days == null) return null;
  if (days < 0 || isOverdue) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return '1 day left';
  return `${days}d left`;
}

export function filterSupplyBills(bills: SupplyBill[], filter: string) {
  if (filter === 'open') {
    return bills.filter(
      (b) => b.balanceDue > 0 && (b.status === 'OPEN' || b.status === 'PARTIALLY_PAID'),
    );
  }
  return bills;
}

export function billQueryParams(filter: string) {
  if (filter === 'overdue') return { overdue: true };
  if (filter === 'invoiced') return { status: 'INVOICED' };
  return {};
}
