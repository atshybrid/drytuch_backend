/** Shared mobile design tokens — keep in sync with .cursor/rules/gumasta-design-system.mdc */
import { cafeSemantic } from './cafe-semantic';

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 12,
  md: 14,
  lg: 16,
  xl: 20,
} as const;

export const typography = {
  /** Stack / hub screens (Staff & HR, More) */
  screenTitle: { fontSize: 28, fontWeight: '800' as const, letterSpacing: -0.4 },
  /** Standard inner screen header (Attendance, Inventory, Finance) */
  pageTitle: { fontSize: 22, fontWeight: '800' as const, letterSpacing: -0.3 },
  sectionTitle: { fontSize: 17, fontWeight: '800' as const },
  cardTitle: { fontSize: 16, fontWeight: '800' as const },
  body: { fontSize: 15, fontWeight: '500' as const, lineHeight: 22 },
  bodyMedium: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '700' as const, letterSpacing: 0.6 },
  caption: { fontSize: 12, fontWeight: '500' as const },
  eyebrow: { fontSize: 13, fontWeight: '600' as const },
} as const;

export const elevation = {
  card: { elevation: 1 },
  none: { elevation: 0 },
} as const;

export const screenPadding = spacing.lg;

/** Cafe-specific re-export for non-Paper style blocks */
export const cafeColors = cafeSemantic;

export const touchTarget = 44;
