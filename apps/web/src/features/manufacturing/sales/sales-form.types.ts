export type GstTreatment = 'INCLUSIVE' | 'EXCLUSIVE';
export type PaymentMode = 'CASH' | 'CREDIT' | 'UPI' | 'BANK';
export type BillingUnit = 'PCS' | 'CASE';

export type SalesCatalogItem = {
  variantId: string;
  productId: string;
  productCode: string;
  productName: string;
  variantName: string;
  sku: string;
  hsnCode: string;
  gstPercent: number;
  rate: number;
  stockOnHand: number;
  unitsPerCase: number;
  label: string;
};

export type SalesDraftLine = {
  key: string;
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  hsnCode: string;
  gstPercent: number;
  stockOnHand: number;
  unitsPerCase: number;
  billingUnit: BillingUnit;
  qty: string;
  rate: string;
};

export type SalesFormValues = {
  partnerId: string;
  customerName: string;
  paymentMode: PaymentMode;
  saleChannel: string;
  warehouseId: string;
  gstTreatment: GstTreatment;
  paymentTermsDays: string;
  advance: string;
  vehicleNo: string;
  driverName: string;
  lines: SalesDraftLine[];
};

export const SALES_FORM_STEPS = [
  { id: 'customer', label: 'Customer' },
  { id: 'items', label: 'Items' },
  { id: 'tax', label: 'Tax' },
  { id: 'payment', label: 'Payment' },
  { id: 'review', label: 'Review' },
] as const;
