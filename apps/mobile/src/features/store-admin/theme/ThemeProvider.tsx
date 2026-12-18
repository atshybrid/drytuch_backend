import React, { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { buildPalette, fonts, Palette, PRESETS, StorePreset, radius } from './presets';

type Mode = 'system' | 'light' | 'dark';

type ThemeCtx = {
  c: Palette;
  dark: boolean;
  mode: Mode;
  setMode: (m: Mode) => void;
  store: StorePreset;
  setStoreKey: (k: StorePreset['key']) => void;
  brandColor: string;
  setBrandColor: (hex: string | null) => void;
  fonts: typeof fonts;
  radius: typeof radius;
};

const Ctx = createContext<ThemeCtx | null>(null);

export function ThemeProvider({ children, initialStore = 'home-decor' }: { children: React.ReactNode; initialStore?: StorePreset['key'] }) {
  const system = useColorScheme();
  const [mode, setMode] = useState<Mode>('system');
  const [storeKey, setStoreKey] = useState<StorePreset['key']>(initialStore);
  const [custom, setBrandColor] = useState<string | null>(null);

  const store = PRESETS[storeKey];
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  const brandColor = custom ?? store.primary;

  const value = useMemo<ThemeCtx>(
    () => ({
      c: buildPalette(brandColor, store.accent, dark),
      dark, mode, setMode, store,
      setStoreKey: (k) => { setStoreKey(k); setBrandColor(null); },
      brandColor, setBrandColor, fonts, radius,
    }),
    [brandColor, store, dark, mode],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme must be used inside ThemeProvider');
  return v;
};

/** Avoid clash with app-wide ThemeContext */
export const useStoreTheme = useTheme;
