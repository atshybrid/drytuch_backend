import type { ViewStyle } from 'react-native';

/** Manufacturing / Honey branch desk — white surfaces, forest green accents */
export const TRADE_DESK = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  card: '#FFFFFF',
  surfaceMuted: '#F4FAF7',
  divider: '#E8EEF0',
  border: '#E8EEF0',
  /** Primary actions, active tabs, key icons */
  primary: '#2F6B47',
  /** Text/icons on green buttons */
  primaryDark: '#FFFFFF',
  iconOnLight: '#2F6B47',
  iconOnLightMuted: '#5A8A6E',
  forest: '#2F6B47',
  forestDeep: '#1B4332',
  forestMuted: '#5A8A6E',
  /** Legacy brown aliases → green for Honey white theme */
  earth: '#2F6B47',
  earthLight: '#2F6B47',
  text: '#0E1D15',
  textSecondary: '#4A6054',
  muted: '#66786C',
  meta: '#6A7E73',
  heroBg: '#F0F7F4',
  heroAccent: '#D4E8DD',
  positive: '#2D6A4F',
  alert: '#B3261E',
  navBar: '#FFFFFF',
  navBarBorder: '#E8EEF0',
  kpi: {
    sales: { tint: '#2F6B47', bg: '#F0F7F4', icon: '#2F6B47' },
    bills: { tint: '#2F6B47', bg: '#F4FAF7', icon: '#2F6B47' },
    cash: { tint: '#1B4332', bg: '#F0F7F4', icon: '#1B4332' },
    stock: { tint: '#3D7A5A', bg: '#F0F7F4', icon: '#3D7A5A' },
  },
} as const;

export function tradeDeskScreenStyle(): ViewStyle {
  return { backgroundColor: TRADE_DESK.bg };
}

/** Top safe area for legacy trade-desk stack screens (status bar clearance). */
export function tradeDeskTopInset(paddingTop: number): ViewStyle {
  return { paddingTop, backgroundColor: TRADE_DESK.bg };
}

export const MFG_TAB_ICONS: Record<string, string> = {
  BranchAttendance: 'account-check-outline',
  BranchHome: 'view-dashboard-outline',
  BranchSale: 'receipt',
  BranchStock: 'package-variant',
  BranchFinance: 'wallet-outline',
  BranchMore: 'dots-horizontal',
  FieldHome: 'view-dashboard-outline',
  FieldVisits: 'map-marker-check-outline',
  FieldSale: 'cart-outline',
  FieldCollect: 'wallet-outline',
  FieldMore: 'dots-horizontal',
  DepotHome: 'view-dashboard-outline',
  DepotStock: 'package-variant',
  DepotRequests: 'truck-delivery-outline',
  DepotMore: 'dots-horizontal',
};
