export type PrintLayout =
  | 'A4_PORTRAIT'
  | 'A4_LANDSCAPE'
  | 'A5_PORTRAIT'
  | 'A5_LANDSCAPE';

export type GstTreatment = 'INCLUSIVE' | 'EXCLUSIVE';

export type MfgInvoiceConfig = {
  supplyBillLayout: PrintLayout;
  gstInvoiceLayout: PrintLayout;
  gatePassLayout: PrintLayout;
  defaultGstTreatment: GstTreatment;
  allowGstInvoiceOnCredit: boolean;
  showBankOnSupplyBill: boolean;
  showQrOnSupplyBill: boolean;
  supplyBillLegalNote: string;
  gstInvoiceLegalNote: string;
  gatePassFooterNote: string;
};

const DEFAULT_CONFIG: MfgInvoiceConfig = {
  supplyBillLayout: 'A5_LANDSCAPE',
  gstInvoiceLayout: 'A5_LANDSCAPE',
  gatePassLayout: 'A5_PORTRAIT',
  /** Retail counter / MRP prices are GST-inclusive unless tenant sets Excl. GST on invoice settings. */
  defaultGstTreatment: 'INCLUSIVE',
  allowGstInvoiceOnCredit: false,
  showBankOnSupplyBill: true,
  showQrOnSupplyBill: true,
  supplyBillLegalNote:
    'This is a SUPPLY BILL / DELIVERY NOTE — not a Tax Invoice under GST. Goods dispatched against this document. GST Tax Invoice issued separately as per company policy.',
  gstInvoiceLegalNote:
    'Tax Invoice issued under Section 31 of the CGST Act, 2017. E. & O.E.',
  gatePassFooterNote: 'Authorized exit — scan verified at gate. Goods once exited are not returnable without RGP.',
};

const LAYOUTS = new Set<PrintLayout>([
  'A4_PORTRAIT',
  'A4_LANDSCAPE',
  'A5_PORTRAIT',
  'A5_LANDSCAPE',
]);

export function parsePrintLayout(
  format?: string,
  orientation?: string,
  fallback: PrintLayout = 'A4_PORTRAIT',
): PrintLayout {
  if (format && LAYOUTS.has(format as PrintLayout)) return format as PrintLayout;
  const size = format === 'A5' ? 'A5' : 'A4';
  const orient = orientation === 'landscape' ? 'LANDSCAPE' : 'PORTRAIT';
  const key = `${size}_${orient}` as PrintLayout;
  return LAYOUTS.has(key) ? key : fallback;
}

export function parseInvoiceConfig(raw: unknown): MfgInvoiceConfig {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pickLayout = (v: unknown, d: PrintLayout) =>
    typeof v === 'string' && LAYOUTS.has(v as PrintLayout) ? (v as PrintLayout) : d;

  const pickGst = (v: unknown, d: GstTreatment) =>
    v === 'INCLUSIVE' || v === 'EXCLUSIVE' ? (v as GstTreatment) : d;

  return {
    supplyBillLayout: pickLayout(o.supplyBillLayout, DEFAULT_CONFIG.supplyBillLayout),
    gstInvoiceLayout: pickLayout(o.gstInvoiceLayout, DEFAULT_CONFIG.gstInvoiceLayout),
    gatePassLayout: pickLayout(o.gatePassLayout, DEFAULT_CONFIG.gatePassLayout),
    defaultGstTreatment: pickGst(o.defaultGstTreatment, DEFAULT_CONFIG.defaultGstTreatment),
    allowGstInvoiceOnCredit: o.allowGstInvoiceOnCredit === true,
    showBankOnSupplyBill: o.showBankOnSupplyBill !== false,
    showQrOnSupplyBill: o.showQrOnSupplyBill !== false,
    supplyBillLegalNote:
      typeof o.supplyBillLegalNote === 'string' && o.supplyBillLegalNote.trim()
        ? o.supplyBillLegalNote.trim()
        : DEFAULT_CONFIG.supplyBillLegalNote,
    gstInvoiceLegalNote:
      typeof o.gstInvoiceLegalNote === 'string' && o.gstInvoiceLegalNote.trim()
        ? o.gstInvoiceLegalNote.trim()
        : DEFAULT_CONFIG.gstInvoiceLegalNote,
    gatePassFooterNote:
      typeof o.gatePassFooterNote === 'string' && o.gatePassFooterNote.trim()
        ? o.gatePassFooterNote.trim()
        : DEFAULT_CONFIG.gatePassFooterNote,
  };
}

export type MfgPrintBranding = {
  businessName: string;
  legalName: string | null;
  tagline: string | null;
  gstin: string | null;
  pan: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  bankName: string | null;
  bankAccount: string | null;
  bankIfsc: string | null;
  bankBranch: string | null;
  bankUpi: string | null;
  bankAccountHolder: string | null;
  logoUrl: string | null;
  stampUrl: string | null;
  signatureUrl: string | null;
  signatoryName: string | null;
  termsNote: string | null;
  footerNote: string | null;
  invoiceConfig: MfgInvoiceConfig;
};

/** Nest serves `/uploads` — print HTML needs absolute URLs (preview opens on about:blank). */
export function printMediaPublicBase(): string {
  return (
    process.env.PUBLIC_API_URL?.trim() ||
    process.env.API_PUBLIC_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    'http://localhost:3000'
  ).replace(/\/$/, '');
}

export function resolvePrintMediaUrl(
  url: string | null | undefined,
  base?: string,
): string | null {
  if (!url?.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const root = (base ?? printMediaPublicBase()).replace(/\/$/, '');
  const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${root}${path}`;
}

export function brandingForPrint(
  settings: Parameters<typeof brandingFromSettings>[0],
  base?: string,
): MfgPrintBranding {
  const branding = brandingFromSettings(settings);
  const mediaBase = base ?? printMediaPublicBase();
  return {
    ...branding,
    logoUrl: resolvePrintMediaUrl(branding.logoUrl, mediaBase),
    stampUrl: resolvePrintMediaUrl(branding.stampUrl, mediaBase),
    signatureUrl: resolvePrintMediaUrl(branding.signatureUrl, mediaBase),
  };
}

export function brandingFromSettings(
  settings: {
    businessName?: string;
    legalName?: string | null;
    tagline?: string | null;
    gstin?: string | null;
    pan?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    phone?: string | null;
    email?: string | null;
    bankName?: string | null;
    bankAccount?: string | null;
    bankIfsc?: string | null;
    bankBranch?: string | null;
    bankUpi?: string | null;
    bankAccountHolder?: string | null;
    logoUrl?: string | null;
    invoiceStampUrl?: string | null;
    invoiceSignatureUrl?: string | null;
    authorizedSignatoryName?: string | null;
    invoiceTermsNote?: string | null;
    invoiceFooterNote?: string | null;
    invoiceConfig?: unknown;
  } | null,
): MfgPrintBranding {
  return {
    businessName: settings?.businessName ?? 'Company',
    legalName: settings?.legalName ?? null,
    tagline: settings?.tagline ?? null,
    gstin: settings?.gstin ?? null,
    pan: settings?.pan ?? null,
    address: settings?.address ?? null,
    city: settings?.city ?? null,
    state: settings?.state ?? null,
    pincode: settings?.pincode ?? null,
    phone: settings?.phone ?? null,
    email: settings?.email ?? null,
    bankName: settings?.bankName ?? null,
    bankAccount: settings?.bankAccount ?? null,
    bankIfsc: settings?.bankIfsc ?? null,
    bankBranch: settings?.bankBranch ?? null,
    bankUpi: settings?.bankUpi ?? null,
    bankAccountHolder: settings?.bankAccountHolder ?? null,
    logoUrl: settings?.logoUrl ?? null,
    stampUrl: settings?.invoiceStampUrl ?? null,
    signatureUrl: settings?.invoiceSignatureUrl ?? null,
    signatoryName: settings?.authorizedSignatoryName ?? null,
    termsNote: settings?.invoiceTermsNote ?? null,
    footerNote: settings?.invoiceFooterNote ?? null,
    invoiceConfig: parseInvoiceConfig(settings?.invoiceConfig),
  };
}
