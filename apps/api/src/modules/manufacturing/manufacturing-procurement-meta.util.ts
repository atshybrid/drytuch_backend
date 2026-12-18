export type ProcurementPaymentTiming = 'PAID' | 'CREDIT';
export type ProcurementPaymentMode = 'CASH' | 'BANK' | 'UPI' | 'CHEQUE';
export type ProcurementApprovalStatus = 'PENDING_VERIFY' | 'POSTED' | 'REJECTED';

export type ProcurementPurchaseMeta = {
  paymentTiming: ProcurementPaymentTiming;
  paymentMode?: ProcurementPaymentMode | null;
  creditDays?: number | null;
  dueDate?: string | null;
  amountPaid?: number;
  balanceDue?: number;
  approvalStatus: ProcurementApprovalStatus;
  documentUrl?: string | null;
  ocrConfidence?: number | null;
  vendorGstin?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  vendorFormatKey?: string | null;
};

const META_PREFIX = '__GUM_PROC__';

export function buildProcurementNotes(
  userNotes?: string | null,
  meta?: ProcurementPurchaseMeta,
): string | null {
  if (!meta) return userNotes?.trim() || null;
  const payload = `${META_PREFIX}${JSON.stringify(meta)}`;
  const note = userNotes?.trim();
  return note ? `${note}\n${payload}` : payload;
}

export function parseProcurementMeta(notes?: string | null): ProcurementPurchaseMeta | null {
  if (!notes?.includes(META_PREFIX)) return null;
  const idx = notes.indexOf(META_PREFIX);
  const json = notes.slice(idx + META_PREFIX.length).split('\n')[0];
  try {
    return JSON.parse(json) as ProcurementPurchaseMeta;
  } catch {
    return null;
  }
}

export function userNotesFromProcurementNotes(notes?: string | null): string | null {
  if (!notes) return null;
  const idx = notes.indexOf(META_PREFIX);
  const text = idx >= 0 ? notes.slice(0, idx).trim() : notes.trim();
  return text || null;
}

export function addDaysIso(date: Date, days: number): string {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
