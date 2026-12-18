// ONE adapter. Map our bills / returns / refund APIs. recentBills = bills of the last 30 days for this branch (search is client-side on this list; for older bills add a server search by bill no / phone).
import { useCallback, useEffect, useState } from 'react';
import { SalesReturnData, SubmitResult, SubmitReturn } from './types';

export function useSalesReturnAdapter(api: { policy: () => Promise<any>; bills: (days: number) => Promise<any[]>; todayReturns: () => Promise<any[]>; submitReturn: (p: SubmitReturn) => Promise<any> }) {
  const [data, setData] = useState<SalesReturnData | null>(null);
  const load = useCallback(async () => {
    const [pol, bills, rets] = await Promise.all([api.policy(), api.bills(30), api.todayReturns()]);
    setData({ todayISO: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
      policy: { returnWindowDays: pol.returnWindowDays, cashRefundLimit: pol.cashRefundLimit, approverName: pol.approver.name, approverRole: pol.approver.role },
      recentBills: bills.map(b => ({ id: String(b.id), no: '#' + b.number, dateISO: b.date, time: b.time, customer: b.customerName || 'Walk-in', phone: b.customerPhone, mode: b.paymentMode, lines: b.lines.map((l: any) => ({ id: String(l.id), name: l.itemName, unitPrice: l.price, qtySold: l.qty, qtyReturned: l.returnedQty ?? 0 })) })),
      todayReturns: rets.map(r => ({ id: String(r.id), no: r.number, billNo: '#' + r.billNumber, time: r.time, amount: r.amount, via: r.via, status: r.status })) });
  }, []);
  useEffect(() => { load(); }, [load]);
  return { data, reload: load, submit: async (p: SubmitReturn): Promise<SubmitResult> => { const r = await api.submitReturn(p); await load(); return { no: r.number, amount: r.amount, via: r.via, pendingApproval: r.status === 'pending' }; } };
}
