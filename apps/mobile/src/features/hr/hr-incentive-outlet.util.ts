/** Classify retail outlets for HR incentives list (shop / partner / event / HQ / factory). */

export type IncentiveOutletFilter =
  | 'all'
  | 'shop'
  | 'partner'
  | 'event'
  | 'hq'
  | 'factory';

export type IncentiveOutletKind = Exclude<IncentiveOutletFilter, 'all'>;

export type IncentiveOutletItem = {
  id: string;
  name: string;
  code: string;
  branchType: string;
  kind: IncentiveOutletKind;
  legalEntityId?: string;
  companyLabel?: string;
  city?: string;
  state?: string;
  monthSales?: number;
  displayTitle: string;
  displaySub: string;
};

export function displayOutletNames(name: string, code: string): { displayTitle: string; displaySub: string } {
  const trimmed = name.trim();
  const dash = trimmed.match(/^(\d+)\s*[-–—]\s*(.+)$/);
  if (dash) {
    return {
      displayTitle: dash[2]!.trim(),
      displaySub: `${dash[1]} · ${code}`,
    };
  }
  if (trimmed && code && trimmed !== code) {
    return { displayTitle: trimmed, displaySub: code };
  }
  return { displayTitle: trimmed || code || 'Outlet', displaySub: code || '—' };
}

export function classifyIncentiveOutlet(
  raw: Record<string, unknown>,
  companyNameById: Map<string, string>,
): IncentiveOutletItem {
  const id = String(raw.id);
  const code = String(raw.code ?? '');
  const name = String(raw.name ?? code);
  const branchType = String(raw.branchType ?? 'DIRECT');
  const companyBranch = raw.companyBranch as { code?: string; name?: string } | null | undefined;
  const cbCode = String(companyBranch?.code ?? '');
  const legalEntityId = raw.legalEntityId ? String(raw.legalEntityId) : undefined;
  const { displayTitle, displaySub } = displayOutletNames(name, code);

  let kind: IncentiveOutletKind = 'shop';
  if (/HQ|HEAD|LAMBODARA/i.test(code) || /\bHQ\b/i.test(cbCode)) {
    kind = 'hq';
  } else if (/PLANT|FACTORY|DEPOT|MFG/i.test(code) || /PLANT|FACTORY|DEPOT/i.test(cbCode)) {
    kind = 'factory';
  } else if (branchType === 'CHANNEL_PARTNER') {
    kind = 'partner';
  } else if (branchType === 'MOVING' || raw.eventStartDate || raw.eventEndDate) {
    kind = 'event';
  } else {
    kind = 'shop';
  }

  return {
    id,
    name,
    code,
    branchType,
    kind,
    legalEntityId,
    companyLabel: legalEntityId ? companyNameById.get(legalEntityId) : undefined,
    city: raw.city ? String(raw.city) : undefined,
    state: raw.state ? String(raw.state) : undefined,
    monthSales: raw.monthSales != null ? Number(raw.monthSales) : undefined,
    displayTitle,
    displaySub,
  };
}

export const INCENTIVE_OUTLET_FILTERS: { key: IncentiveOutletFilter; label: string; short: string }[] = [
  { key: 'all', label: 'All outlets', short: 'All' },
  { key: 'shop', label: 'Shops & branches', short: 'Shops' },
  { key: 'partner', label: 'Channel partners', short: 'Partners' },
  { key: 'event', label: 'Events / mobile', short: 'Events' },
  { key: 'hq', label: 'HQ & depot', short: 'HQ' },
  { key: 'factory', label: 'Factory / plant', short: 'Plant' },
];

export function outletKindLabel(kind: IncentiveOutletKind): string {
  switch (kind) {
    case 'shop':
      return 'Shop';
    case 'partner':
      return 'Partner';
    case 'event':
      return 'Event';
    case 'hq':
      return 'HQ / depot';
    case 'factory':
      return 'Factory';
    default:
      return 'Outlet';
  }
}
