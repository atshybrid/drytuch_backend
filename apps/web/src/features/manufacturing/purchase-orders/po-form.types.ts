export type PoCategory = 'HONEY_PROCUREMENT' | 'PACKAGING';

export type PoRawProduct = {
  id: string;
  name: string;
  productKind: string;
  rawMaterialClass?: string | null;
  defaultVariantId: string | null;
  buyPrice: number | null;
  primaryUom: string | null;
  honeyVariety: string | null;
};

export type PoDraftLine = {
  key: string;
  variantId: string;
  productName: string;
  cansOrdered: string;
  estKgPerCan: string;
  quantity: string;
  rate: string;
};

export type PoFormValues = {
  poCategory: PoCategory;
  supplierId: string;
  warehouseId: string;
  orderDate: string;
  advanceAmount: string;
  notes: string;
  lines: PoDraftLine[];
};

export type PurchaseOrderRecord = {
  id: string;
  poNo: string;
  status: string;
  poCategory?: string;
  supplierName?: string;
  warehouseId: string;
  totalAmount?: number;
  orderDate?: string;
  lines?: Array<{
    tenantProductVariantId: string;
    productName: string;
    quantityOrdered: number;
    rate: number;
    cansOrdered?: number | null;
    estKgPerCan?: number | null;
  }>;
};

export const PO_CATEGORIES = [
  { id: 'HONEY_PROCUREMENT' as const, label: 'Raw honey (farmer / vendor)' },
  { id: 'PACKAGING' as const, label: 'Packaging (bottle, cap, label)' },
] as const;

export const PO_FORM_STEPS = [
  { id: 'header', label: 'Header' },
  { id: 'items', label: 'Items' },
  { id: 'review', label: 'Review' },
] as const;
