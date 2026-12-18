import { isMfgBranchDeskOnly, branchDeskHomePath } from '@/features/manufacturing/branches/branch-permissions';
import { getMfgLegalEntityId, isMfgLegalEntityScopeLocked, syncMfgLegalEntityFromToken } from '@/lib/mfg-permissions';

export const MFG_CHILD_COMPANY_DESK_PATH = '/manufacturing/trade/child';

export function childTradeDeskPath(legalEntityId?: string) {
  if (!legalEntityId?.trim()) return MFG_CHILD_COMPANY_DESK_PATH;
  return `${MFG_CHILD_COMPANY_DESK_PATH}?legalEntityId=${encodeURIComponent(legalEntityId.trim())}`;
}

/** Keep owner HQ preview `legalEntityId` when navigating child desk tabs. */
export function withChildTradeLegalEntity(href: string, legalEntityId?: string): string {
  if (!legalEntityId?.trim()) return href;
  const [path, search] = href.split('?');
  const params = new URLSearchParams(search ?? '');
  params.set('legalEntityId', legalEntityId.trim());
  const q = params.toString();
  return q ? `${path}?${q}` : path;
}

const MPIN_FLAG_KEY = 'gumasta_mfg_mpin_must_change';

export function setMfgMpinMustChange(required: boolean) {
  if (typeof window === 'undefined') return;
  if (required) localStorage.setItem(MPIN_FLAG_KEY, '1');
  else localStorage.removeItem(MPIN_FLAG_KEY);
}

export function getMfgMpinMustChange(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(MPIN_FLAG_KEY) === '1';
}

export function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 1023px)').matches;
}

/** Normalize login route checks (trailing slash, mobile vs desk). */
export function isManufacturingLoginPath(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, '') || '/';
  return p === '/manufacturing/login' || p === '/m/manufacturing/login';
}

const CHILD_DESK_ROLE_CODES = new Set(['MFG_TRADE_DEPOT_STOCK_ADMIN', 'MFG_UNIT_TS']);

export function manufacturingPostLoginPath(
  permissions?: string[],
  accessToken?: string,
  roleCodes?: string[],
): string {
  if (accessToken) syncMfgLegalEntityFromToken(accessToken);
  if (isMobileViewport()) return '/m/manufacturing';
  if (permissions && isMfgBranchDeskOnly(permissions)) return branchDeskHomePath();
  const roles = roleCodes ?? [];
  const childDeskRole = roles.some((c) => CHILD_DESK_ROLE_CODES.has(c));
  if (isMfgLegalEntityScopeLocked() || childDeskRole) {
    return childTradeDeskPath(getMfgLegalEntityId());
  }
  return '/manufacturing';
}
