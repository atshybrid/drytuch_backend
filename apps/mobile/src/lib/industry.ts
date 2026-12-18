import type { AuthenticatedUser } from '@gumasta/types';

export type AppMode =
  | 'platform'
  | 'erp'
  | 'salon'
  | 'store'
  | 'workspace'
  | 'manufacturing'
  | 'cafe';

export function getAppMode(user: AuthenticatedUser | null): AppMode {
  if (!user) return 'erp';
  if (user.userType === 'PLATFORM') return 'platform';
  const code = user.industry?.code;
  if (code === 'MANUFACTURING') return 'manufacturing';
  if (code === 'CAFE_OFFICE') return 'cafe';
  if (code === 'SPA_SALON') return 'salon';
  if (code === 'ECOMMERCE') return 'store';
  if (code === 'WORKSPACE_RENT') return 'workspace';
  const perms = user.permissions ?? [];
  if (perms.some((p) => p.startsWith('manufacture.branch'))) return 'manufacturing';
  return 'erp';
}

export type DemoAccount = {
  label: string;
  mobile: string;
  mpin: string;
  mode: AppMode;
  industryCode?: string;
};

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: 'Honey Branch',
    mobile: '9876543299',
    mpin: '3299',
    mode: 'manufacturing',
    industryCode: 'MANUFACTURING',
  },
  { label: 'Distributor', mobile: '9100100001', mpin: '1001', mode: 'erp' as const },
  { label: 'Trader', mobile: '9100100002', mpin: '1002', mode: 'erp' as const },
  { label: 'Agri', mobile: '9100100003', mpin: '1003', mode: 'erp' as const },
  { label: 'Hardware', mobile: '9100100004', mpin: '1004', mode: 'erp' as const },
  {
    label: 'Nish Crafts',
    mobile: '9182859932',
    mpin: '1947',
    mode: 'store' as const,
    industryCode: 'ECOMMERCE',
  },
  {
    label: 'DryTuch',
    mobile: '8282868389',
    mpin: '1947',
    mode: 'store' as const,
    industryCode: 'ECOMMERCE',
  },
  {
    label: 'AMR Agro Foods',
    mobile: '7997778977',
    mpin: '8977',
    mode: 'store' as const,
    industryCode: 'ECOMMERCE',
  },
  { label: 'GlowSpa', mobile: '9000099999', mpin: '2468', mode: 'salon' as const },
  { label: 'Cafe Owner', mobile: '9100100007', mpin: '1234', mode: 'cafe' as const },
  { label: 'Cafe Manager', mobile: '9100100010', mpin: '1234', mode: 'cafe' as const },
  { label: 'Cafe Counter', mobile: '9100100008', mpin: '1234', mode: 'cafe' as const },
  { label: 'Cafe Kitchen', mobile: '9100100009', mpin: '1234', mode: 'cafe' as const },
  { label: 'Workspace', mobile: '9100100006', mpin: '1947', mode: 'workspace' as const },
];
