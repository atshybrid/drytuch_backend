/**
 * Gumasta Cafe — semantic colors (reference UI: warm terracotta + neutral surfaces).
 * Use with Paper `useTheme()` for primary; use these for status/metrics only.
 */
export const cafeSemantic = {
  brand: '#D35400',
  brandDark: '#A84300',
  brandSoft: '#FFEDD5',
  screenBg: '#F8F9FA',
  surface: '#FFFFFF',
  text: '#212121',
  textSecondary: '#757575',
  border: '#E7E5E4',
  divider: '#F5F5F4',
  success: { fg: '#15803d', bg: '#DCFCE7', soft: '#F0FDF4' },
  warning: { fg: '#C2410C', bg: '#FFEDD5', soft: '#FFF7ED' },
  error: { fg: '#B91C1C', bg: '#FEE2E2', soft: '#FEF2F2' },
  info: { fg: '#1D4ED8', bg: '#DBEAFE', soft: '#EFF6FF' },
  neutral: { fg: '#57534E', bg: '#F4F4F5', soft: '#FAFAF9' },
} as const;

export type CafeStatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

export function cafeStatusColors(tone: CafeStatusTone) {
  return cafeSemantic[tone];
}
