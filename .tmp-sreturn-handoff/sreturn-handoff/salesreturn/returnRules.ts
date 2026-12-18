// Pure rules. UI and backend validation must agree; the SERVER re-checks the same rules.
import { PayMode, Policy, RefundMethod, SoldBill } from './types';
export const daysOld = (b: SoldBill, todayISO: string) => Math.round((new Date(todayISO + 'T00:00:00').getTime() - new Date(b.dateISO + 'T00:00:00').getTime()) / 86400000);
export const isOutsideWindow = (b: SoldBill, todayISO: string, p: Policy) => daysOld(b, todayISO) > p.returnWindowDays;
export const billTotal = (b: SoldBill) => b.lines.reduce((a, l) => a + l.unitPrice * l.qtySold, 0);
export const qtyLeft = (l: { qtySold: number; qtyReturned: number }) => l.qtySold - l.qtyReturned;
export const refundAmount = (b: SoldBill, qty: Record<string, number>) => b.lines.reduce((a, l) => a + (qty[l.id] || 0) * l.unitPrice, 0);
export const units = (qty: Record<string, number>) => Object.values(qty).reduce((a, n) => a + n, 0);
export const refundVia = (b: SoldBill, m: RefundMethod): string => (m === 'original' ? b.mode : m === 'cash' ? 'Cash' : m === 'credit' ? 'Store credit' : 'Exchange');
/** Returns the reason text when manager approval is required, else null. Rule: bill older than window, OR a cash payout above the limit (cash payout = Cash method, or Original on a Cash bill). */
export function approvalReason(b: SoldBill, qty: Record<string, number>, m: RefundMethod, todayISO: string, p: Policy): string | null {
  if (isOutsideWindow(b, todayISO, p)) return `Bill is older than ${p.returnWindowDays} days`;
  const cashOut = m === 'cash' || (m === 'original' && (b.mode as PayMode) === 'Cash');
  return cashOut && refundAmount(b, qty) > p.cashRefundLimit ? `Cash refund above ₹${p.cashRefundLimit.toLocaleString('en-IN')}` : null;
}
