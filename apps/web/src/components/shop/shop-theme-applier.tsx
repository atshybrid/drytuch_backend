'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import { applyStoreCssVars, themeIdForStore, themeSkinForStore } from '@/lib/store-theme';
import { useCart } from '@/store/cart';

const CART_SLUG_SESSION = 'gumasta-cart-store-slug';

const DECOR_FONT_ID = 'gumasta-decor-fonts';
const FARM_FONT_ID = 'gumasta-farm-mill-fonts';
const HEXBEE_FONT_ID = 'gumasta-hexbee-fonts';
const DRIED_FOODS_FONT_ID = 'gumasta-dried-foods-fonts';
const BLOOM_FONT_ID = 'gumasta-bloom-fonts';

function ensureBloomFonts() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(BLOOM_FONT_ID)) return;
  const link = document.createElement('link');
  link.id = BLOOM_FONT_ID;
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Young+Serif&family=Figtree:wght@400;500;600;700;800&display=swap';
  document.head.appendChild(link);
}

function ensureDriedFoodsFonts() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(DRIED_FOODS_FONT_ID)) return;
  const link = document.createElement('link');
  link.id = DRIED_FOODS_FONT_ID;
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700;9..144,900&family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap';
  document.head.appendChild(link);
}

function ensureDecorFonts() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(DECOR_FONT_ID)) return;
  const link = document.createElement('link');
  link.id = DECOR_FONT_ID;
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Outfit:wght@400;500;600;700&display=swap';
  document.head.appendChild(link);
}

function ensureFarmMillFonts() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(FARM_FONT_ID)) return;
  const link = document.createElement('link');
  link.id = FARM_FONT_ID;
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&display=swap';
  document.head.appendChild(link);
}

function ensureHexBeeFonts() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(HEXBEE_FONT_ID)) return;
  const link = document.createElement('link');
  link.id = HEXBEE_FONT_ID;
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700;9..144,800&family=Manrope:wght@500;600;700;800&display=swap';
  document.head.appendChild(link);
}

/** Pushes tenant brand colors + theme class for the shop shell. */
export function ShopThemeApplier() {
  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });

  useEffect(() => {
    applyStoreCssVars(store);
    const theme = themeIdForStore(store);
    const skin = themeSkinForStore(store);
    document.documentElement.dataset.storeTheme = theme;
    document.body.dataset.storeTheme = theme;
    document.documentElement.dataset.storeSkin = skin;
    document.body.dataset.storeSkin = skin;
    if (skin === 'bloom-craft') ensureBloomFonts();
    else if (theme === 'home-decor') ensureDecorFonts();
    if (theme === 'farm-mill') ensureFarmMillFonts();
    if (theme === 'hexbee') ensureHexBeeFonts();
    if (theme === 'dried-foods') ensureDriedFoodsFonts();
    return () => {
      delete document.documentElement.dataset.storeTheme;
      delete document.body.dataset.storeTheme;
      delete document.documentElement.dataset.storeSkin;
      delete document.body.dataset.storeSkin;
    };
  }, [store?.primaryColor, store?.secondaryColor, store?.slug, store?.themeKey]);

  useEffect(() => {
    const slug = store?.slug?.toLowerCase();
    if (!slug) return;
    try {
      const prev = sessionStorage.getItem(CART_SLUG_SESSION);
      if (prev && prev !== slug) {
        useCart.getState().clear();
      }
      sessionStorage.setItem(CART_SLUG_SESSION, slug);
    } catch {
      /* ignore */
    }
  }, [store?.slug]);

  return null;
}
