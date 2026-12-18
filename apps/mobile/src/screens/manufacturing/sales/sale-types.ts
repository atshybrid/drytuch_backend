export type SaleStep = 'items' | 'review' | 'payment';

export type PaymentMode = 'CASH' | 'UPI' | 'BANK';

export type OutletLotOption = {
  productionBatchId: string;
  batchNo: string;
  lotNo?: string;
  expiryDate?: string | null;
  quantityRemaining: number;
};

export type CatalogProduct = {
  variantId: string;
  name: string;
  productKind: string;
  rate: number;
  mrp?: number;
  gst: number;
  stock: number;
  factoryStock?: number;
  imageUrl?: string;
  barcode?: string;
  sku?: string;
  lotNo?: string | null;
  expiryDate?: string | null;
  outletLots?: OutletLotOption[];
};

export type CartLine = {
  variantId: string;
  name: string;
  qty: number;
  rate: number;
  gst: number;
  lotNo?: string | null;
  expiryDate?: string | null;
  productionBatchId?: string | null;
};

export type SaleCustomer = {
  kind: 'walkin' | 'existing';
  partnerId?: string;
  name: string;
  mobile?: string;
  state?: string;
};
