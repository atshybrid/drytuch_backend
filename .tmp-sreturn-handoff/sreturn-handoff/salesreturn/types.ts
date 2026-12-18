// Data contract (customer sales return at the billing counter). Map existing bill / return / refund APIs in ONE adapter.
export type PayMode = 'Cash' | 'UPI' | 'Card';
export type BillLine = { id: string; name: string; unitPrice: number; qtySold: number; qtyReturned: number };      // name "Litchi Honey 500g" (title case)
export type SoldBill = { id: string; no: string; dateISO: string; time: string; customer: string; phone?: string; mode: PayMode; lines: BillLine[] };
export type Reason = 'Damaged' | 'Expired' | 'Quality issue' | 'Changed mind' | 'Wrong item';
export const REASONS: { reason: Reason; resellable: boolean }[] = [{ reason: 'Damaged', resellable: false }, { reason: 'Expired', resellable: false }, { reason: 'Quality issue', resellable: false }, { reason: 'Changed mind', resellable: true }, { reason: 'Wrong item', resellable: true }];
export type RefundMethod = 'original' | 'cash' | 'credit' | 'exchange';
export type Policy = { returnWindowDays: number; cashRefundLimit: number; approverName: string; approverRole: string };   // 7 days, 1000, "Ramesh Kumar"
export type ReturnRecord = { id: string; no: string; billNo: string; time: string; amount: number; via: string; status: 'refunded' | 'pending' | 'rejected' };
export type SalesReturnData = { todayISO: string; policy: Policy; recentBills: SoldBill[]; todayReturns: ReturnRecord[] };
export type SubmitReturn = { billId: string; lines: { lineId: string; qty: number }[]; reason: Reason; addBackToStock: boolean; method: RefundMethod };
export type SubmitResult = { no: string; amount: number; via: string; pendingApproval: boolean };    // CN-0212 or REQ-0043
