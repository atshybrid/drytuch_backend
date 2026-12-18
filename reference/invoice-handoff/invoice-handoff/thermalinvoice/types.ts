// Thermal invoice data contract. Pure TypeScript: no React Native imports, so the same code runs in the app, in tests and in the HTML preview.
export type PaperWidth = 58 | 80;                                  // 2 inch = 58 mm roll (384 dots, 32 chars), 3 inch = 80 mm roll (576 dots, 48 chars)
export type LogoBitmap = { w: number; h: number; data: Uint8Array };  // 1 bit per pixel, row-major, ceil(w/8) bytes per row, bit 1 = black
export type InvoiceItem = {
  name: string;               // "Litchi Honey"
  variation?: string;         // "500 g", printed as "Litchi Honey (500 g)"
  qty: number; unit?: string; // 2, "pcs"
  mrp: number;                // price per unit INCLUDING GST
  discount?: number;          // total discount on this line, rupees
  gstRate: number;            // 0 | 5 | 12 | 18 | 28
  hsn?: string; batch?: string; expiry?: string;   // expiry "04/28"
};
export type Seller = { legalName?: string; branchName: string; address: string; phone?: string; gstin?: string; fssai?: string; logo?: Partial<Record<PaperWidth, LogoBitmap>> };
export type Payment = { mode: 'Cash' | 'UPI' | 'Card' | 'Credit'; amount: number };
export type InvoiceData = {
  invoiceNo: string;          // "INV-20119-001031"
  barcodeValue?: string;      // default: digits of invoiceNo (numeric Code128-C is short enough for 58 mm)
  dateTime: string;           // preformatted in branch timezone: "28/10/2026 12:41"
  biller: string;
  customer?: { name?: string; phone?: string };
  seller: Seller; items: InvoiceItem[]; payments: Payment[];
  qrValue?: string;           // e-bill link or UPI deep link
  returnPolicy?: string;
};
export type InvoiceOptions = { paper: PaperWidth; showLogo: boolean; useLegalName: boolean; showBatchExpiry: boolean; showHsn: boolean; showGstSummary: boolean; showBarcode: boolean; showQr: boolean; showSavings: boolean };
export const DEFAULT_OPTIONS: InvoiceOptions = { paper: 58, showLogo: true, useLegalName: true, showBatchExpiry: true, showHsn: false, showGstSummary: true, showBarcode: true, showQr: true, showSavings: true };
// Layout ops. Every text op is ALREADY wrapped and padded to the paper's column count, so preview and printer always match.
export type Op =
  | { t: 'logo'; bitmap: LogoBitmap }
  | { t: 'line'; text: string; align?: 'left' | 'center' | 'right'; bold?: boolean; tall?: boolean }   // tall = double height, same width
  | { t: 'barcode'; value: string }
  | { t: 'qr'; value: string; caption?: string }
  | { t: 'feed'; n: number }
  | { t: 'cut' };
