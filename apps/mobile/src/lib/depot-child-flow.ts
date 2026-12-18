/** Child company depot — factory replenishment (IC-PO) vs outlet ops. */

export const DEPOT_FACTORY_FLOW = [
  {
    step: 1,
    tab: 'DepotStock' as const,
    title: 'Stock',
    action: 'Raise PO to plant',
    who: 'Child admin (mobile)',
    detail: 'Pick SKUs with low/out qty → send one IC-PO to main plant.',
  },
  {
    step: 2,
    tab: 'DepotPurchase' as const,
    title: 'Purchase',
    action: 'Plant bills (web)',
    who: 'Plant admin (web)',
    detail: 'Child IC-PO dispatch → internal sale to child company. Same PO — not a new order.',
  },
  {
    step: 3,
    tab: 'DepotPurchase' as const,
    title: 'Purchase',
    action: 'Plant transfer (web)',
    who: 'Plant admin (web)',
    detail: 'Stock transfer factory → your depot (MH-DEPOT). Until this, depot stock does not change.',
  },
  {
    step: 4,
    tab: 'DepotPurchase' as const,
    title: 'Purchase',
    action: 'Record inward',
    who: 'Child admin (mobile)',
    detail: 'Received qty + damage → updates same PO & adds depot stock.',
  },
] as const;

export const DEPOT_BRANCHES_HINT =
  'Outlet stock requests & depot→branch transfers. Factory PO inward is only under Purchase.';

export type DepotFactoryPoRow = {
  id: string;
  poNo: string;
  status: string;
  orderDate?: string;
  linkedTransferStatus?: string;
  linkedTransferId?: string;
  linkedTransferNo?: string;
  plantBilled?: boolean;
  plantBillNo?: string;
  lines?: Array<{
    productName: string;
    quantityOrdered: number;
    quantityReceived: number;
    quantityPlantBilled?: number;
    rate: number;
  }>;
};

export function transferReadyForInward(linkedTransferStatus?: string | null) {
  const st = linkedTransferStatus?.toUpperCase() ?? '';
  return st === 'DISPATCHED' || st === 'IN_TRANSIT';
}

export function poInwardProgress(po: DepotFactoryPoRow) {
  const lines = po.lines ?? [];
  const ordered = lines.reduce((s, l) => s + l.quantityOrdered, 0);
  const billed = lines.reduce((s, l) => s + (l.quantityPlantBilled ?? 0), 0);
  const inward = lines.reduce((s, l) => s + l.quantityReceived, 0);
  const readyInward = transferReadyForInward(po.linkedTransferStatus);
  const needsInward = readyInward && inward < ordered;
  return { ordered, billed, inward, readyInward, needsInward, complete: ordered > 0 && inward >= ordered };
}
