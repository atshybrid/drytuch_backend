/** Thermal invoice data contract — no React Native imports. */
export type InvoicePaperWidth = 58 | 80;

export type LogoBitmap = { w: number; h: number; data: Uint8Array };

export type InvoiceItem = {
  name: string;
  variation?: string;
  qty: number;
  unit?: string;
  mrp: number;
  discount?: number;
  gstRate: number;
  hsn?: string;
  batch?: string;
  expiry?: string;
};

export type InvoiceSeller = {
  legalName?: string;
  branchName: string;
  address: string;
  phone?: string;
  gstin?: string;
  fssai?: string;
  logo?: Partial<Record<InvoicePaperWidth, LogoBitmap>>;
};

export type InvoicePayment = { mode: 'Cash' | 'UPI' | 'Card' | 'Credit'; amount: number };

export type InvoiceData = {
  invoiceNo: string;
  barcodeValue?: string;
  dateTime: string;
  biller: string;
  customer?: { name?: string; phone?: string };
  seller: InvoiceSeller;
  items: InvoiceItem[];
  payments: InvoicePayment[];
  /** Bill-level retail coupon line on summary (code + amount). */
  billDiscount?: { label: string; amount: number };
  qrValue?: string;
  returnPolicy?: string;
};

export type InvoiceLayoutOptions = {
  paper: InvoicePaperWidth;
  showLogo: boolean;
  useLegalName: boolean;
  showBatchExpiry: boolean;
  showHsn: boolean;
  showGstSummary: boolean;
  showBarcode: boolean;
  showQr: boolean;
  showSavings: boolean;
};

export const DEFAULT_INVOICE_LAYOUT_OPTIONS: InvoiceLayoutOptions = {
  paper: 58,
  showLogo: true,
  useLegalName: true,
  showBatchExpiry: true,
  showHsn: false,
  showGstSummary: true,
  showBarcode: true,
  showQr: false,
  showSavings: true,
};

export type InvoiceOp =
  | { t: 'logo'; bitmap: LogoBitmap }
  | { t: 'line'; text: string; align?: 'left' | 'center' | 'right'; bold?: boolean; tall?: boolean }
  | { t: 'barcode'; value: string }
  | { t: 'qr'; value: string; caption?: string }
  | { t: 'feed'; n: number }
  | { t: 'cut' };
