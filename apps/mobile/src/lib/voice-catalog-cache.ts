import * as FileSystem from 'expo-file-system';
import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';
import type { CatalogItem } from './voice-billing-local';

const CACHE_DIR = `${FileSystem.cacheDirectory ?? ''}voice-billing/`;

function cacheFile(warehouseId: string) {
  return `${CACHE_DIR}${warehouseId}.json`;
}

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(CACHE_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true });
  }
}

export async function loadCatalogCache(warehouseId: string): Promise<CatalogItem[]> {
  try {
    await ensureDir();
    const path = cacheFile(warehouseId);
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return [];
    const raw = await FileSystem.readAsStringAsync(path);
    const parsed = JSON.parse(raw) as CatalogItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveCatalogCache(warehouseId: string, items: CatalogItem[]) {
  try {
    await ensureDir();
    await FileSystem.writeAsStringAsync(cacheFile(warehouseId), JSON.stringify(items));
  } catch {
    // cache write is best-effort
  }
}

function mapStockItems(items: Array<Record<string, unknown>>): CatalogItem[] {
  return items.map((item) => ({
    variantId: String(item.variantId),
    label: `${item.productName ?? 'Product'}${item.variantName ? ` — ${item.variantName}` : ''}`,
    rate: Number(item.unitCost ?? item.mrp ?? 0),
    stock: Number(item.quantity ?? 0),
  }));
}

/** Load cache instantly, refresh from API in background */
export async function syncVoiceCatalog(warehouseId: string): Promise<CatalogItem[]> {
  const cached = await loadCatalogCache(warehouseId);
  try {
    const res = await manufacturingApi.warehouseStock(warehouseId);
    const data = unwrapData<{ items?: Array<Record<string, unknown>> }>(res.data);
    const fresh = mapStockItems(data.items ?? []);
    if (fresh.length) await saveCatalogCache(warehouseId, fresh);
    return fresh.length ? fresh : cached;
  } catch {
    return cached;
  }
}
