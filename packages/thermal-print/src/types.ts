import { DEFAULT_FG_LABEL_LAYOUT, type FgLabelLayout } from './fg-unit-label';

export type PaperWidth = '58mm' | '80mm';

export type { FgLabelLayout };

export type ThermalPrintMeta = {
  businessName: string;
  displayName?: string;
  address?: string | null;
  /** Indian state name or code (KA, Telangana, etc.) — thank-you language. */
  state?: string | null;
  gstin?: string | null;
  phone?: string | null;
  foodLicenseNo?: string | null;
  /** Retail outlet code on printed invoice header. */
  branchCode?: string | null;
  /** Child company legal name (invoice header when useLegalName). */
  legalEntityName?: string | null;
  /** Counter / biller shown on invoice. */
  billerName?: string | null;
  /** Branch logo URL (web / future raster print). */
  logoUrl?: string | null;
};

export type ThermalBillLine = {
  productName: string;
  quantity: number;
  rate: number;
  lineTotal?: number;
  lotNo?: string | null;
  /** Production / lot batch no. (shown on invoice; defaults to lotNo). */
  batchNo?: string | null;
  expiryDate?: string | null;
  gstPercent?: number;
};

export type ThermalBillReceipt = {
  billNo: string;
  billDate: string;
  customerName?: string | null;
  paymentMode?: string | null;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  /** Retail coupon / code discount (shown before total). */
  couponDiscountAmount?: number;
  couponDiscountLabel?: string;
  lines: ThermalBillLine[];
  footerNote?: string;
  /** Cashier / biller name on printed invoice. */
  billerName?: string | null;
  /** INCLUSIVE = shelf/MRP prices include GST (branch retail default). */
  gstTreatment?: 'INCLUSIVE' | 'EXCLUSIVE' | string;
};

export type PrinterDevice = {
  name: string;
  address: string;
};

export type PrinterConfig = {
  enabled: boolean;
  autoPrintOnBill: boolean;
  paperWidth: PaperWidth;
  /** MRP / FG sticker roll (width × height mm). */
  fgLabelLayout: FgLabelLayout;
  /** Counter / customer bill Bluetooth printer. */
  deviceAddress?: string;
  deviceName?: string;
  /** When true, KOT prints to `kotDeviceAddress` instead of bill printer. */
  dualBluetoothPrinters?: boolean;
  kotDeviceAddress?: string;
  kotDeviceName?: string;
};

export const DEFAULT_PRINTER_CONFIG: PrinterConfig = {
  enabled: true,
  autoPrintOnBill: true,
  paperWidth: '58mm',
  fgLabelLayout: DEFAULT_FG_LABEL_LAYOUT,
};
