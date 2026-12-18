import { notifyMfgDeskAlert, type MfgDeskNotifyChannel, type MfgDeskNotifyRoute } from './mfg-desk-notify';

export type OwnerAlertKind = 'expense' | 'stock' | 'ic_po' | 'sales';

const KIND_CHANNEL: Record<OwnerAlertKind, MfgDeskNotifyChannel> = {
  expense: 'mfg-expense-approval',
  stock: 'mfg-owner-alerts',
  ic_po: 'mfg-owner-alerts',
  sales: 'mfg-owner-alerts',
};

const KIND_ROUTE: Record<OwnerAlertKind, MfgDeskNotifyRoute> = {
  expense: { target: 'BranchTabs', tab: 'BranchHome' },
  stock: { target: 'OwnerStockRequests' },
  ic_po: { target: 'OwnerInterCompanyPo' },
  sales: { target: 'BranchTabs', tab: 'BranchHome' },
};

/** Local push — expenses, stock requests, inter-company POs, new today sales. */
export async function notifyOwnerAlert(
  userId: string,
  kind: OwnerAlertKind,
  title: string,
  body: string,
  fingerprint: string,
): Promise<void> {
  await notifyMfgDeskAlert({
    userId,
    channel: KIND_CHANNEL[kind],
    title,
    body,
    route: KIND_ROUTE[kind],
    kind: `owner_${kind}`,
    dedupeKey: `owner_${kind}`,
    fingerprint,
  });
}
