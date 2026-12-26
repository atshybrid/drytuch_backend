import type { StoreCategory, StoreConfig } from '@/lib/api/types';

/** Layout family — inner pages (catalog, PDP, cart, checkout, admin) branch on this. */
export type StoreThemeId = 'dried-foods' | 'home-decor' | 'farm-mill' | 'hexbee' | 'generic';

/** Visual skin chosen per tenant (StoreSettings.themeKey). Each skin maps onto a layout family. */
export type StoreSkinId = StoreThemeId | 'bloom-craft';

export const SKIN_FAMILY: Record<StoreSkinId, StoreThemeId> = {
  'dried-foods': 'dried-foods',
  'home-decor': 'home-decor',
  'farm-mill': 'farm-mill',
  hexbee: 'hexbee',
  generic: 'generic',
  'bloom-craft': 'home-decor',
};

export type BusinessTypeOption = { id: string; label: string; skins: StoreSkinId[] };

/** Business type → recommended skins (first = default). Used by the admin theme picker. */
export const BUSINESS_TYPES: BusinessTypeOption[] = [
  { id: 'flowers-gifts', label: 'Flowers, bouquets & gifts', skins: ['bloom-craft', 'home-decor'] },
  { id: 'handicrafts', label: 'Handicrafts & home décor', skins: ['home-decor', 'bloom-craft'] },
  { id: 'organic-food', label: 'Organic food & farm produce', skins: ['farm-mill', 'hexbee'] },
  { id: 'honey-oils', label: 'Honey, ghee & oils', skins: ['hexbee', 'farm-mill'] },
  { id: 'snacks-dry', label: 'Dry fruits, snacks & grocery', skins: ['dried-foods', 'generic'] },
  { id: 'general', label: 'General store', skins: ['generic', 'home-decor'] },
];

export function isStoreSkinId(v: unknown): v is StoreSkinId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(SKIN_FAMILY, v);
}

type ThemedStore = { slug?: string | null; themeKey?: string | null } | null | undefined;

export type ThemeBrandPreset = {
  id: StoreSkinId;
  label: string;
  blurb: string;
  primaryColor: string;
  secondaryColor: string;
  primaryLabel: string;
  secondaryLabel: string;
};

/** Single source of truth for admin defaults + shop CSS fallbacks. */
export const THEME_BRAND_PRESETS: Record<StoreSkinId, ThemeBrandPreset> = {
  'bloom-craft': {
    id: 'bloom-craft',
    label: 'Bloom — flowers & gifting (app style)',
    blurb: 'Chenille rose + stem green on petal white. App-style mobile shop with quick bouquet booking.',
    primaryColor: '#2A1622',
    secondaryColor: '#E0457B',
    primaryLabel: 'Plum ink (primary)',
    secondaryLabel: 'Rose (accent)',
  },
  'farm-mill': {
    id: 'farm-mill',
    label: 'Farm mill / organic',
    blurb: 'Sage green + wheat — natural AMR Agro style.',
    primaryColor: '#3D5A45',
    secondaryColor: '#B8956B',
    primaryLabel: 'Sage forest (primary)',
    secondaryLabel: 'Wheat gold (accent)',
  },
  hexbee: {
    id: 'hexbee',
    label: 'HexBee / honey & oils',
    blurb: 'Warm brown + golden honey — animated storefront.',
    primaryColor: '#3A2210',
    secondaryColor: '#F4A916',
    primaryLabel: 'Cocoa brown (primary)',
    secondaryLabel: 'Honey gold (accent)',
  },
  'home-decor': {
    id: 'home-decor',
    label: 'Home décor',
    blurb: 'Warm ink + clay accent — craft atelier.',
    primaryColor: '#2A221C',
    secondaryColor: '#8B7355',
    primaryLabel: 'Ink (primary)',
    secondaryLabel: 'Clay (accent)',
  },
  'dried-foods': {
    id: 'dried-foods',
    label: 'Dried foods / grocery',
    blurb: 'Forest + leaf green — pantry shop.',
    primaryColor: '#1B4332',
    secondaryColor: '#40916C',
    primaryLabel: 'Forest (primary)',
    secondaryLabel: 'Leaf green (accent)',
  },
  generic: {
    id: 'generic',
    label: 'Generic shop',
    blurb: 'Default storefront palette.',
    primaryColor: '#1B4332',
    secondaryColor: '#40916C',
    primaryLabel: 'Primary color',
    secondaryLabel: 'Secondary color',
  },
};

export function themeBrandPreset(store?: ThemedStore): ThemeBrandPreset {
  return THEME_BRAND_PRESETS[themeSkinForStore(store)];
}

export type ThemePlane = {
  slug: string;
  short: string;
  title: string;
  blurb: string;
  cover?: string;
};

const HOME_DECOR_SLUGS = new Set(['nishcrafts', 'nish-crafts']);
const FARM_MILL_SLUGS = new Set(['amragrofoods', 'amr-agro', 'amr-agro-foods']);
const HEXBEE_SLUGS = new Set(['hexbee', 'hex-bee']);

function themeHintFromBrowserHost(): StoreThemeId | null {
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname.toLowerCase();
  if (host.includes('nishcraft') || host.includes('nish-craft')) return 'home-decor';
  if (host.includes('amragro') || host.includes('amr-agro')) return 'farm-mill';
  if (host.includes('hexbee') || host.includes('hexbeefarms')) return 'hexbee';
  if (host.includes('drytuch')) return 'dried-foods';
  return null;
}

/** Exact skin: tenant's saved themeKey first, then the legacy slug/domain guess. */
export function themeSkinForStore(store?: ThemedStore): StoreSkinId {
  const key = store?.themeKey?.trim();
  if (isStoreSkinId(key)) return key;
  return legacyThemeIdForStore(store);
}

/** Bouquet studio: on for the flower skin; a store can turn it off with themeConfig.studio = false. */
export function studioEnabled(store?: (ThemedStore & { themeConfig?: Record<string, unknown> | null }) | null): boolean {
  return themeSkinForStore(store) === 'bloom-craft' && store?.themeConfig?.studio !== false;
}

/** Layout family for inner pages (bloom-craft → home-decor). */
export function themeIdForStore(store?: ThemedStore): StoreThemeId {
  return SKIN_FAMILY[themeSkinForStore(store)];
}

function legacyThemeIdForStore(store?: ThemedStore): StoreThemeId {
  const hinted = themeHintFromBrowserHost();
  const slug = (store?.slug || '').toLowerCase();

  if (HOME_DECOR_SLUGS.has(slug) || slug.includes('craft') || slug.includes('decor')) {
    return 'home-decor';
  }
  if (
    FARM_MILL_SLUGS.has(slug) ||
    slug.includes('amragro') ||
    slug.includes('agro-food')
  ) {
    return 'farm-mill';
  }
  if (HEXBEE_SLUGS.has(slug) || slug.includes('hexbee')) {
    return 'hexbee';
  }
  // Custom domain host hint before slug heuristics (wrong slug when API fails)
  if (hinted) return hinted;
  if (slug === 'drytuch' || slug.includes('dry')) return 'dried-foods';
  return 'generic';
}

/** Map live API categories into aisle planes (covers + blurbs). */
export function planesFromCategories(
  categories: StoreCategory[],
  theme: StoreThemeId,
): ThemePlane[] {
  if (!categories.length) {
    if (theme === 'home-decor') {
      return [
        { slug: 'wall-decor', short: 'Wall', title: 'Wall Decor', blurb: 'Art, mirrors & relief' },
        { slug: 'lighting', short: 'Light', title: 'Lighting', blurb: 'Lamps & pendants' },
        { slug: 'textiles', short: 'Soft', title: 'Textiles', blurb: 'Cushions & throws' },
        { slug: 'tabletop', short: 'Table', title: 'Tabletop', blurb: 'Bowls & vessels' },
        { slug: 'planters', short: 'Green', title: 'Planters', blurb: 'Indoor vessels' },
      ];
    }
    if (theme === 'farm-mill') {
      return [
        { slug: 'millets', short: 'Millets', title: 'Millets', blurb: 'Stone-milled grains' },
        { slug: 'pulses', short: 'Pulses', title: 'Pulses', blurb: 'Mill-cleaned dals' },
        {
          slug: 'cold-pressed-oils',
          short: 'Oils',
          title: 'Cold-Pressed Oils',
          blurb: 'Wooden-ghani oils',
        },
        { slug: 'flours', short: 'Flours', title: 'Flours', blurb: 'Fresh-ground atta' },
        { slug: 'spices', short: 'Spices', title: 'Spices', blurb: 'Farm-dried & ground' },
      ];
    }
    if (theme === 'hexbee') {
      return [
        { slug: 'honey', short: 'Honey', title: 'Honey', blurb: 'Raw & forest honey' },
        { slug: 'ghee', short: 'Ghee', title: 'Ghee', blurb: 'Bilona & A2 ghee' },
        {
          slug: 'cold-pressed-oils',
          short: 'Oils',
          title: 'Cold-Pressed Oils',
          blurb: 'Ghani-pressed oils',
        },
      ];
    }
    return [];
  }

  return [...categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .filter((c) => c.active !== false)
    .map((c) => ({
      slug: c.slug,
      short: c.name.split(' ')[0] ?? c.name,
      title: c.name,
      blurb:
        c.description?.slice(0, 48) ||
        (theme === 'home-decor'
          ? 'Curated for the home'
          : theme === 'farm-mill'
            ? 'From our mill'
            : theme === 'hexbee'
              ? 'From HexBee'
              : 'Shop this aisle'),
      cover: c.image || undefined,
    }));
}

export function homeCopy(store: StoreConfig | undefined, theme: StoreThemeId) {
  if (theme === 'home-decor') {
    return {
      searchPlaceholder: 'Search mirrors, lamps, cushions…',
      bestsellers: 'Studio picks',
      categoriesTitle: 'Collections',
      categoriesEyebrow: 'The atelier',
      ctaTitle: 'Bring the look home',
      ctaBody: 'Explore handcrafted décor pieces — made to style modern Indian spaces.',
      ctaShop: 'Browse collection',
      shelfTitle: 'Featured pieces',
      tagline:
        store?.metaDescription ||
        'Handcrafted home décor — wall art, lighting, textiles & planters for considered spaces.',
    };
  }

  if (theme === 'dried-foods') {
    return {
      searchPlaceholder: 'Search dry vegetables, fruits, meat…',
      bestsellers: 'Bestsellers',
      categoriesTitle: 'Shop by category',
      categoriesEyebrow: 'Categories',
      ctaTitle: 'Ready to stock your pantry?',
      ctaBody: 'Browse the full catalog or track an order you already placed.',
      ctaShop: 'Open shop',
      shelfTitle: 'Popular picks',
      tagline:
        store?.metaDescription ||
        'Naturally dried vegetables, fruits & meat — green-sourced, easy to shop.',
    };
  }

  if (theme === 'farm-mill') {
    return {
      searchPlaceholder: 'Search chilli, turmeric, masala…',
      bestsellers: 'Best sellers',
      categoriesTitle: 'Our spices',
      categoriesEyebrow: 'Shop',
      ctaTitle: 'Bring the farm to your kitchen',
      ctaBody: 'Direct from farmers — hygienically processed spices for everyday cooking.',
      ctaShop: 'Shop spices',
      shelfTitle: 'Four carefully chosen spices',
      tagline:
        store?.metaDescription ||
        'From farmer to kitchen — natural, hygienically processed spices. Premium quality, carefully selected.',
    };
  }

  if (theme === 'hexbee') {
    return {
      searchPlaceholder: 'Search honey, ghee, oils…',
      bestsellers: 'Best sellers',
      categoriesTitle: 'Honey · Ghee · Oils',
      categoriesEyebrow: 'Shop',
      ctaTitle: 'Stock your pantry honestly',
      ctaBody: 'Raw honey, bilona ghee and cold-pressed oils — sealed fresh to your door.',
      ctaShop: 'Shop HexBee',
      shelfTitle: 'Pantry favourites',
      tagline:
        store?.metaDescription ||
        'Pure honey, bilona ghee and wooden-ghani oils — traceable batches, no shortcuts.',
    };
  }

  return {
    searchPlaceholder: 'Search products…',
    bestsellers: 'Bestsellers',
    categoriesTitle: 'Shop by category',
    categoriesEyebrow: 'Categories',
    ctaTitle: 'Ready to shop?',
    ctaBody: 'Browse the full catalog or track an order you already placed.',
    ctaShop: 'Open shop',
    shelfTitle: 'Popular picks',
    tagline: store?.metaDescription || store?.name || 'Shop online',
  };
}

/** Apply store brand colors onto CSS variables used by shop tokens. */
export function applyStoreCssVars(
  store?: Pick<StoreConfig, 'primaryColor' | 'secondaryColor' | 'slug' | 'themeKey'> | null,
) {
  if (typeof document === 'undefined' || !store) return;
  const root = document.documentElement;
  const skin = themeSkinForStore(store);
  const theme = themeIdForStore(store);

  const preset = THEME_BRAND_PRESETS[skin];

  if (skin === 'bloom-craft') {
    const primary = store.primaryColor?.trim() || preset.primaryColor;
    const secondary = store.secondaryColor?.trim() || preset.secondaryColor;
    root.style.setProperty('--color-forest', primary);
    root.style.setProperty('--color-forest-deep', '#1E0F18');
    root.style.setProperty('--color-forest-soft', '#6B4A5A');
    root.style.setProperty('--color-ink', '#2A1622');
    root.style.setProperty('--color-muted', '#7E6874');
    root.style.setProperty('--color-leaf', secondary);
    root.style.setProperty('--color-accent', secondary);
    root.style.setProperty('--color-leaf-soft', '#F3BFD2');
    root.style.setProperty('--color-meadow', '#FDEEF2');
    root.style.setProperty('--color-meadow-deep', '#F8DDE6');
    root.style.setProperty('--color-sand', '#FCF7F9');
    root.style.setProperty('--color-sand-deep', '#F3E6EC');
    root.style.setProperty('--color-sun', '#F6C343');
    root.style.setProperty('--color-sun-deep', '#D8901A');
    root.style.setProperty('--font-display', '"Young Serif", Georgia, serif');
    root.style.setProperty('--font-sans', '"Figtree", ui-sans-serif, system-ui, sans-serif');
    return;
  }

  if (theme === 'home-decor') {
    const primary = store.primaryColor?.trim() || preset.primaryColor;
    const secondary = store.secondaryColor?.trim() || preset.secondaryColor;
    root.style.setProperty('--color-forest', primary);
    root.style.setProperty('--color-forest-deep', '#1A1512');
    root.style.setProperty('--color-forest-soft', '#4A3F36');
    root.style.setProperty('--color-ink', primary);
    root.style.setProperty('--color-leaf', secondary);
    root.style.setProperty('--color-accent', secondary);
    root.style.setProperty('--color-leaf-soft', '#C4B09A');
    root.style.setProperty('--color-meadow', '#EDE8E1');
    root.style.setProperty('--color-meadow-deep', '#E0D9CF');
    root.style.setProperty('--color-sand', '#F2EEE8');
    root.style.setProperty('--color-sand-deep', '#E5DFD6');
    root.style.setProperty('--color-sun', '#C4A574');
    root.style.setProperty('--color-sun-deep', '#A68B5B');
    root.style.setProperty('--font-display', '"Cormorant Garamond", Georgia, serif');
    root.style.setProperty('--font-sans', '"Outfit", ui-sans-serif, system-ui, sans-serif');
    return;
  }

  if (theme === 'farm-mill') {
    const primary = store.primaryColor?.trim() || preset.primaryColor;
    const secondary = store.secondaryColor?.trim() || preset.secondaryColor;
    root.style.setProperty('--color-forest', primary);
    root.style.setProperty('--color-forest-deep', '#2A3D30');
    root.style.setProperty('--color-forest-soft', '#5A7D62');
    root.style.setProperty('--color-ink', '#2C3329');
    root.style.setProperty('--color-leaf', '#6B8F71');
    root.style.setProperty('--color-accent', secondary);
    root.style.setProperty('--color-leaf-soft', '#A8C4A8');
    root.style.setProperty('--color-meadow', '#EEF4EA');
    root.style.setProperty('--color-meadow-deep', '#E2EBDC');
    root.style.setProperty('--color-sand', '#FAF8F4');
    root.style.setProperty('--color-sand-deep', '#F0EBE3');
    root.style.setProperty('--color-sun', secondary);
    root.style.setProperty('--color-sun-deep', '#9A7B4F');
    root.style.setProperty('--color-chilli', '#B85C4A');
    root.style.setProperty('--font-display', '"Fraunces", Georgia, serif');
    root.style.setProperty('--font-sans', '"DM Sans", ui-sans-serif, system-ui, sans-serif');
    return;
  }

  if (theme === 'hexbee') {
    const primary = store.primaryColor?.trim() || preset.primaryColor;
    const secondary = store.secondaryColor?.trim() || preset.secondaryColor;
    root.style.setProperty('--color-forest', primary);
    root.style.setProperty('--color-forest-deep', '#2A1E0F');
    root.style.setProperty('--color-forest-soft', '#6B4E2E');
    root.style.setProperty('--color-ink', '#2A1E0F');
    root.style.setProperty('--color-leaf', '#5C7A3A');
    root.style.setProperty('--color-accent', secondary);
    root.style.setProperty('--color-leaf-soft', '#D4C4A8');
    root.style.setProperty('--color-meadow', '#FFF8EB');
    root.style.setProperty('--color-meadow-deep', '#F5E6C8');
    root.style.setProperty('--color-sand', '#FFFBF5');
    root.style.setProperty('--color-sand-deep', '#F3E8D6');
    root.style.setProperty('--color-sun', secondary);
    root.style.setProperty('--color-sun-deep', '#C4840F');
    root.style.setProperty('--font-display', '"Fraunces", Georgia, serif');
    root.style.setProperty('--font-sans', '"Manrope", ui-sans-serif, system-ui, sans-serif');
    return;
  }

  if (theme === 'dried-foods') {
    const accent = store.secondaryColor?.trim() || '#D4A017';
    root.style.setProperty('--color-forest', '#2B1B12');
    root.style.setProperty('--color-forest-deep', '#201209');
    root.style.setProperty('--color-forest-soft', '#4A311E');
    root.style.setProperty('--color-ink', '#201209');
    root.style.setProperty('--color-leaf', '#8A9A5B');
    root.style.setProperty('--color-accent', accent);
    root.style.setProperty('--color-leaf-soft', '#C9B896');
    root.style.setProperty('--color-meadow', '#3D2818');
    root.style.setProperty('--color-meadow-deep', '#4A311E');
    root.style.setProperty('--color-sand', '#F3E8D2');
    root.style.setProperty('--color-sand-deep', '#E9DBBB');
    root.style.setProperty('--color-sun', accent);
    root.style.setProperty('--color-sun-deep', '#F0C24B');
    root.style.setProperty('--color-danger', '#C1443A');
    root.style.setProperty('--font-display', '"Fraunces", Georgia, serif');
    root.style.setProperty('--font-sans', '"Inter", ui-sans-serif, system-ui, sans-serif');
    return;
  }

  const primary = store.primaryColor?.trim();
  const secondary = store.secondaryColor?.trim();
  if (primary) {
    root.style.setProperty('--color-forest', primary);
    root.style.setProperty('--color-forest-deep', primary);
    root.style.setProperty('--color-ink', primary);
  }
  if (secondary) {
    root.style.setProperty('--color-leaf', secondary);
    root.style.setProperty('--color-accent', secondary);
  }
}
