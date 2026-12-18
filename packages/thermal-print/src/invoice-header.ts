import type { ThermalPrintMeta } from './types';

function stripBranchCodeFromTitle(name: string, branchCode?: string | null): string {
  const title = name.trim();
  const code = branchCode?.trim();
  if (!code || !title) return title;
  const paren = `(${code})`;
  if (title.endsWith(paren)) return title.slice(0, -paren.length).trim();
  const prefix = `${code} - `;
  if (title.startsWith(prefix)) return title.slice(prefix.length).trim();
  const suffix = ` - ${code}`;
  if (title.endsWith(suffix)) return title.slice(0, -suffix.length).trim();
  return title;
}

function joinAddress(parts: Array<string | null | undefined>): string {
  return parts.map((p) => (p ?? '').trim()).filter(Boolean).join(', ');
}

/** Map retail branch API row → thermal print header (branch profile + child company). */
export function branchMetaFromRecord(branch: Record<string, unknown>): ThermalPrintMeta {
  const profile = (branch.branchProfile ?? {}) as Record<string, unknown>;
  const wh = (branch.warehouse ?? {}) as Record<string, unknown>;
  const invoiceHeader = (branch.invoiceHeader ?? null) as Record<string, unknown> | null;

  const branchCode = branch.code != null ? String(branch.code) : null;
  const rawName = invoiceHeader?.name
    ? String(invoiceHeader.name)
    : String(profile.invoiceName || profile.displayName || branch.name || 'Branch');
  const businessName = stripBranchCodeFromTitle(rawName, branchCode);

  const displayRaw = profile.displayName
    ? String(profile.displayName)
    : branch.name
      ? String(branch.name)
      : undefined;
  const displayName = displayRaw ? stripBranchCodeFromTitle(displayRaw, branchCode) : undefined;

  const address =
    (invoiceHeader?.address ? String(invoiceHeader.address) : '') ||
    joinAddress([
      profile.invoiceAddress ? String(profile.invoiceAddress) : '',
      profile.invoiceCity ? String(profile.invoiceCity) : branch.city ? String(branch.city) : '',
      profile.invoiceState ? String(profile.invoiceState) : branch.state ? String(branch.state) : '',
      profile.invoicePincode ? String(profile.invoicePincode) : '',
    ]) ||
    joinAddress([
      branch.address ? String(branch.address) : '',
      branch.city != null ? String(branch.city) : '',
      branch.state != null ? String(branch.state) : '',
    ]);

  const companyGstin =
    branch.companyGstin != null ? String(branch.companyGstin) : null;
  const legalEntity = (branch.legalEntity ?? null) as Record<string, unknown> | null;

  const gstin =
    (invoiceHeader?.gstin ? String(invoiceHeader.gstin) : null) ||
    (profile.gstin ? String(profile.gstin) : null) ||
    (wh.gstin ? String(wh.gstin) : null) ||
    (legalEntity?.gstin ? String(legalEntity.gstin) : null) ||
    companyGstin;

  const foodLicenseNo =
    (invoiceHeader?.foodLicenseNo ? String(invoiceHeader.foodLicenseNo) : null) ||
    (profile.foodLicenseNo ? String(profile.foodLicenseNo) : null);

  const legalEntityName =
    (branch.legalEntityName ? String(branch.legalEntityName) : null) ||
    (legalEntity?.legalName ? String(legalEntity.legalName) : null) ||
    (profile.legalEntityName ? String(profile.legalEntityName) : null) ||
    (profile.legalName ? String(profile.legalName) : null);

  const state =
    (invoiceHeader?.state ? String(invoiceHeader.state) : null) ||
    (profile.invoiceState ? String(profile.invoiceState) : null) ||
    (branch.state != null ? String(branch.state) : null);

  return {
    businessName,
    displayName,
    address,
    state,
    gstin,
    phone:
      (branch.contactPhone ? String(branch.contactPhone) : null) ||
      (invoiceHeader?.phone ? String(invoiceHeader.phone) : null),
    foodLicenseNo,
    branchCode: null,
    legalEntityName,
    logoUrl: profile.logoUrl ? String(profile.logoUrl) : null,
  };
}
