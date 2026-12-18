import * as SecureStore from 'expo-secure-store';
import { DEFAULT_FG_LABEL_LAYOUT, type FgLabelLayout } from '@gumasta/thermal-print';
import { BRIDGE_KEY, defaultLanPrintBridgeBase } from './lan-thermal-print';

const KEY = 'mfg-fg-label-printer-url';
const LAYOUT_KEY = 'mfg-fg-label-layout';

export { DEFAULT_FG_LABEL_LAYOUT };
export type { FgLabelLayout };

export async function getFgLabelPrinterUrl(): Promise<string> {
  try {
    return (await SecureStore.getItemAsync(KEY)) ?? '';
  } catch {
    return '';
  }
}

export async function setFgLabelPrinterUrl(url: string): Promise<void> {
  try {
    if (!url.trim()) await SecureStore.deleteItemAsync(KEY);
    else await SecureStore.setItemAsync(KEY, url.trim());
  } catch {
    /* ignore */
  }
}

export async function getLanPrintBridgeUrl(): Promise<string> {
  try {
    return (await SecureStore.getItemAsync(BRIDGE_KEY)) ?? defaultLanPrintBridgeBase();
  } catch {
    return defaultLanPrintBridgeBase();
  }
}

export async function getFgLabelLayout(): Promise<FgLabelLayout> {
  try {
    const raw = await SecureStore.getItemAsync(LAYOUT_KEY);
    if (!raw) return { ...DEFAULT_FG_LABEL_LAYOUT };
    const parsed = JSON.parse(raw) as Partial<FgLabelLayout>;
    const widthMm = Number(parsed.widthMm);
    const heightMm = Number(parsed.heightMm);
    const dpi = Number(parsed.dpi);
    if (widthMm > 0 && heightMm > 0 && dpi > 0) {
      return { widthMm, heightMm, dpi };
    }
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_FG_LABEL_LAYOUT };
}

export async function setFgLabelLayout(layout: FgLabelLayout): Promise<void> {
  try {
    await SecureStore.setItemAsync(LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    /* ignore */
  }
}

export async function setLanPrintBridgeUrl(url: string): Promise<void> {
  try {
    if (!url.trim()) await SecureStore.deleteItemAsync(BRIDGE_KEY);
    else await SecureStore.setItemAsync(BRIDGE_KEY, url.trim());
  } catch {
    /* ignore */
  }
}

export function formatLabelDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function defaultExpiryIso(mfgIso: string, months = 24): string | null {
  const d = new Date(mfgIso);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}
