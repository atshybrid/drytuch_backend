export type BranchProfileDocumentKind = 'support' | 'other' | 'license';

export type BranchProfileDocument = {
  label: string;
  url: string;
  kind?: BranchProfileDocumentKind;
  uploadedAt?: string;
};

export type BranchPremisesParty = {
  name?: string;
  phone?: string;
  address?: string;
  pan?: string;
  notes?: string;
};

/** Rent / land records for accounts (security deposit, monthly rent, owners). */
export type BranchPremises = {
  landOwner?: BranchPremisesParty;
  houseOwner?: BranchPremisesParty;
  monthlyRentInr?: number;
  rentAdvanceInr?: number;
  rentAdvancePaidOn?: string;
  rentAdvanceNote?: string;
  leaseStart?: string;
  leaseEnd?: string;
};

export type BranchCashAccountType = 'CASH' | 'BANK' | 'UPI';

export type BranchProfile = {
  displayName?: string;
  invoiceName?: string;
  gstin?: string;
  foodLicenseNo?: string;
  tradeLicenseNo?: string;
  metrologyLicenseNo?: string;
  labourLicenseNo?: string;
  invoicePrefix?: string;
  contactEmail?: string;
  contactPerson?: string;
  branchLocation?: string;
  logoUrl?: string;
  invoiceAddress?: string;
  invoiceCity?: string;
  invoiceState?: string;
  invoicePincode?: string;
  cashLedgerName?: string;
  bankLedgerName?: string;
  /** Treasury cash-book account for counter collections */
  defaultCashAccount?: BranchCashAccountType;
  /** Treasury cash-book account for UPI/bank collections */
  defaultBankAccount?: BranchCashAccountType;
  /** Company bank account (treasury master) for deposits & UPI/card */
  defaultTreasuryBankAccountId?: string;
  documents?: BranchProfileDocument[];
  premises?: BranchPremises;
  thermalPrintEnabled?: boolean;
  /** When true, face/mobile punches must be within geofence below */
  attendanceGeoEnabled?: boolean;
  attendanceLatitude?: number;
  attendanceLongitude?: number;
  attendanceGeofenceRadiusM?: number;
  /** Require face match on mobile/kiosk punches (not admin manual) */
  attendanceFaceRequired?: boolean;
  /** One selfie, no blink/turn animation or voice prompts on mobile */
  attendanceQuickPunch?: boolean;
  /** Branch retail day window (HH:mm IST) for late / half-day rules */
  branchWorkStart?: string;
  branchWorkEnd?: string;
  /** Min worked hours for half-day / full-day (decimal hours) */
  branchHalfDayHours?: number;
  branchFullDayHours?: number;
  /** Counter cash handover approver when multiple managers exist (legacy); auto-set when only one manager */
  defaultHandoverManagerEmployeeId?: string;
};

export function defaultBranchProfile(input: {
  name: string;
  city?: string | null;
  state?: string | null;
  address?: string | null;
}): BranchProfile {
  const label = input.name.trim();
  return {
    displayName: label,
    invoiceName: label,
    invoiceAddress: input.address?.trim() || undefined,
    invoiceCity: input.city?.trim() || undefined,
    invoiceState: input.state?.trim() || undefined,
    cashLedgerName: `${label} Cash`,
    bankLedgerName: `${label} Bank`,
    defaultCashAccount: 'CASH',
    defaultBankAccount: 'BANK',
    thermalPrintEnabled: true,
    documents: [],
  };
}

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

function parsePremisesParty(raw: unknown): BranchPremisesParty | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const name = o.name ? String(o.name).trim() : '';
  const phone = o.phone ? String(o.phone).trim() : '';
  const address = o.address ? String(o.address).trim() : '';
  const pan = o.pan ? String(o.pan).trim().toUpperCase() : '';
  const notes = o.notes ? String(o.notes).trim() : '';
  if (!name && !phone && !address && !pan && !notes) return undefined;
  return {
    name: name || undefined,
    phone: phone || undefined,
    address: address || undefined,
    pan: pan || undefined,
    notes: notes || undefined,
  };
}

function parsePremises(raw: unknown): BranchPremises | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const landOwner = parsePremisesParty(o.landOwner);
  const houseOwner = parsePremisesParty(o.houseOwner);
  const monthlyRentInr =
    o.monthlyRentInr != null && o.monthlyRentInr !== '' ? Number(o.monthlyRentInr) : undefined;
  const rentAdvanceInr =
    o.rentAdvanceInr != null && o.rentAdvanceInr !== '' ? Number(o.rentAdvanceInr) : undefined;
  const rentAdvancePaidOn = o.rentAdvancePaidOn ? String(o.rentAdvancePaidOn).trim() : undefined;
  const rentAdvanceNote = o.rentAdvanceNote ? String(o.rentAdvanceNote).trim() : undefined;
  const leaseStart = o.leaseStart ? String(o.leaseStart).trim() : undefined;
  const leaseEnd = o.leaseEnd ? String(o.leaseEnd).trim() : undefined;
  if (
    !landOwner &&
    !houseOwner &&
    monthlyRentInr == null &&
    rentAdvanceInr == null &&
    !rentAdvancePaidOn &&
    !rentAdvanceNote &&
    !leaseStart &&
    !leaseEnd
  ) {
    return undefined;
  }
  return {
    landOwner,
    houseOwner,
    monthlyRentInr: Number.isFinite(monthlyRentInr) ? monthlyRentInr : undefined,
    rentAdvanceInr: Number.isFinite(rentAdvanceInr) ? rentAdvanceInr : undefined,
    rentAdvancePaidOn,
    rentAdvanceNote,
    leaseStart,
    leaseEnd,
  };
}

export function isBranchPremisesComplete(premises?: BranchPremises): boolean {
  if (!premises) return false;
  const hasOwner = Boolean(premises.landOwner?.name?.trim() || premises.houseOwner?.name?.trim());
  const hasRent =
    (premises.monthlyRentInr != null && premises.monthlyRentInr > 0) ||
    (premises.rentAdvanceInr != null && premises.rentAdvanceInr > 0);
  return hasOwner && hasRent;
}

function parseCashAccount(
  raw: unknown,
  fallback?: BranchCashAccountType,
): BranchCashAccountType | undefined {
  const v = String(raw ?? '').trim().toUpperCase();
  if (v === 'CASH' || v === 'BANK' || v === 'UPI') return v;
  return fallback;
}

export function parseBranchProfile(raw: unknown): BranchProfile {
  if (!raw || typeof raw !== 'object') return {};
  const o = raw as Record<string, unknown>;
  const documents = Array.isArray(o.documents)
    ? o.documents
        .filter((d) => d && typeof d === 'object')
        .map((d) => {
          const doc = d as Record<string, unknown>;
          const kindRaw = String(doc.kind ?? '').trim().toLowerCase();
          const kind: BranchProfileDocumentKind | undefined =
            kindRaw === 'support' || kindRaw === 'other' || kindRaw === 'license'
              ? kindRaw
              : undefined;
          return {
            label: String(doc.label ?? '').trim(),
            url: String(doc.url ?? '').trim(),
            kind,
            uploadedAt: doc.uploadedAt ? String(doc.uploadedAt) : undefined,
          };
        })
        .filter((d) => d.label && d.url)
    : undefined;

  return {
    displayName: o.displayName ? String(o.displayName).trim() : undefined,
    invoiceName: o.invoiceName ? String(o.invoiceName).trim() : undefined,
    gstin: o.gstin ? String(o.gstin).trim().toUpperCase() : undefined,
    foodLicenseNo: o.foodLicenseNo ? String(o.foodLicenseNo).trim() : undefined,
    tradeLicenseNo: o.tradeLicenseNo ? String(o.tradeLicenseNo).trim() : undefined,
    metrologyLicenseNo: o.metrologyLicenseNo ? String(o.metrologyLicenseNo).trim() : undefined,
    labourLicenseNo: o.labourLicenseNo ? String(o.labourLicenseNo).trim() : undefined,
    invoicePrefix: o.invoicePrefix ? String(o.invoicePrefix).trim().toUpperCase() : undefined,
    contactEmail: o.contactEmail ? String(o.contactEmail).trim() : undefined,
    contactPerson: o.contactPerson ? String(o.contactPerson).trim() : undefined,
    branchLocation: o.branchLocation ? String(o.branchLocation).trim() : undefined,
    logoUrl: o.logoUrl ? String(o.logoUrl).trim() : undefined,
    invoiceAddress: o.invoiceAddress ? String(o.invoiceAddress).trim() : undefined,
    invoiceCity: o.invoiceCity ? String(o.invoiceCity).trim() : undefined,
    invoiceState: o.invoiceState ? String(o.invoiceState).trim() : undefined,
    invoicePincode: o.invoicePincode ? String(o.invoicePincode).trim() : undefined,
    cashLedgerName: o.cashLedgerName ? String(o.cashLedgerName).trim() : undefined,
    bankLedgerName: o.bankLedgerName ? String(o.bankLedgerName).trim() : undefined,
    defaultCashAccount: parseCashAccount(o.defaultCashAccount ?? o.cashAccountId),
    defaultBankAccount: parseCashAccount(o.defaultBankAccount ?? o.bankAccountId, 'BANK'),
    defaultTreasuryBankAccountId: o.defaultTreasuryBankAccountId
      ? String(o.defaultTreasuryBankAccountId).trim()
      : undefined,
    documents,
    premises: parsePremises(o.premises),
    thermalPrintEnabled: o.thermalPrintEnabled === true,
    attendanceGeoEnabled: o.attendanceGeoEnabled === true,
    attendanceLatitude:
      o.attendanceLatitude != null && o.attendanceLatitude !== ''
        ? Number(o.attendanceLatitude)
        : undefined,
    attendanceLongitude:
      o.attendanceLongitude != null && o.attendanceLongitude !== ''
        ? Number(o.attendanceLongitude)
        : undefined,
    attendanceGeofenceRadiusM:
      o.attendanceGeofenceRadiusM != null && o.attendanceGeofenceRadiusM !== ''
        ? Number(o.attendanceGeofenceRadiusM)
        : undefined,
    attendanceFaceRequired: o.attendanceFaceRequired === true,
    attendanceQuickPunch: o.attendanceQuickPunch !== false,
    branchWorkStart: o.branchWorkStart ? String(o.branchWorkStart).trim() : undefined,
    branchWorkEnd: o.branchWorkEnd ? String(o.branchWorkEnd).trim() : undefined,
    branchHalfDayHours:
      o.branchHalfDayHours != null && o.branchHalfDayHours !== ''
        ? Number(o.branchHalfDayHours)
        : undefined,
    branchFullDayHours:
      o.branchFullDayHours != null && o.branchFullDayHours !== ''
        ? Number(o.branchFullDayHours)
        : undefined,
    defaultHandoverManagerEmployeeId: o.defaultHandoverManagerEmployeeId
      ? String(o.defaultHandoverManagerEmployeeId).trim()
      : undefined,
  };
}

export function mergeBranchProfile(
  existing: unknown,
  patch: Partial<BranchProfile>,
): BranchProfile {
  const base = parseBranchProfile(existing);
  const next: BranchProfile = { ...base, ...patch };
  if (patch.documents !== undefined) next.documents = patch.documents;
  if (patch.premises !== undefined) next.premises = patch.premises;
  return next;
}

export function branchProfileToJson(profile: BranchProfile): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(profile)) {
    if (v !== undefined && v !== null && v !== '') out[k] = v;
  }
  return out;
}

export function validateBranchProfile(
  profile: BranchProfile,
  branchState?: string | null,
  companyState?: string | null,
): string | null {
  if (profile.gstin && !GSTIN_RE.test(profile.gstin)) {
    return 'Invalid GSTIN format';
  }
  const billingState = profile.invoiceState ?? branchState;
  if (billingState && companyState && billingState !== companyState && !profile.gstin) {
    return 'GSTIN is required when branch billing state differs from company state';
  }
  return null;
}

export function resolveInvoiceHeader(
  branch: {
    name: string;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    contactPhone?: string | null;
    branchProfile?: unknown;
  },
  companyGstin?: string | null,
) {
  const profile = parseBranchProfile(branch.branchProfile);
  const name = profile.invoiceName || profile.displayName || branch.name;
  const address =
    profile.invoiceAddress ||
    [branch.address, profile.invoiceCity ?? branch.city, profile.invoiceState ?? branch.state]
      .filter(Boolean)
      .join(', ');
  return {
    name,
    displayName: profile.displayName || branch.name,
    address,
    city: profile.invoiceCity ?? branch.city,
    state: profile.invoiceState ?? branch.state,
    pincode: profile.invoicePincode,
    gstin: profile.gstin ?? companyGstin ?? null,
    foodLicenseNo: profile.foodLicenseNo ?? null,
    tradeLicenseNo: profile.tradeLicenseNo ?? null,
    metrologyLicenseNo: profile.metrologyLicenseNo ?? null,
    labourLicenseNo: profile.labourLicenseNo ?? null,
    invoicePrefix: profile.invoicePrefix ?? null,
    logoUrl: profile.logoUrl ?? null,
    phone: branch.contactPhone,
    contactEmail: profile.contactEmail ?? null,
    contactPerson: profile.contactPerson ?? null,
    branchLocation: profile.branchLocation ?? null,
  };
}
