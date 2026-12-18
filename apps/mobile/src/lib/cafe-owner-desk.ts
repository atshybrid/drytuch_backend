import type { OwnerBusinessDeskData } from '../components/cafe/CafeOwnerBusinessDesk';

export const EMPTY_OWNER_BUSINESS_DESK: OwnerBusinessDeskData = {
  treasury: { drawer: 0, officeCash: 0, bank: 0, ledgerReady: true },
  pendingApprovals: { total: 0, handover: 0, expense: 0, deposit: 0 },
  salesByPayment: {},
  lowStockItems: [],
  openCounterShifts: [],
};

export function salesByPaymentFromBills(
  bills: Array<{ payMethod?: string; total?: number }>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of bills) {
    const key = String(b.payMethod ?? 'CASH');
    out[key] = Math.round(((out[key] ?? 0) + Number(b.total ?? 0)) * 100) / 100;
  }
  return out;
}

export function mergeOwnerBusinessDesk(
  apiDesk: OwnerBusinessDeskData | undefined,
  bills: Array<{ payMethod?: string; total?: number }> | undefined,
): OwnerBusinessDeskData {
  const base = apiDesk ?? { ...EMPTY_OWNER_BUSINESS_DESK };
  const salesByPayment =
    apiDesk?.salesByPayment && Object.keys(apiDesk.salesByPayment).length > 0
      ? apiDesk.salesByPayment
      : salesByPaymentFromBills(bills ?? []);
  return {
    ...base,
    salesByPayment,
    lowStockItems: apiDesk?.lowStockItems ?? [],
    openCounterShifts: apiDesk?.openCounterShifts ?? [],
    pendingApprovals: apiDesk?.pendingApprovals ?? EMPTY_OWNER_BUSINESS_DESK.pendingApprovals,
    treasury: apiDesk?.treasury ?? EMPTY_OWNER_BUSINESS_DESK.treasury,
  };
}
