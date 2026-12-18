// ONE adapter. counter.state: locked | closed | open | done (see types.ts).
import { useCallback, useEffect, useState } from 'react';
import { BillerHomeData, Cash } from './types';

export function useBillerHomeAdapter(api: { home: () => Promise<any>; openCounter: (opening: number, cash: Cash) => Promise<void>; closeCounter: (counted: number, cash: Cash, managerId: string) => Promise<void> }) {
  const [data, setData] = useState<BillerHomeData | null>(null);
  const load = useCallback(async () => {
    const r = await api.home(); const now = new Date(), h = now.getHours();
    const state = !r.attendance.checkInTime ? 'locked' : r.counter.closedAt ? (r.counter.handover?.receivedAt ? 'done' : 'pending') : r.counter.isOpen ? 'open' : 'closed';
    setData({
      user: { name: r.user.firstName + ' ' + r.user.secondName, branchLabel: r.branch.code + '-' + r.branch.name, photoUrl: r.user.photoUrl, faceVerifiedToday: !!r.attendance.faceVerified },
      greeting: h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening',
      attendance: { checkedIn: !!r.attendance.checkInTime, time: r.attendance.checkInTime, onTime: !r.attendance.late, shiftStart: r.shift.start, shiftEnd: r.shift.end },
      counter: { state, since: r.counter.openedAt, closedAt: r.counter.closedAt, closeDiff: r.counter.closeDifference,
        handover: r.counter.handover && { amount: r.counter.handover.amount, sentAt: r.counter.handover.sentAt, receivedAt: r.counter.handover.receivedAt, manager: { id: String(r.counter.handover.manager.id), name: r.counter.handover.manager.name, role: r.counter.handover.manager.role, photoUrl: r.counter.handover.manager.photoUrl } }, openingCash: r.counter.openingCash ?? 0, yesterdayClosed: r.counter.yesterdayClosingCash ?? 0 },
      sales: { total: r.sales.total,
        bills: r.sales.bills.map((b: any) => ({ id: String(b.id), label: 'Bill #' + b.number, amount: b.amount, time: b.time, mode: b.paymentMode,
          items: (b.lines || []).map((l: any) => ({ name: l.itemName, amount: l.amount })) })) },
      managers: r.managers.map((m: any) => ({ id: String(m.id), name: m.name, role: m.role, photoUrl: m.photoUrl })),
      nowHour: h + now.getMinutes() / 60,
    });
  }, []);
  useEffect(() => { load(); }, [load]);
  return { data, reload: load,
    openCounter: async (o: number, c: Cash) => { await api.openCounter(o, c); await load(); },
    closeCounter: async (t: number, c: Cash, managerId: string) => { await api.closeCounter(t, c, managerId); await load(); },   // creates the handover REQUEST; manager confirms on their app
    refresh: load };  // call on push 'manager received cash', or poll every 15s while counter.state = 'pending'
}
