/**
 * HexBee storefront locale — English default; state/city from pin or manual pick drives future copy.
 */
import { useCallback, useEffect, useState } from 'react';

export type HexBeeLocale = 'en' | 'kn' | 'te' | 'hi';

export const HEXBEE_DEFAULT_LOCALE: HexBeeLocale = 'en';

export const HB_PIN_KEY = 'hb_pin';
export const HB_STATE_KEY = 'hb_state';
export const HB_CITY_KEY = 'hb_city';

export type HexBeeDeliveryPrefs = {
  pin: string;
  state: string;
  city: string;
};

export const HEXBEE_STATE_PICKS = [
  'Telangana',
  'Andhra Pradesh',
  'Karnataka',
  'Maharashtra',
  'Delhi',
  'Other',
] as const;

/** Map Indian state name (from pincode API or manual pick) to preferred shop locale. English fallback. */
export function localeFromState(state: string | undefined | null): HexBeeLocale {
  const s = (state || '').trim().toLowerCase();
  if (!s || s === 'other') return HEXBEE_DEFAULT_LOCALE;
  if (s.includes('karnataka')) return 'kn';
  if (s.includes('telangana') || s.includes('andhra')) return 'te';
  if (s.includes('maharashtra') || s.includes('delhi') || s.includes('haryana')) return 'hi';
  return HEXBEE_DEFAULT_LOCALE;
}

export function readHexBeeDeliveryPrefs(): HexBeeDeliveryPrefs {
  if (typeof window === 'undefined') {
    return { pin: '', state: '', city: '' };
  }
  try {
    return {
      pin: localStorage.getItem(HB_PIN_KEY) ?? '',
      state: localStorage.getItem(HB_STATE_KEY) ?? '',
      city: localStorage.getItem(HB_CITY_KEY) ?? '',
    };
  } catch {
    return { pin: '', state: '', city: '' };
  }
}

export function saveHexBeeDeliveryPrefs(partial: Partial<HexBeeDeliveryPrefs>): void {
  if (typeof window === 'undefined') return;
  try {
    if (partial.pin !== undefined) {
      if (partial.pin) localStorage.setItem(HB_PIN_KEY, partial.pin);
      else localStorage.removeItem(HB_PIN_KEY);
    }
    if (partial.state !== undefined) {
      if (partial.state) localStorage.setItem(HB_STATE_KEY, partial.state);
      else localStorage.removeItem(HB_STATE_KEY);
    }
    if (partial.city !== undefined) {
      if (partial.city) localStorage.setItem(HB_CITY_KEY, partial.city);
      else localStorage.removeItem(HB_CITY_KEY);
    }
  } catch {
    /* ignore */
  }
}

export function activeHexBeeLocale(prefs?: Pick<HexBeeDeliveryPrefs, 'state'>): HexBeeLocale {
  const state = prefs?.state ?? readHexBeeDeliveryPrefs().state;
  return localeFromState(state);
}

export function localeDisplayLabel(locale: HexBeeLocale): string {
  if (locale === 'kn') return 'Kannada (preview soon)';
  if (locale === 'te') return 'Telugu (preview soon)';
  if (locale === 'hi') return 'Hindi (preview soon)';
  return 'English';
}

export function useHexBeeLocale() {
  const [prefs, setPrefs] = useState<HexBeeDeliveryPrefs>({ pin: '', state: '', city: '' });

  useEffect(() => {
    setPrefs(readHexBeeDeliveryPrefs());
  }, []);

  const locale = localeFromState(prefs.state);

  const updatePrefs = useCallback((partial: Partial<HexBeeDeliveryPrefs>) => {
    saveHexBeeDeliveryPrefs(partial);
    setPrefs(readHexBeeDeliveryPrefs());
  }, []);

  return { prefs, locale, updatePrefs };
}

export type FilmSceneCopy = { title: string; description: string };

/** English-only until kn/te translation tables are added. */
export function filmSceneCopy(
  scene: { t: string; d: string; te?: string },
  locale: HexBeeLocale,
): FilmSceneCopy {
  void locale;
  void scene.te;
  return { title: scene.t, description: scene.d };
}
