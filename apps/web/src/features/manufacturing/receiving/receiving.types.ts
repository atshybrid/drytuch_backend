export type ReceivingPoLine = {
  tenantProductVariantId: string;
  productName: string;
  quantityOrdered: number;
  rate: number;
  cansOrdered?: number | null;
  estKgPerCan?: number | null;
};

export type ReceivingPurchaseOrder = {
  id: string;
  poNo: string;
  status: string;
  poCategory?: string;
  supplierId?: string;
  supplierName?: string;
  warehouseId: string;
  totalAmount?: number;
  orderDate?: string;
  lines?: ReceivingPoLine[];
};

export type GrnHoneyCan = {
  id: string;
  canNo: string;
  barcode: string;
  honeyTypeName: string | null;
  netWeightKg: number;
  lineAmount: number;
  ratePerKg: number | null;
  status: string;
  qcAt: string | null;
  variantId?: string;
};

export type GrnPackLine = {
  id: string;
  productName: string;
  tenantProductVariantId?: string;
  netWeight: number;
  acceptedQty: number;
  rate: number;
};

export type GrnRecord = {
  id: string;
  grnNo: string;
  status: string;
  purchaseOrderId?: string | null;
  supplierName?: string | null;
  receivedDate?: string;
  isHoneyReceive?: boolean;
  totalAmount?: number;
  totalKg?: number;
  canCount?: number;
  lineCount?: number;
  poNo?: string | null;
  poCategory?: string | null;
  honeyCans?: GrnHoneyCan[];
  lines?: GrnPackLine[];
};

export type HoneyCanDraft = {
  key: string;
  variantId: string;
  productName: string;
  canIndex: number;
  previewBarcode: string;
  poEstKg: number;
  poRate: number;
  grossWeightKg: string;
  tareWeightKg: string;
  netWeightKg: string;
  ratePerKg: string;
  weighed: boolean;
};

export type PackReceiveLine = {
  tenantProductVariantId: string;
  productName: string;
  orderedQty: number;
  previouslyReceived: number;
  receiveNow: string;
  declaredQty: string;
  acceptedQty: string;
  rejectedQty: string;
  rate: string;
  supplierLotNo: string;
};

export type ReceivedQtyByVariant = Record<string, number>;

export const HONEY_MOBILE_STEPS = [
  { id: 'po', label: 'PO' },
  { id: 'review', label: 'Review' },
  { id: 'weigh', label: 'Weigh' },
  { id: 'submit', label: 'Submit' },
] as const;

export const PACK_MOBILE_STEPS = [
  { id: 'po', label: 'PO' },
  { id: 'items', label: 'Items' },
  { id: 'review', label: 'Review' },
  { id: 'post', label: 'Post' },
] as const;
