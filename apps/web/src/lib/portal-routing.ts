import { setAdminTokens, clearAdminToken } from '@/lib/api/admin-auth';
import { setAdminStoreContext, getPortalLoginUrl, inferTenantProductFromPath, type TenantProduct } from '@/lib/api/config';
import { setPlatformTokens, clearPlatformToken } from '@/lib/api/platform';
import { setSalonTokens, clearSalonToken } from '@/lib/api/salon';
import { setWorkspaceTokens, clearWorkspaceToken } from '@/lib/api/workspace';
import { setCafeSession, clearCafeToken } from '@/lib/api/cafe';
import {
  setManufacturingTokens,
  clearManufacturingToken,
} from '@/lib/api/manufacturing';
import { setMfgPermissions } from '@/lib/mfg-permissions';

export type PortalUser = {
  firstName?: string;
  userType?: string;
  industry?: { code: string; name?: string } | null;
  roles?: Array<{ code?: string } | string>;
  permissions?: string[];
  storeSlug?: string | null;
  storeName?: string | null;
};

export type PortalDestination = { path: string; label: string };

function roleCodes(user: PortalUser): string[] {
  return (user.roles ?? []).map((r) =>
    typeof r === 'string' ? r : String(r.code ?? ''),
  );
}

/** Cafe desk entry by role (kitchen / counter / full admin). */
export function routeCafeDesk(roles: string[]): string {
  const isKitchenOnly =
    roles.includes('CAFE_KITCHEN') &&
    !roles.includes('CAFE_COUNTER') &&
    !roles.includes('TENANT_ADMIN') &&
    !roles.includes('CAFE_MANAGER');
  if (isKitchenOnly) return '/cafe/kitchen';

  const isCounterOnly =
    roles.includes('CAFE_COUNTER') &&
    !roles.includes('TENANT_ADMIN') &&
    !roles.includes('CAFE_MANAGER');
  if (isCounterOnly) return '/cafe/counter';

  return '/cafe';
}

/** Route signed-in user to the right product dashboard (industry + role). */
export function routeAfterLogin(user: PortalUser): PortalDestination {
  if (user.userType === 'PLATFORM') {
    return { path: '/superadmin', label: 'Super Admin' };
  }

  const roles = roleCodes(user);
  const isCaOnly =
    roles.includes('ACCOUNTANT') && !roles.includes('TENANT_ADMIN');

  if (isCaOnly) {
    if (user.industry?.code === 'SPA_SALON') {
      return { path: '/salon/accounting', label: 'CA · GST reports' };
    }
    if (user.industry?.code === 'WORKSPACE_RENT') {
      return { path: '/workspace/accounting', label: 'CA · GST reports' };
    }
    if (user.industry?.code === 'CAFE_OFFICE') {
      return { path: '/cafe', label: 'Cafe desk' };
    }
    return { path: '/admin/gst', label: 'CA · GST reports' };
  }

  const perms = user.permissions ?? [];
  const isManufacturingDesk =
    user.industry?.code === 'MANUFACTURING' ||
    perms.some((p) => p.startsWith('manufacture.'));

  if (isManufacturingDesk) {
    return { path: '/manufacturing', label: 'Manufacturing desk' };
  }

  switch (user.industry?.code) {
    case 'SPA_SALON':
      return { path: '/salon', label: 'Salon desk' };
    case 'WORKSPACE_RENT':
      return { path: '/workspace', label: 'Workspace admin' };
    case 'CAFE_OFFICE':
      return { path: routeCafeDesk(roles), label: 'Cafe desk' };
    case 'ECOMMERCE':
      return { path: '/admin', label: 'Store admin' };
    default:
      return { path: '/admin', label: 'Business desk' };
  }
}

function normalizeRoles(user: PortalUser): Array<{ code: string }> {
  return (user.roles ?? []).map((r) =>
    typeof r === 'string' ? { code: r } : { code: String(r.code ?? '') },
  );
}

export function persistPortalSession(
  accessToken: string,
  refreshToken: string,
  user: PortalUser,
  dest: PortalDestination,
) {
  if (dest.path === '/superadmin') {
    setPlatformTokens(accessToken, refreshToken);
    return;
  }
  if (dest.path.startsWith('/salon')) {
    setSalonTokens(accessToken, refreshToken);
    return;
  }
  if (dest.path.startsWith('/workspace')) {
    setWorkspaceTokens(accessToken, refreshToken);
    return;
  }
  if (dest.path.startsWith('/cafe')) {
    setCafeSession(accessToken, refreshToken, {
      permissions: user.permissions,
      roles: normalizeRoles(user),
    });
    return;
  }
  if (dest.path.startsWith('/manufacturing')) {
    setManufacturingTokens(accessToken, refreshToken);
    setMfgPermissions(user.permissions ?? []);
    return;
  }
  setAdminTokens(accessToken, refreshToken);
  setAdminStoreContext({
    storeSlug: user.storeSlug,
    storeName: user.storeName,
    roles: user.roles,
  });
}

/** Clear every product session (unified sign-out). */
export function clearAllProductSessions() {
  clearCafeToken();
  clearSalonToken();
  clearWorkspaceToken();
  clearManufacturingToken();
  clearAdminToken();
  clearPlatformToken();
}

/** Clear every product session (unified sign-out). */
export function logoutToPortal(product?: TenantProduct) {
  clearAllProductSessions();
  if (typeof window !== 'undefined') {
    window.location.href = getPortalLoginUrl(product ?? inferTenantProductFromPath());
  }
}

export const INDUSTRY_PRODUCTS = [
  {
    code: 'ECOMMERCE',
    name: 'Online store',
    desc: 'Catalog, orders, GST, Delhivery · your domain',
    emoji: '🛒',
    desk: '/admin',
    public: 'Custom domain shop',
  },
  {
    code: 'SPA_SALON',
    name: 'Salon & spa',
    desc: 'Billing, calendar, packages, booking page',
    emoji: '💆',
    desk: '/salon',
    public: '/book/your-slug',
  },
  {
    code: 'CAFE_OFFICE',
    name: 'Office cafe',
    desc: 'Counter, KOT, passes, inventory, payroll',
    emoji: '☕',
    desk: '/cafe',
    public: 'Staff on Gumasta login',
  },
  {
    code: 'WORKSPACE_RENT',
    name: 'Workspace lease',
    desc: 'Units, leases, billing, lessee portal',
    emoji: '🏢',
    desk: '/workspace',
    public: '/rent/your-slug',
  },
  {
    code: 'ERP',
    name: 'Distribution ERP',
    desc: 'Inventory, partners, territories, mobile app',
    emoji: '📦',
    desk: '/admin',
    public: 'Mobile + MPIN',
  },
  {
    code: 'MANUFACTURING',
    name: 'Food manufacturing',
    desc: 'Procurement, tanks, packing, B2B sales, schemes',
    emoji: '🍯',
    desk: '/manufacturing',
    public: 'Vedic Hivery · MPIN login',
  },
] as const;
