export const colors = {
  /** Pre-auth splash & login — neutral Gumasta brand, not industry-specific */
  gumasta: {
    primary: '#1a56db',
    primaryDark: '#1e429f',
    bg: '#ffffff',
    card: '#ffffff',
    text: '#0f172a',
    muted: '#64748b',
    border: '#e2e8f0',
    accent: '#6366f1',
  },
  erp: {
    primary: '#1a56db',
    primaryDark: '#1e429f',
    bg: '#f1f5f9',
    card: '#ffffff',
    text: '#0f172a',
    muted: '#64748b',
    border: '#e2e8f0',
    accent: '#0ea5e9',
  },
  salon: {
    primary: '#1F4D3A',
    primaryDark: '#163B2C',
    bg: '#F7F3EC',
    card: '#ffffff',
    text: '#1A2420',
    muted: '#5C6B63',
    border: 'rgba(31,77,58,0.12)',
    accent: '#C4A484',
  },
  store: {
    primary: '#1b4332',
    primaryDark: '#0f2a1f',
    bg: '#f3efe6',
    card: '#ffffff',
    text: '#1a1a17',
    muted: '#6b6560',
    border: 'rgba(27,67,50,0.12)',
    accent: '#40916c',
  },
  platform: {
    primary: '#1a56db',
    primaryDark: '#1e429f',
    bg: '#f1f5f9',
    card: '#ffffff',
    text: '#0f172a',
    muted: '#64748b',
    border: '#e2e8f0',
    accent: '#6366f1',
  },
  workspace: {
    primary: '#1E3A5F',
    primaryDark: '#152A45',
    bg: '#f8fafc',
    card: '#ffffff',
    text: '#0f172a',
    muted: '#64748b',
    border: 'rgba(30,58,95,0.12)',
    accent: '#3b82f6',
  },
  manufacturing: {
    primary: '#2F6B47',
    primaryDark: '#1B4332',
    bg: '#FFFFFF',
    card: '#FFFFFF',
    text: '#0E1D15',
    muted: '#66786C',
    border: '#E8EEF0',
    accent: '#2F6B47',
  },
  cafe: {
    primary: '#D35400',
    primaryDark: '#A84300',
    bg: '#F8F9FA',
    card: '#ffffff',
    text: '#212121',
    muted: '#757575',
    border: '#e7e5e4',
    accent: '#F59E0B',
  },
};

export type AppTheme = typeof colors.erp;

export function themeForIndustry(code: string | undefined | null): AppTheme {
  if (code === 'MANUFACTURING') return colors.manufacturing;
  if (code === 'CAFE_OFFICE') return colors.cafe;
  if (code === 'SPA_SALON') return colors.salon;
  if (code === 'ECOMMERCE') return colors.store;
  if (code === 'WORKSPACE_RENT') return colors.workspace;
  if (!code || code === 'PLATFORM') return colors.platform;
  return colors.erp;
}
