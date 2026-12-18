import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError } from '@gumasta/mobile-api';
import { manufacturingApi } from '../../lib/api';
import { formatIstDateTime, todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { salesPeriodForPreset } from '../../screens/manufacturing/sales/sales-report-period';
import { approvalReason, refundVia } from './returnRules';
import type {
  PayMode,
  Policy,
  RefundMethod,
  ReturnRecord,
  SalesReturnData,
  SoldBill,
  SubmitResult,
  SubmitReturn,
} from './types';

type MfgSaleReturnApi = typeof manufacturingApi & {
  searchRetailBillsForReturn: (
    retailBranchId: string,
    params?: { query?: string; limit?: number },
  ) => ReturnType<typeof manufacturingApi.listRetailSaleReturns>;
  createRetailSaleReturn: (
    billId: string,
    body: Record<string, unknown>,
  ) => ReturnType<typeof manufacturingApi.createRetailSaleReturn>;
};

const mfg = manufacturingApi as MfgSaleReturnApi;

function mapPayMode(raw?: string): PayMode {
  const u = (raw ?? 'CASH').toUpperCase();
  if (u.includes('UPI')) return 'UPI';
  if (u.includes('CARD')) return 'Card';
  return 'Cash';
}

function mapRefundMode(method: RefundMethod, billMode: PayMode): string {
  if (method === 'cash') return 'CASH';
  if (method === 'credit') return 'UPI';
  if (method === 'exchange') return 'UPI';
  if (billMode === 'UPI') return 'UPI';
  if (billMode === 'Card') return 'BANK';
  return 'CASH';
}

function billNoDisplay(billNo: string) {
  const t = billNo.trim();
  return t.startsWith('#') ? t : t;
}

export function useCustomerSalesReturnAdapter(opts: {
  retailBranchId: string | undefined;
  policy: Policy;
  canAutoApprove: boolean;
}) {
  const [data, setData] = useState<SalesReturnData | null>(null);
  const [returnedByLine, setReturnedByLine] = useState<Map<string, number>>(new Map());
  const todayISO = todayIso();

  const emptyData = useCallback(
    (): SalesReturnData => ({
      todayISO,
      policy: opts.policy,
      recentBills: [],
      todayReturns: [],
    }),
    [opts.policy, todayISO],
  );

  const load = useCallback(async (searchQuery?: string) => {
    if (!opts.retailBranchId) {
      setData(emptyData());
      return;
    }
    const branchId = opts.retailBranchId;
    const returnedMap = new Map<string, number>();
    const q = searchQuery?.trim();

    try {
      let recentRows: Array<Record<string, unknown>> = [];
      try {
        const searchRes = await mfg.searchRetailBillsForReturn(branchId, {
          query: q && q.length >= 2 ? q : undefined,
          limit: 50,
        });
        recentRows = unwrapData<{ bills?: Array<Record<string, unknown>> }>(searchRes.data).bills ?? [];
      } catch {
        recentRows = [];
      }
      if (!recentRows.length) {
        try {
          const period = salesPeriodForPreset('month');
          const reportRes = await mfg.retailBranchSalesReport(branchId, {
            from: period.from,
            to: period.to,
          });
          recentRows = unwrapData<{ bills?: Array<Record<string, unknown>> }>(reportRes.data).bills ?? [];
        } catch {
          recentRows = [];
        }
      }

      let returnsRaw: Array<Record<string, unknown>> = [];
      try {
        const returnsRes = await mfg.listRetailSaleReturns(branchId);
        returnsRaw = unwrapData<{ returns?: Array<Record<string, unknown>> }>(returnsRes.data).returns ?? [];
      } catch {
        returnsRaw = [];
      }

      for (const r of returnsRaw) {
        const status = String(r.status ?? '');
        if (status === 'REJECTED') continue;
        const lines = (r.lines as Array<Record<string, unknown>>) ?? [];
        for (const ln of lines) {
          const lid = String(ln.supplyBillLineId ?? '');
          if (!lid) continue;
          const q = Number(ln.quantityReturned ?? 0);
          returnedMap.set(lid, (returnedMap.get(lid) ?? 0) + q);
        }
      }
      setReturnedByLine(returnedMap);

      const recentBills: SoldBill[] = recentRows.map((b) => {
        const createdAt = b.createdAt != null ? String(b.createdAt) : '';
        const billDate = String(b.billDate ?? '').slice(0, 10);
        const phone = b.customerPhone != null ? String(b.customerPhone) : undefined;
        return {
          id: String(b.id),
          no: billNoDisplay(String(b.billNo ?? '—')),
          dateISO: billDate || todayISO,
          time: createdAt ? formatIstDateTime(createdAt).split(',')[1]?.trim() ?? '' : '',
          customer: String(b.customerName ?? 'Walk-in customer'),
          phone,
          mode: mapPayMode(b.paymentMode != null ? String(b.paymentMode) : undefined),
          lines: [],
          lineCount: b.lineCount != null ? Number(b.lineCount) : undefined,
          total: Number(b.grandTotal ?? 0),
        };
      });

      const todayReturns: ReturnRecord[] = returnsRaw
        .filter((r) => {
          const d = String(r.createdAt ?? '').slice(0, 10);
          return d === todayISO;
        })
        .map((r) => {
          const st = String(r.status ?? '');
          const status: ReturnRecord['status'] =
            st === 'REFUNDED' ? 'refunded' : st === 'REJECTED' ? 'rejected' : 'pending';
          const mode =
            r.refundMode != null
              ? String(r.refundMode)
              : /Requested refund:\s*(\w+)/i.exec(String(r.notes ?? ''))?.[1] ?? '—';
          return {
            id: String(r.id),
            no: String(r.returnNo ?? ''),
            billNo: billNoDisplay(String(r.billNo ?? '')),
            time: formatIstDateTime(String(r.createdAt ?? '')).split(',')[1]?.trim() ?? '',
            amount: Number(r.refundTotal ?? 0),
            via: mode,
            status,
          };
        });

      setData({
        todayISO,
        policy: opts.policy,
        recentBills,
        todayReturns,
      });
    } catch {
      setData(emptyData());
    }
  }, [opts.retailBranchId, opts.policy, todayISO, emptyData]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolveBill = useCallback(
    async (billId: string): Promise<SoldBill | null> => {
      const res = await mfg.getSupplyBill(billId);
      const payload = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
      const bill = payload.bill;
      if (!bill) return null;
      const rawLines = (bill.lines as Array<Record<string, unknown>>) ?? [];
      const createdAt = bill.createdAt != null ? String(bill.createdAt) : '';
      const billDate = String(bill.billDate ?? '').slice(0, 10);
      const billLineGross = rawLines.reduce((s, l) => s + Number(l.lineTotal ?? 0), 0);
      const grandTotal = Number(bill.grandTotal ?? 0);
      const paidFactor =
        billLineGross > 0 ? Math.min(1, Math.max(0, grandTotal / billLineGross)) : 1;
      const lines = rawLines.map((l) => {
        const id = String(l.id);
        const qtySold = Number(l.quantity ?? 0);
        const lineTotal = Number(l.lineTotal ?? 0);
        const effectiveLineTotal = lineTotal * paidFactor;
        const unitPrice = qtySold > 0 ? effectiveLineTotal / qtySold : Number(l.rate ?? 0) * paidFactor;
        return {
          id,
          name: String(l.productName ?? 'Item'),
          unitPrice: Math.round(unitPrice * 100) / 100,
          qtySold,
          qtyReturned: returnedByLine.get(id) ?? 0,
        };
      });
      return {
        id: String(bill.id),
        no: billNoDisplay(String(bill.billNo ?? '—')),
        dateISO: billDate || todayISO,
        time: createdAt ? formatIstDateTime(createdAt).split(',')[1]?.trim() ?? '' : '',
        customer: String(bill.customerName ?? 'Walk-in customer'),
        mode: mapPayMode(bill.paymentMode != null ? String(bill.paymentMode) : undefined),
        lines,
        total: grandTotal,
      };
    },
    [returnedByLine, todayISO],
  );

  const submit = useCallback(
    async (p: SubmitReturn, bill: SoldBill): Promise<SubmitResult> => {
      if (!opts.retailBranchId) throw new Error('No branch');
      const qty: Record<string, number> = {};
      for (const l of p.lines) qty[l.lineId] = l.qty;
      const needsApproval = Boolean(approvalReason(bill, qty, p.method, todayISO, opts.policy));
      const refundMode = mapRefundMode(p.method, bill.mode);
      const noteParts = [
        p.addBackToStock ? 'Restock: yes' : 'Restock: write-off',
        p.method === 'credit' ? 'Store credit requested' : '',
        `Requested refund: ${refundMode}`,
      ].filter(Boolean);

      let res: Awaited<ReturnType<typeof mfg.createRetailSaleReturn>>;
      try {
        res = await mfg.createRetailSaleReturn(p.billId, {
          returnType: p.method === 'exchange' ? 'EXCHANGE' : 'RETURN',
          reason: p.reason,
          notes: noteParts.join(' · '),
          lines: p.lines.map((l) => ({
            supplyBillLineId: l.lineId,
            quantityReturned: Number(l.qty),
          })),
        });
      } catch (e) {
        const msg =
          e instanceof ApiError
            ? e.errors?.join('\n') || e.message
            : e instanceof Error
              ? e.message
              : 'Create return failed';
        throw new Error(msg);
      }
      const created = unwrapData<{ return?: Record<string, unknown> }>(res.data).return;
      if (!created?.id) {
        throw new Error('Server did not return a return record. Check API is running and try again.');
      }
      const returnId = created?.id != null ? String(created.id) : '';
      const returnNo = String(created?.returnNo ?? 'SR');
      const amount = Number(created?.refundTotal ?? 0);
      const via = refundVia(bill, p.method);

      let pendingApproval = needsApproval || !opts.canAutoApprove;
      if (!needsApproval && opts.canAutoApprove && returnId) {
        try {
          await mfg.approveRetailSaleReturn(returnId, { refundMode });
          pendingApproval = false;
        } catch {
          pendingApproval = true;
        }
      }

      await load();
      return {
        no: returnNo,
        amount,
        via,
        pendingApproval,
      };
    },
    [opts.canAutoApprove, opts.policy, opts.retailBranchId, todayISO, load],
  );

  return useMemo(
    () => ({ data, reload: load, resolveBill, submit }),
    [data, load, resolveBill, submit],
  );
}
