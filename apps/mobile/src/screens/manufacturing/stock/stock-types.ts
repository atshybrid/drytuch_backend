import type { OutletLotOption } from '../sales/sale-types';

export type BranchStockItem = {
  variantId: string;
  productId?: string;
  productName: string;
  variantName?: string;
  sku?: string;
  brandName?: string;
  quantity: number;
  /** Sellable qty at outlet / counter godown */
  outletQuantity?: number;
  /** FG on-hand summed across all plant factory godowns */
  factoryQuantity?: number;
  uom?: string;
  lowStock: boolean;
  imageUrl?: string;
  mrp?: number | null;
  sellingPrice?: number | null;
  discountPercent?: number | null;
  lotNo?: string | null;
  outletLots?: OutletLotOption[];
  batchNo?: string | null;
  expiryDate?: string | null;
  productKind?: string;
  gstPercent?: number;
};

export type StockItem = BranchStockItem;

export type StockRequest = {
  id: string;
  requestNo?: string;
  status: string;
  stockTransferId?: string | null;
  stockTransferNo?: string | null;
  stockTransferStatus?: string | null;
  icPlantTransferStatus?: string | null;
  icPlantTransferNo?: string | null;
  lines?: Array<{ variantId: string; productName?: string; variantName?: string; quantity: number }>;
  dispatchLines?: Array<{
    variantId: string;
    productName?: string;
    variantName?: string;
    quantity: number;
    dispatchQty?: number;
    requestedQty?: number;
  }>;
  notes?: string | null;
  rejectedReason?: string | null;
  createdAt?: string;
  retailBranch?: { code?: string; name?: string } | null;
  /** Set when approval routed to a factory inter-company PO (child depot had no stock) */
  linkedInterCompanyPo?: { id: string; poNo: string; status: string } | null;
  receivedAt?: string | null;
  receiveReceipt?: {
    lines?: Array<{
      variantId?: string;
      productName?: string;
      dispatchedQty?: number;
      receivedQty?: number;
      damageQty?: number;
      goodQty?: number;
    }>;
    receivedAt?: string;
    partialFulfillment?: boolean;
    pendingQty?: number;
    requestedTotal?: number;
    receivedGoodTotal?: number;
  } | null;
  qtySummary?: {
    requestedTotal?: number;
    shippedToBranchTotal?: number;
    receivedGoodTotal?: number;
    pendingToBranch?: number;
    factoryPendingTotal?: number;
    isPartiallyReceived?: boolean;
  };
};

export type ReceiveLine = {
  variantId: string;
  productName: string;
  variantName?: string;
  imageUrl?: string;
  dispatchedQty: number;
  receivedQty: number;
  damageQty: number;
  damageNote: string;
  damagePhotos: Array<{ uri: string; name: string; type: string }>;
  saved: boolean;
};

export type BranchStockSummary = {
  skuCount: number;
  totalQuantity: number;
  outletTotalQuantity?: number;
  factoryTotalQuantity?: number;
  lowSkuCount: number;
  lowStockThreshold: number;
};
