// ONE adapter. Map our stock + return APIs here. Status mapping: pending = submitted, waiting admin approval; approved = admin approved, depot not yet received; received = depot received (stock moved); rejected.
import { useCallback, useEffect, useState } from 'react';
import { ReturnData, SubmitPayload } from './types';

export function useReturnAdapter(api: { onHand: () => Promise<any[]>; myReturns: () => Promise<any[]>; approver: () => Promise<string>; submitReturn: (p: { lines: { itemId: string; qty: number }[]; reason: string; notes?: string }) => Promise<void> }) {
  const [data, setData] = useState<ReturnData | null>(null);
  const load = useCallback(async () => {
    const [items, rets, approverLabel] = await Promise.all([api.onHand(), api.myReturns(), api.approver()]);
    setData({
      approverLabel,
      items: items.map(i => ({ id: String(i.id), sku: i.sku, name: i.displayName ?? i.name, onHand: i.onHand })),
      returns: rets.map(r => ({ id: String(r.id), no: r.number, status: r.status, when: r.whenLabel, by: r.approvalNote, rejectReason: r.rejectReason, lines: r.lines.map((l: any) => ({ name: l.itemName, qty: l.qty })) })),
    });
  }, []);
  useEffect(() => { load(); }, [load]);
  return { data, reload: load, submit: async (p: SubmitPayload) => { await api.submitReturn(p); await load(); } };
}
