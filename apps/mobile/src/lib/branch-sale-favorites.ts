import { useCallback, useEffect, useRef, useState } from 'react';
import * as FileSystem from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import type { AuthenticatedUser } from '@gumasta/types';
import { getSavedMobile } from '../auth/auth-device-storage';

const SECURE_PREFIX = 'gumasta_sale_fav_v1_';
const PREFS_DIR = `${FileSystem.documentDirectory ?? ''}gumasta-sale-prefs/`;

function safeScopeKey(scope: string): string {
  return scope.replace(/[^a-zA-Z0-9:_-]/g, '_');
}

function secureStorageKey(scope: string): string {
  return `${SECURE_PREFIX}${safeScopeKey(scope)}`;
}

function favFilePath(scope: string): string {
  return `${PREFS_DIR}${safeScopeKey(scope)}_favourites.json`;
}

function salesFilePath(scope: string): string {
  return `${PREFS_DIR}${safeScopeKey(scope)}_sale_counts.json`;
}

async function ensurePrefsDir(): Promise<void> {
  if (!PREFS_DIR) return;
  const info = await FileSystem.getInfoAsync(PREFS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(PREFS_DIR, { intermediates: true });
  }
}

/** Stable per biller + branch (user id or login mobile). */
export function saleFavoritesScopeBranch(branchId: string, userKey: string): string {
  const key = userKey.replace(/\D/g, '') || userKey;
  return `branch:${branchId}:u:${key}`;
}

export function saleFavoritesScopeField(warehouseId: string, userKey: string): string {
  const key = userKey.replace(/\D/g, '') || userKey;
  return `field:${warehouseId}:u:${key}`;
}

export type SalePrefsScope = { scope?: string; legacyScope?: string };

/** Stable scope: login mobile first (survives cold start), else user id; migrates old user-id files. */
export function useSalePrefsScope(
  branchOrWarehouseId: string | undefined,
  user: AuthenticatedUser | null | undefined,
  mode: 'branch' | 'field',
): SalePrefsScope {
  const [mobileKey, setMobileKey] = useState('');
  useEffect(() => {
    void getSavedMobile().then((m) => setMobileKey(m?.replace(/\D/g, '') ?? ''));
  }, []);

  const userKey = mobileKey || user?.id || '';
  if (!branchOrWarehouseId || !userKey) return {};
  const scope =
    mode === 'field'
      ? saleFavoritesScopeField(branchOrWarehouseId, userKey)
      : saleFavoritesScopeBranch(branchOrWarehouseId, userKey);
  const legacyKey = user?.id && mobileKey && user.id !== mobileKey ? user.id : undefined;
  const legacyScope = legacyKey
    ? mode === 'field'
      ? saleFavoritesScopeField(branchOrWarehouseId, legacyKey)
      : saleFavoritesScopeBranch(branchOrWarehouseId, legacyKey)
    : undefined;
  return { scope, legacyScope };
}

async function loadIdsFromSecureStore(scope: string): Promise<Set<string>> {
  try {
    const raw = await SecureStore.getItemAsync(secureStorageKey(scope));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string' && x.length > 0));
  } catch {
    return new Set();
  }
}

async function loadFavoriteIds(scope: string): Promise<Set<string>> {
  try {
    await ensurePrefsDir();
    const path = favFilePath(scope);
    const info = await FileSystem.getInfoAsync(path);
    if (info.exists) {
      const raw = await FileSystem.readAsStringAsync(path);
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((x): x is string => typeof x === 'string' && x.length > 0));
      }
    }
  } catch {
    /* fall through */
  }
  const legacy = await loadIdsFromSecureStore(scope);
  if (legacy.size > 0) {
    await persistFavoriteIds(scope, legacy);
  }
  return legacy;
}

async function persistFavoriteIds(scope: string, ids: Set<string>): Promise<void> {
  const arr = [...ids];
  try {
    await ensurePrefsDir();
    const path = favFilePath(scope);
    if (arr.length === 0) {
      const info = await FileSystem.getInfoAsync(path);
      if (info.exists) await FileSystem.deleteAsync(path, { idempotent: true });
    } else {
      await FileSystem.writeAsStringAsync(path, JSON.stringify(arr));
    }
  } catch {
    /* file write failed */
  }
  try {
    if (arr.length === 0) {
      await SecureStore.deleteItemAsync(secureStorageKey(scope));
    } else {
      await SecureStore.setItemAsync(secureStorageKey(scope), JSON.stringify(arr));
    }
  } catch {
    /* backup store optional */
  }
}

async function loadSaleCounts(scope: string): Promise<Map<string, number>> {
  try {
    await ensurePrefsDir();
    const path = salesFilePath(scope);
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return new Map();
    const raw = await FileSystem.readAsStringAsync(path);
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return new Map();
    const map = new Map<string, number>();
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const n = Number(v);
      if (k && n > 0) map.set(k, n);
    }
    return map;
  } catch {
    return new Map();
  }
}

async function persistSaleCounts(scope: string, counts: Map<string, number>): Promise<void> {
  try {
    await ensurePrefsDir();
    const obj: Record<string, number> = {};
    for (const [k, v] of counts) {
      if (v > 0) obj[k] = v;
    }
    await FileSystem.writeAsStringAsync(salesFilePath(scope), JSON.stringify(obj));
  } catch {
    /* ignore */
  }
}

export async function recordBranchSaleCounts(
  scope: string,
  lines: Array<{ variantId: string; qty: number }>,
): Promise<void> {
  if (!lines.length) return;
  const counts = await loadSaleCounts(scope);
  for (const line of lines) {
    if (!line.variantId || line.qty <= 0) continue;
    counts.set(line.variantId, (counts.get(line.variantId) ?? 0) + line.qty);
  }
  await persistSaleCounts(scope, counts);
}

export function useSaleFavorites(scope: string | undefined, legacyScope?: string) {
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [saleCounts, setSaleCounts] = useState<Map<string, number>>(new Map());
  const loadGenRef = useRef(0);

  useEffect(() => {
    if (!scope) {
      setFavoriteIds(new Set());
      setSaleCounts(new Map());
      return;
    }
    const gen = ++loadGenRef.current;
    void (async () => {
      let fav = await loadFavoriteIds(scope);
      let sales = await loadSaleCounts(scope);
      if (legacyScope && legacyScope !== scope) {
        if (fav.size === 0) {
          const leg = await loadFavoriteIds(legacyScope);
          if (leg.size > 0) {
            fav = leg;
            await persistFavoriteIds(scope, leg);
          }
        }
        if (sales.size === 0) {
          const legSales = await loadSaleCounts(legacyScope);
          if (legSales.size > 0) {
            sales = legSales;
            await persistSaleCounts(scope, legSales);
          }
        }
      }
      if (gen !== loadGenRef.current) return;
      setFavoriteIds(fav);
      setSaleCounts(sales);
    })();
  }, [scope, legacyScope]);

  const toggleFavorite = useCallback(
    (variantId: string) => {
      if (!scope) return;
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (next.has(variantId)) next.delete(variantId);
        else next.add(variantId);
        void persistFavoriteIds(scope, next);
        return next;
      });
    },
    [scope],
  );

  const isFavorite = useCallback((variantId: string) => favoriteIds.has(variantId), [favoriteIds]);

  const saleRank = useCallback(
    (variantId: string) => saleCounts.get(variantId) ?? 0,
    [saleCounts],
  );

  const bumpAfterSale = useCallback(
    (lines: Array<{ variantId: string; qty: number }>) => {
      if (!scope || !lines.length) return;
      setSaleCounts((prev) => {
        const next = new Map(prev);
        for (const line of lines) {
          if (!line.variantId || line.qty <= 0) continue;
          next.set(line.variantId, (next.get(line.variantId) ?? 0) + line.qty);
        }
        void persistSaleCounts(scope, next);
        return next;
      });
    },
    [scope],
  );

  return { favoriteIds, toggleFavorite, isFavorite, saleCounts, saleRank, bumpAfterSale };
}
