/** Plant-side links when fulfilling a child inter-company PO (internal sale + gate; auto depot delivery). */
export type IcPoPrefillLine = {
  variantId: string;
  productName: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityPlantBilled?: number;
  quantityPlantDispatched?: number;
  rate: number;
};

export type IcPoPrefillOrder = {
  id: string;
  poNo: string;
  buyerLegalEntityId?: string | null;
  warehouseId?: string;
  lines?: IcPoPrefillLine[];
};

export function icPoRemainingQty(line: IcPoPrefillLine) {
  return Math.max(0, line.quantityOrdered - line.quantityReceived);
}

/** Plant step 2 — qty still to send to child depot after internal sale. */
export function icPoRemainingPlantDispatchQty(line: IcPoPrefillLine) {
  const billed = line.quantityPlantBilled ?? 0;
  const dispatched = line.quantityPlantDispatched ?? 0;
  if (billed > 0) return Math.max(0, billed - dispatched);
  return icPoRemainingQty(line);
}

export type IcPoWorkflowRef = {
  id: string;
  poNo: string;
  buyerLegalEntityId?: string | null;
  warehouseId?: string;
};

export function icPoInternalSaleHref(po: IcPoWorkflowRef) {
  const q = new URLSearchParams();
  if (po.buyerLegalEntityId) q.set('buyerLegalEntityId', po.buyerLegalEntityId);
  q.set('icPoId', po.id);
  q.set('icPoNo', po.poNo);
  return `/manufacturing/sales/internal/new?${q}`;
}

export function icPoPlantDeskHref(po: IcPoWorkflowRef | { id: string }) {
  return `/manufacturing/trade/internal-orders/${po.id}`;
}

/** @deprecated Child IC-PO never uses Stock transfers UI — use fulfilment desk + gate. */
export function icPoStockTransferHref(po: IcPoWorkflowRef) {
  return icPoPlantDeskHref(po);
}
