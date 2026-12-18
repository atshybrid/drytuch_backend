import type { StoreThemeId } from '@/lib/store-theme';

export type AdminThemeTokens = {
  paper: string;
  panel: string;
  ink: string;
  inkSoft: string;
  accent: string;
  accentDeep: string;
  line: string;
  green: string;
  greenBg: string;
  red: string;
  redBg: string;
  sidebarBg: string;
  accentOnSidebar: string;
};

export const ADMIN_THEME: Record<StoreThemeId, AdminThemeTokens> = {
  'home-decor': {
    paper: '#FAF9F6',
    panel: '#FFFFFF',
    ink: '#181614',
    inkSoft: '#6B6459',
    accent: '#B9791F',
    accentDeep: '#8F5D15',
    line: '#E7E2D8',
    green: '#4B6650',
    greenBg: '#EAF1E8',
    red: '#A34F2E',
    redBg: '#F5E9E4',
    sidebarBg: '#181614',
    accentOnSidebar: '#B9791F',
  },
  'dried-foods': {
    paper: '#F3E8D2',
    panel: '#FFFFFF',
    ink: '#2B1B12',
    inkSoft: '#6B5A48',
    accent: '#D4A017',
    accentDeep: '#8F5D15',
    line: '#D9C9A8',
    green: '#4B6650',
    greenBg: '#EAF1E8',
    red: '#A34F2E',
    redBg: '#F5E9E4',
    sidebarBg: '#2B1B12',
    accentOnSidebar: '#D4A017',
  },
  'farm-mill': {
    paper: '#F4F1EA',
    panel: '#FFFFFF',
    ink: '#2A3328',
    inkSoft: '#5C6B5E',
    accent: '#B8956B',
    accentDeep: '#8F7048',
    line: '#E0D9CC',
    green: '#3D5A45',
    greenBg: '#E8F0E6',
    red: '#A34F2E',
    redBg: '#F5E9E4',
    sidebarBg: '#3D5A45',
    accentOnSidebar: '#B8956B',
  },
  hexbee: {
    paper: '#FFFBF5',
    panel: '#FFFFFF',
    ink: '#2A1E0F',
    inkSoft: '#6B5A48',
    accent: '#E8A317',
    accentDeep: '#C4840F',
    line: '#E8DFD0',
    green: '#5C7A3A',
    greenBg: '#EEF4E4',
    red: '#A34F2E',
    redBg: '#F5E9E4',
    sidebarBg: '#3D2914',
    accentOnSidebar: '#E8A317',
  },
  generic: {
    paper: '#F3EFE6',
    panel: '#FFFFFF',
    ink: '#1B4332',
    inkSoft: '#5C6B63',
    accent: '#40916C',
    accentDeep: '#1B4332',
    line: '#E2DDD4',
    green: '#2D6A4F',
    greenBg: '#E8F5EE',
    red: '#A34F2E',
    redBg: '#F5E9E4',
    sidebarBg: '#1B4332',
    accentOnSidebar: '#40916C',
  },
};

export function adminBrandSlug(storeLabel: string) {
  const w = storeLabel.trim().split(/\s+/)[0] || 'store';
  return w.toLowerCase().replace(/[^a-z0-9]/g, '') || 'admin';
}
