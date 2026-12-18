import {
  WorkspaceInvoiceLineType,
  WorkspaceMaintenanceMode,
  WorkspacePowerBillingMode,
  WorkspaceRentBillingMode,
} from '@prisma/client';

export const RENT_SAC_CODE = '997212';
export const DEFAULT_GST_PERCENT = 18;

export type GstPolicy = {
  defaultPercent: number;
  rentPercent: number | null;
  maintenancePercent: number | null;
  powerPercent: number;
  unitOverride: number | null;
};

export function gstPolicyFromSettings(
  settings: {
    defaultGstPercent?: unknown;
    rentGstPercent?: unknown;
    maintenanceGstPercent?: unknown;
    powerGstPercent?: unknown;
  },
  unitOverride?: unknown,
): GstPolicy {
  return {
    defaultPercent: Number(settings.defaultGstPercent ?? DEFAULT_GST_PERCENT),
    rentPercent:
      settings.rentGstPercent != null ? Number(settings.rentGstPercent) : null,
    maintenancePercent:
      settings.maintenanceGstPercent != null
        ? Number(settings.maintenanceGstPercent)
        : null,
    powerPercent: Number(settings.powerGstPercent ?? 0),
    unitOverride: unitOverride != null ? Number(unitOverride) : null,
  };
}

export function lineGstPercent(
  lineType: WorkspaceInvoiceLineType,
  policy: GstPolicy,
): number {
  if (policy.unitOverride != null && Number.isFinite(policy.unitOverride)) {
    return policy.unitOverride;
  }
  if (lineType === 'POWER') return policy.powerPercent;
  if (lineType === 'RENT') return policy.rentPercent ?? policy.defaultPercent;
  if (lineType === 'MAINTENANCE') {
    return policy.maintenancePercent ?? policy.defaultPercent;
  }
  return policy.defaultPercent;
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Convert entered amount to taxable base when GST is inclusive. */
export function taxableFromAmount(
  amount: number,
  gstPercent: number,
  treatment: 'EXCLUSIVE' | 'INCLUSIVE' | string = 'EXCLUSIVE',
): number {
  if (amount <= 0) return 0;
  if (treatment === 'INCLUSIVE' && gstPercent > 0) {
    return round2(amount / (1 + gstPercent / 100));
  }
  return round2(amount);
}

export function isInterState(lessorState?: string | null, lesseeState?: string | null) {
  if (!lessorState || !lesseeState) return false;
  return lessorState.trim().toLowerCase() !== lesseeState.trim().toLowerCase();
}

/** B2C or no GSTIN — cash-collection bill (GST 0 until bank/UPI payment). */
export function isUnregisteredGstLessee(lessee: {
  lesseeType?: string | null;
  gstin?: string | null;
}) {
  const gstin = lessee.gstin?.trim();
  if (gstin) return false;
  return true;
}

export function isCashOnlyPaymentMethod(method: string) {
  return method === 'CASH';
}

export function lineTypesForInvoiceCategory(
  category: string,
): Array<'RENT' | 'MAINTENANCE' | 'POWER'> {
  if (category === 'RENT') return ['RENT'];
  if (category === 'MAINTENANCE') return ['MAINTENANCE'];
  if (category === 'POWER') return ['POWER'];
  return ['RENT', 'MAINTENANCE'];
}

export type InvoiceLineInput = {
  lineType: WorkspaceInvoiceLineType;
  description: string;
  sacCode?: string;
  quantity: number;
  unitLabel: string;
  unitPrice: number;
  gstPercent: number;
};

export function computeLineTax(
  taxable: number,
  gstPercent: number,
  interState: boolean,
) {
  const tax = round2((taxable * gstPercent) / 100);
  if (interState) {
    return { cgst: 0, sgst: 0, igst: tax, lineTotal: round2(taxable + tax) };
  }
  const half = round2(tax / 2);
  return {
    cgst: half,
    sgst: round2(tax - half),
    igst: 0,
    lineTotal: round2(taxable + tax),
  };
}

export function buildLeaseInvoiceLines(
  lease: {
    areaSft: number | { toString(): string };
    rentBillingMode?: WorkspaceRentBillingMode;
    rentPerSft: number | { toString(): string };
    rentMonthlyLumpsum?: number | { toString(): string };
    maintenanceMode: WorkspaceMaintenanceMode;
    maintenancePerSft: number | { toString(): string };
    maintenanceLumpsum: number | { toString(): string };
    powerBillingMode: WorkspacePowerBillingMode;
    powerUnitRate: number | { toString(): string };
    powerMonthlyFlat: number | { toString(): string };
    rentGstTreatment?: string | null;
    maintenanceGstTreatment?: string | null;
  },
  unitNo: string,
  billingMonth: string,
  powerUnits?: number,
  gst: GstPolicy = gstPolicyFromSettings({}),
  includeLineTypes?: WorkspaceInvoiceLineType[],
): InvoiceLineInput[] {
  const allowed = includeLineTypes ?? ['RENT', 'MAINTENANCE', 'POWER'];
  const allow = (t: WorkspaceInvoiceLineType) => allowed.includes(t);
  const sft = Number(lease.areaSft);
  const rentMode = lease.rentBillingMode ?? 'PER_SFT';
  const lines: InvoiceLineInput[] = [];

  if (allow('RENT')) {
    if (rentMode === 'MONTHLY_FLAT') {
      const rentEntered = round2(Number(lease.rentMonthlyLumpsum ?? 0));
      const rentGst = lineGstPercent('RENT', gst);
      const rentAmount = taxableFromAmount(
        rentEntered,
        rentGst,
        lease.rentGstTreatment ?? 'EXCLUSIVE',
      );
      if (rentAmount > 0) {
        lines.push({
          lineType: 'RENT',
          description: `Office rent — Unit ${unitNo} (${billingMonth})`,
          sacCode: RENT_SAC_CODE,
          quantity: 1,
          unitLabel: 'MONTH',
          unitPrice: rentAmount,
          gstPercent: rentGst,
        });
      }
    } else {
      const rentPerSftEntered = Number(lease.rentPerSft);
      const rentGst = lineGstPercent('RENT', gst);
      const rentPerSftBase = taxableFromAmount(
        rentPerSftEntered,
        rentGst,
        lease.rentGstTreatment ?? 'EXCLUSIVE',
      );
      const rentAmount = round2(sft * rentPerSftBase);
      if (rentAmount > 0) {
        lines.push({
          lineType: 'RENT',
          description: `Office rent — Unit ${unitNo} (${billingMonth})`,
          sacCode: RENT_SAC_CODE,
          quantity: sft,
          unitLabel: 'SFT',
          unitPrice: rentPerSftBase,
          gstPercent: rentGst,
        });
      }
    }
  }

  if (allow('MAINTENANCE')) {
    let maintenanceEntered = 0;
    if (lease.maintenanceMode === 'LUMPSUM') {
      maintenanceEntered = Number(lease.maintenanceLumpsum);
    } else {
      maintenanceEntered = round2(sft * Number(lease.maintenancePerSft));
    }
    const maintGst = lineGstPercent('MAINTENANCE', gst);
    const maintenanceAmount = taxableFromAmount(
      maintenanceEntered,
      maintGst,
      lease.maintenanceGstTreatment ?? 'EXCLUSIVE',
    );
    if (maintenanceAmount > 0) {
      lines.push({
        lineType: 'MAINTENANCE',
        description: `CAM / Maintenance — Unit ${unitNo}`,
        sacCode: RENT_SAC_CODE,
        quantity: lease.maintenanceMode === 'LUMPSUM' ? 1 : sft,
        unitLabel: lease.maintenanceMode === 'LUMPSUM' ? 'LUMP' : 'SFT',
        unitPrice:
          lease.maintenanceMode === 'LUMPSUM'
            ? maintenanceAmount
            : taxableFromAmount(
                Number(lease.maintenancePerSft),
                maintGst,
                lease.maintenanceGstTreatment ?? 'EXCLUSIVE',
              ),
        gstPercent: maintGst,
      });
    }
  }

  if (allow('POWER')) {
    if (lease.powerBillingMode === 'MONTHLY_FLAT') {
      const powerAmount = Number(lease.powerMonthlyFlat);
      if (powerAmount > 0) {
        lines.push({
          lineType: 'POWER',
          description: `Electricity — Unit ${unitNo} (monthly flat)`,
          quantity: 1,
          unitLabel: 'MONTH',
          unitPrice: powerAmount,
          gstPercent: lineGstPercent('POWER', gst),
        });
      }
    } else if (powerUnits != null && powerUnits > 0) {
      const rate = Number(lease.powerUnitRate);
      const powerAmount = round2(powerUnits * rate);
      if (powerAmount > 0) {
        lines.push({
          lineType: 'POWER',
          description: `Electricity — Unit ${unitNo} (${powerUnits} units)`,
          quantity: powerUnits,
          unitLabel: 'UNIT',
          unitPrice: rate,
          gstPercent: lineGstPercent('POWER', gst),
        });
      }
    }
  }

  return lines;
}

export function monthBounds(billingMonth: string) {
  const [y, m] = billingMonth.split('-').map(Number);
  const periodFrom = new Date(Date.UTC(y, m - 1, 1));
  const periodTo = new Date(Date.UTC(y, m, 0));
  return { periodFrom, periodTo };
}

export function dueDateForMonth(billingMonth: string, dueDay: number) {
  const [y, m] = billingMonth.split('-').map(Number);
  const day = Math.min(Math.max(dueDay, 1), 28);
  return new Date(Date.UTC(y, m - 1, day));
}

export function nextInvoiceNo(prefix: string, count: number) {
  const year = new Date().getFullYear();
  const safePrefix = prefix.trim() || 'WR';
  return `${safePrefix}-INV-${year}-${String(count + 1).padStart(4, '0')}`;
}

/** Invoice prefix for the GST entity billed on this lease (primary uses settings.invoicePrefix). */
export function resolveInvoicePrefix(opts: {
  defaultPrefix: string;
  primaryGstin?: string | null;
  registrations?: GstRegistration[] | null;
  unitBillingGstin?: string | null;
}): string {
  const fallback = opts.defaultPrefix?.trim() || 'WR';
  const unitGst = opts.unitBillingGstin?.trim().toUpperCase() || null;
  if (!unitGst) return fallback;

  const primary = opts.primaryGstin?.trim().toUpperCase();
  if (primary && unitGst === primary) return fallback;

  for (const r of Array.isArray(opts.registrations) ? opts.registrations : []) {
    if (r.gstin?.trim().toUpperCase() === unitGst) {
      return r.invoicePrefix?.trim() || fallback;
    }
  }
  return fallback;
}

export type GstRegistration = {
  id?: string;
  state: string;
  gstin: string;
  legalName?: string;
  invoicePrefix?: string;
  bankName?: string;
  bankAccountNo?: string;
  bankIfsc?: string;
  bankBranch?: string;
  upiId?: string;
  signatureUrl?: string;
  stampUrl?: string;
  authorizedSignatoryName?: string;
};

export type GstSignatoryDetails = {
  signatureUrl?: string | null;
  stampUrl?: string | null;
  authorizedSignatoryName?: string | null;
};

export type GstBankDetails = {
  bankName?: string | null;
  bankAccountNo?: string | null;
  bankIfsc?: string | null;
  bankBranch?: string | null;
  upiId?: string | null;
  accountHolder?: string | null;
};

export type GstEntity = {
  id: string;
  state: string;
  gstin: string;
  legalName: string;
  isPrimary?: boolean;
};

export type LessorBillingParty = { gstin: string | null; legalName: string };

/** Primary + additional registrations (same state allowed multiple times). */
export function flattenGstEntities(opts: {
  displayName: string;
  propertyState?: string | null;
  primaryGstin?: string | null;
  primaryLegalName?: string | null;
  registrations?: GstRegistration[] | null;
}): GstEntity[] {
  const display = opts.displayName?.trim() || 'Property Owner';
  const list: GstEntity[] = [];

  if (opts.primaryGstin?.trim()) {
    list.push({
      id: 'primary',
      isPrimary: true,
      state: opts.propertyState?.trim() || '',
      gstin: opts.primaryGstin.trim().toUpperCase(),
      legalName: opts.primaryLegalName?.trim() || display,
    });
  }

  for (const r of Array.isArray(opts.registrations) ? opts.registrations : []) {
    if (!r.gstin?.trim()) continue;
    list.push({
      id: r.id || r.gstin.trim().toUpperCase(),
      state: r.state?.trim() || '',
      gstin: r.gstin.trim().toUpperCase(),
      legalName: r.legalName?.trim() || display,
    });
  }

  return list;
}

/** Pick GSTIN + legal entity name for invoice header. */
export function resolveLessorBillingParty(opts: {
  displayName: string;
  primaryGstin?: string | null;
  primaryLegalName?: string | null;
  registrations?: GstRegistration[] | null;
  propertyState?: string | null;
  lesseeState?: string | null;
  unitBillingGstin?: string | null;
}): LessorBillingParty {
  const display = opts.displayName?.trim() || 'Property Owner';
  const entities = flattenGstEntities({
    displayName: opts.displayName,
    propertyState: opts.propertyState,
    primaryGstin: opts.primaryGstin,
    primaryLegalName: opts.primaryLegalName,
    registrations: opts.registrations,
  });

  const cleanGst = (v?: string | null) => v?.trim().toUpperCase() || null;
  const unitGst = cleanGst(opts.unitBillingGstin);

  if (unitGst) {
    const byGst = entities.find((e) => e.gstin === unitGst);
    if (byGst) {
      return { gstin: byGst.gstin, legalName: byGst.legalName };
    }
    return {
      gstin: unitGst,
      legalName: opts.primaryLegalName?.trim() || display,
    };
  }

  const stateForMatch = opts.lesseeState?.trim() || opts.propertyState?.trim();
  if (stateForMatch) {
    const norm = stateForMatch.toLowerCase();
    const matches = entities.filter((e) => e.state.toLowerCase() === norm);
    if (matches.length === 1) {
      return { gstin: matches[0].gstin, legalName: matches[0].legalName };
    }
    if (matches.length > 1) {
      const primaryHit = matches.find((e) => e.isPrimary);
      if (primaryHit) {
        return { gstin: primaryHit.gstin, legalName: primaryHit.legalName };
      }
      return { gstin: matches[0].gstin, legalName: matches[0].legalName };
    }
  }

  const primary = entities.find((e) => e.isPrimary);
  if (primary) {
    return { gstin: primary.gstin, legalName: primary.legalName };
  }

  return {
    gstin: cleanGst(opts.primaryGstin),
    legalName: opts.primaryLegalName?.trim() || display,
  };
}

/** Bank account for invoice footer — per GST entity or global fallback. */
export function resolveBankForLessor(opts: {
  lessorGstin?: string | null;
  lessorLegalName?: string | null;
  primaryGstin?: string | null;
  registrations?: GstRegistration[] | null;
  fallback: GstBankDetails;
}): GstBankDetails {
  const clean = (v?: string | null) => v?.trim().toUpperCase() || null;
  const lessorGst = clean(opts.lessorGstin);
  const primaryGst = clean(opts.primaryGstin);

  if (!lessorGst || lessorGst === primaryGst) {
    return {
      ...opts.fallback,
      accountHolder: opts.fallback.accountHolder ?? opts.lessorLegalName,
    };
  }

  for (const r of Array.isArray(opts.registrations) ? opts.registrations : []) {
    if (clean(r.gstin) === lessorGst && r.bankAccountNo?.trim()) {
      return {
        bankName: r.bankName?.trim() || opts.fallback.bankName,
        bankAccountNo: r.bankAccountNo.trim(),
        bankIfsc: r.bankIfsc?.trim().toUpperCase() || opts.fallback.bankIfsc,
        bankBranch: r.bankBranch?.trim() || opts.fallback.bankBranch,
        upiId: r.upiId?.trim() || opts.fallback.upiId,
        accountHolder: r.legalName?.trim() || opts.lessorLegalName,
      };
    }
  }

  return {
    ...opts.fallback,
    accountHolder: opts.fallback.accountHolder ?? opts.lessorLegalName,
  };
}

/** Signature, stamp & authorised name — per GST entity or primary fallback. */
export function resolveSignatoryForLessor(opts: {
  lessorGstin?: string | null;
  lessorLegalName?: string | null;
  primaryGstin?: string | null;
  registrations?: GstRegistration[] | null;
  fallback: GstSignatoryDetails;
}): GstSignatoryDetails {
  const clean = (v?: string | null) => v?.trim().toUpperCase() || null;
  const lessorGst = clean(opts.lessorGstin);
  const primaryGst = clean(opts.primaryGstin);

  if (!lessorGst || lessorGst === primaryGst) {
    return {
      signatureUrl: opts.fallback.signatureUrl,
      stampUrl: opts.fallback.stampUrl,
      authorizedSignatoryName:
        opts.fallback.authorizedSignatoryName?.trim() || opts.lessorLegalName?.trim() || null,
    };
  }

  for (const r of Array.isArray(opts.registrations) ? opts.registrations : []) {
    if (clean(r.gstin) === lessorGst) {
      return {
        signatureUrl: r.signatureUrl?.trim() || opts.fallback.signatureUrl,
        stampUrl: r.stampUrl?.trim() || opts.fallback.stampUrl,
        authorizedSignatoryName:
          r.authorizedSignatoryName?.trim() ||
          r.legalName?.trim() ||
          opts.lessorLegalName?.trim() ||
          opts.fallback.authorizedSignatoryName,
      };
    }
  }

  return {
    signatureUrl: opts.fallback.signatureUrl,
    stampUrl: opts.fallback.stampUrl,
    authorizedSignatoryName:
      opts.fallback.authorizedSignatoryName?.trim() || opts.lessorLegalName?.trim() || null,
  };
}

/** Pick lessor GSTIN: unit override → lessee state → property state → primary. */
export function resolveLessorGstin(opts: {
  primaryGstin?: string | null;
  registrations?: GstRegistration[] | null;
  propertyState?: string | null;
  lesseeState?: string | null;
  unitBillingGstin?: string | null;
}): string | null {
  return resolveLessorBillingParty({
    displayName: '',
    ...opts,
  }).gstin;
}

export function monthlyRentOnly(unit: {
  areaSft: { toString(): string } | number;
  rentBillingMode?: WorkspaceRentBillingMode | string | null;
  rentPerSft: { toString(): string } | number;
  rentMonthlyLumpsum?: { toString(): string } | number | null;
}) {
  if (unit.rentBillingMode === 'MONTHLY_FLAT') {
    return round2(Number(unit.rentMonthlyLumpsum ?? 0));
  }
  const sft = Number(unit.areaSft);
  return round2(sft * Number(unit.rentPerSft));
}

export function monthlyBillEstimate(unit: {
  areaSft: { toString(): string } | number;
  rentBillingMode?: WorkspaceRentBillingMode | string | null;
  rentPerSft: { toString(): string } | number;
  rentMonthlyLumpsum?: { toString(): string } | number | null;
  maintenanceMode: string;
  maintenancePerSft: { toString(): string } | number;
  maintenanceLumpsum: { toString(): string } | number;
  powerBillingMode: string;
  powerMonthlyFlat: { toString(): string } | number;
}) {
  const rent = monthlyRentOnly(unit);
  const sft = Number(unit.areaSft);
  const maintenance =
    unit.maintenanceMode === 'LUMPSUM'
      ? Number(unit.maintenanceLumpsum)
      : sft * Number(unit.maintenancePerSft);
  const power =
    unit.powerBillingMode === 'MONTHLY_FLAT' ? Number(unit.powerMonthlyFlat) : 0;
  return round2(rent + maintenance + power);
}
