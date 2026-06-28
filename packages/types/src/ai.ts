export interface OcrRawLine {
  text: string;
  isLikelyItemLine: boolean;
}

export interface OcrRawTextResult {
  text: string;
  lines: OcrRawLine[];
  engine: string;
  lineCount: number;
}

export interface PurchaseLineDraft {
  productName: string;
  qty: number;
  rate?: number | null;
  amount?: number | null;
  barcode?: string | null;
  hsn?: string | null;
  uom?: string | null;
  matchedVariantId?: string | null;
  matchedProductName?: string | null;
  matchConfidence?: number;
}

export interface PurchaseDraft {
  vendorName?: string | null;
  vendorGstin?: string | null;
  invoiceNo?: string | null;
  invoiceDate?: string | null;
  lines: PurchaseLineDraft[];
  subtotal?: number | null;
  taxAmount?: number | null;
  grandTotal?: number | null;
  confidence: number;
  rawText?: string | null;
  ocrEngine?: string;
  matchedVendorId?: string | null;
  matchedVendorName?: string | null;
}

export type ProductMatchStatus = 'CONFIRMED' | 'AMBIGUOUS' | 'UNMATCHED';

export interface ProductMatchCandidate {
  variantId: string;
  productId: string;
  displayName: string;
  brandName?: string | null;
  sellingPrice?: number | null;
  mrp?: number | null;
  stockQty?: number | null;
  matchScore: number;
  matchedVia?: string;
}

export interface SalesLineDraft {
  productName: string;
  qty: number;
  rate?: number | null;
  amount?: number | null;
  uom?: string | null;
  barcode?: string | null;
  /** Set by Gemini when catalog match is confident */
  catalogVariantId?: string | null;
  /** Set by Gemini when multiple catalog items match */
  ambiguousVariantIds?: string[] | null;
  matchedVariantId?: string | null;
  matchedProductName?: string | null;
  mrp?: number | null;
  sellingPrice?: number | null;
  matchConfidence?: number;
  matchStatus?: ProductMatchStatus;
  spokenProductName?: string;
  candidates?: ProductMatchCandidate[];
  needsUserSelection?: boolean;
}

export interface SalesDraft {
  customerName?: string | null;
  invoiceDate?: string | null;
  lines: SalesLineDraft[];
  subtotal?: number | null;
  taxAmount?: number | null;
  grandTotal?: number | null;
  confidence: number;
  transcript?: string | null;
  correctedTranscript?: string | null;
  voiceEngine?: string;
  matchedCustomerId?: string | null;
  matchedCustomerName?: string | null;
  needsResolution?: boolean;
  ambiguousLineCount?: number;
}

export interface AiAssistantAnswer {
  answer: string;
  language: string;
  suggestedActions: string[];
  confidence: number;
}

export interface AiCapabilities {
  paddleOcr: boolean;
  whisper: boolean;
  gemini: boolean;
  aiServiceUrl: string;
}

export interface BusinessAiContext {
  tenantId: string;
  asOf: string;
  summary: {
    totalProducts: number;
    totalStockLines: number;
    totalStockQty: number;
    totalCustomers: number;
    totalVendors: number;
    partnersWithDues: number;
    totalOutstanding: number;
    overCreditCount: number;
    todayLedgerEntries: number;
    branchCount: number;
    warehouseCount: number;
  };
  dues: Array<{
    partnerId: string;
    name: string;
    outstanding: number;
    creditLimit: number;
    isOverCredit: boolean;
  }>;
  lowStock: Array<{
    productName: string;
    variantName: string;
    warehouseId: string;
    quantityOnHand: number;
  }>;
  recentMovements: Array<{
    entryType: string;
    productName: string;
    variantName: string;
    quantityIn: number;
    quantityOut: number;
    entryDate: string;
  }>;
}
