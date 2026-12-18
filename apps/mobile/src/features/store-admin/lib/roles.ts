/**
 * Roles & permissions. Codes match the backend role names.
 * STORE_OPERATIONS and FULFILLMENT are new — the backend needs to add them (see README → Backend changes).
 */
import type { AuthenticatedUser } from '@gumasta/types';

export type Role = 'owner' | 'ops' | 'packer' | 'ca';
export type Permission =
  | 'revenue' | 'products' | 'settings' | 'payments' | 'collect' | 'refund' | 'fulfill' | 'contact' | 'gst' | 'team';
export type TabKey = 'HomeTab' | 'OrdersTab' | 'ProductsTab' | 'MoreTab' | 'ShipTab' | 'AccountTab' | 'PackTab' | 'GstTab';

export const ROLES: Record<Role, { label: string; code: string; tone: 'primary' | 'info' | 'warn' | 'ok'; desc: string; tabs: TabKey[]; perms: Permission[] }> = {
  owner: {
    label: 'Store owner', code: 'TENANT_ADMIN', tone: 'primary',
    desc: 'Everything: sales, products, settings, refunds and team.',
    tabs: ['HomeTab', 'OrdersTab', 'ProductsTab', 'MoreTab'],
    perms: ['revenue', 'products', 'settings', 'payments', 'collect', 'refund', 'fulfill', 'contact', 'gst', 'team'],
  },
  ops: {
    label: 'Order manager', code: 'STORE_OPERATIONS', tone: 'info',
    desc: 'Orders, shipping and COD collection. No products, settings or refunds.',
    tabs: ['HomeTab', 'OrdersTab', 'ShipTab', 'AccountTab'],
    perms: ['payments', 'collect', 'fulfill', 'contact'],
  },
  packer: {
    label: 'Packer', code: 'FULFILLMENT', tone: 'warn',
    desc: 'Pack queue only. No payments, revenue or customer phone numbers.',
    tabs: ['PackTab', 'AccountTab'],
    perms: ['fulfill'],
  },
  ca: {
    label: 'Accountant', code: 'ACCOUNTANT', tone: 'ok',
    desc: 'GSTR-1 view and CSV export only.',
    tabs: ['GstTab', 'AccountTab'],
    perms: ['gst'],
  },
};

export const PERMISSION_LABELS: [Permission, string][] = [
  ['revenue', 'See sales and revenue'], ['products', 'Edit products and stock'], ['settings', 'Change store settings'],
  ['payments', 'View payments'], ['collect', 'Mark COD cash collected'], ['refund', 'Refund orders'],
  ['fulfill', 'Pack and ship orders'], ['contact', 'Call or WhatsApp customers'], ['gst', 'View and export GSTR-1'], ['team', 'Add team members'],
];

export const can = (role: Role, p: Permission) => ROLES[role].perms.includes(p);

/** Backend role codes → app role. A user with TENANT_ADMIN always wins. */
export function roleFromCodes(codes: string[]): Role {
  if (codes.includes('TENANT_ADMIN')) return 'owner';
  if (codes.includes('STORE_OPERATIONS')) return 'ops';
  if (codes.includes('FULFILLMENT')) return 'packer';
  return 'ca';
}

/** Map platform JWT user → store desk role (tabs + Can checks). */
export function roleFromUser(user: AuthenticatedUser | null | undefined): Role {
  if (!user) return 'ca';
  const codes = user.roles?.map((r) => r.code) ?? [];
  const perms = user.permissions ?? [];
  if (codes.includes('TENANT_ADMIN') || perms.includes('tenant.update')) return 'owner';
  if (codes.includes('STORE_OPERATIONS') || perms.includes('store.orders.manage')) return 'ops';
  if (codes.includes('FULFILLMENT') || perms.includes('store.fulfill.pack')) return 'packer';
  if (
    codes.includes('ACCOUNTANT') ||
    (perms.includes('accounting.gstr1.read') &&
      !perms.includes('catalog.tenant-product.update') &&
      !perms.includes('tenant.update'))
  ) {
    return 'ca';
  }
  if (perms.includes('catalog.tenant-product.update')) return 'owner';
  if (user.industry?.code === 'ECOMMERCE' && perms.length > 0) return 'owner';
  return roleFromCodes(codes);
}

export type Account = { mobile: string; name: string; role: Role; /** demo mode only */ mpin?: string | null; hasMpin?: boolean };

/** SAMPLE accounts for demo mode only. */
export const DEMO_ACCOUNTS: Account[] = [
  { mobile: '9848012345', name: 'Nagendra', role: 'owner', mpin: '2580', hasMpin: true },
  { mobile: '9000011111', name: 'Sravani K', role: 'ops', mpin: '2580', hasMpin: true },
  { mobile: '9000022222', name: 'Raju B', role: 'packer', mpin: '2580', hasMpin: true },
  { mobile: '9000033333', name: 'Ravi Kumar', role: 'ca', mpin: '2580', hasMpin: true },
];

export const formatMobile = (m: string) => `+91 ${m.slice(0, 5)} ${m.slice(5)}`;
export const maskMobile = (m: string) => `+91 ••••• ${m.slice(5)}`;
