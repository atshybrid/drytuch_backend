export type MfgGstTreatment = 'INCLUSIVE' | 'EXCLUSIVE';

function parseInvoiceConfigRaw(raw: unknown): { defaultGstTreatment?: unknown } {
  if (raw == null) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return typeof parsed === 'object' && parsed != null ? (parsed as { defaultGstTreatment?: unknown }) : {};
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') return raw as { defaultGstTreatment?: unknown };
  return {};
}

/** Matches API `parseInvoiceConfig` default (GST-inclusive shelf/MRP). */
export function parseDefaultGstTreatment(settings: unknown): MfgGstTreatment {
  if (settings == null || typeof settings !== 'object') return 'INCLUSIVE';
  const s = settings as Record<string, unknown>;
  if (s.defaultGstTreatment === 'INCLUSIVE' || s.defaultGstTreatment === 'EXCLUSIVE') {
    return s.defaultGstTreatment;
  }
  const cfg = parseInvoiceConfigRaw(s.invoiceConfig);
  if (cfg.defaultGstTreatment === 'INCLUSIVE') return 'INCLUSIVE';
  if (cfg.defaultGstTreatment === 'EXCLUSIVE') return 'EXCLUSIVE';
  return 'INCLUSIVE';
}
