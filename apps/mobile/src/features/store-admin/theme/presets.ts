import { luminance, mix, onColor } from './color';

/** Store themes. The backend sends `theme` (home-decor / farm-mill / hexbee) and brand colors in tenant settings. */
export type StorePreset = {
  key: 'home-decor' | 'farm-mill' | 'hexbee';
  name: string;
  short: string;
  tagline: string;
  domain: string;
  primary: string;
  accent: string;
};

export const PRESETS: Record<StorePreset['key'], StorePreset> = {
  'home-decor': { key: 'home-decor', name: 'Nish Crafts', short: 'NC', tagline: 'Handmade home décor', domain: 'nishcrafts.in', primary: '#A63D63', accent: '#E0913A' },
  'farm-mill': { key: 'farm-mill', name: 'AMR Agro Foods', short: 'AM', tagline: 'Spices, millets & oils', domain: 'amragro.in', primary: '#2F6A3E', accent: '#D2A019' },
  hexbee: { key: 'hexbee', name: 'HexBee Farms', short: 'HB', tagline: 'Raw honey, ghee & oils', domain: 'hexbeefarms.com', primary: '#B8690A', accent: '#F2C14E' },
};

export const BRAND_SWATCHES = ['#A63D63', '#2F6A3E', '#B8690A', '#4B47B8', '#0E7C86', '#C2410C', '#1F2937', '#7C3AED'];

export type Palette = {
  bg: string; surface: string; surface2: string; text: string; muted: string; line: string;
  primary: string; primaryDeep: string; primarySoft: string; primaryInk: string; onPrimary: string; accent: string;
  ok: string; okSoft: string; warn: string; warnSoft: string; bad: string; badSoft: string; info: string; infoSoft: string;
};

/** Derives the full palette from one brand color, for light or dark mode. */
export function buildPalette(primary: string, accent: string, dark: boolean): Palette {
  if (!dark) {
    return {
      bg: mix(primary, '#F7F6F3', 0.045),
      surface: '#FFFFFF',
      surface2: mix(primary, '#F1EFEC', 0.06),
      text: '#18161C',
      muted: '#67646D',
      line: mix(primary, '#E6E3DF', 0.09),
      primary,
      primaryDeep: mix(primary, '#000000', 0.6),
      primarySoft: mix(primary, '#FFFFFF', 0.12),
      primaryInk: luminance(primary) > 0.18 ? mix(primary, '#000000', 0.55) : primary,
      onPrimary: onColor(primary),
      accent,
      ok: '#1E7A4C', okSoft: '#E2F2E9', warn: '#955800', warnSoft: '#FCEFD8',
      bad: '#B3261E', badSoft: '#FBE5E2', info: '#1F5FA8', infoSoft: '#E3EDFA',
    };
  }
  const p = luminance(primary) < 0.1 ? mix(primary, '#FFFFFF', 0.72) : primary;
  return {
    bg: mix(p, '#0F0E12', 0.07),
    surface: mix(p, '#1A191E', 0.07),
    surface2: mix(p, '#24222A', 0.09),
    text: '#F2F0F4',
    muted: '#A29EA8',
    line: mix(p, '#2F2D35', 0.12),
    primary: p,
    primaryDeep: mix(p, '#000000', 0.5),
    primarySoft: mix(p, '#1A191E', 0.22),
    primaryInk: mix(p, '#FFFFFF', 0.62),
    onPrimary: onColor(p),
    accent,
    ok: '#5DCB90', okSoft: '#16301F', warn: '#F2B65C', warnSoft: '#33260F',
    bad: '#F28B82', badSoft: '#3B1A17', info: '#8AB4F8', infoSoft: '#172539',
  };
}

export const fonts = {
  display: 'BricolageGrotesque_800ExtraBold',
  displayBold: 'BricolageGrotesque_700Bold',
  body: 'Figtree_500Medium',
  bodyRegular: 'Figtree_400Regular',
  bodySemi: 'Figtree_600SemiBold',
  bodyBold: 'Figtree_700Bold',
  mono: 'JetBrainsMono_600SemiBold',
};

export const radius = { sm: 11, md: 14, lg: 20, xl: 26, pill: 999 };
export const space = (n: number) => n * 4;
