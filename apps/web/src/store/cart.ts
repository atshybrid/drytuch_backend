'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useEffect, useState } from 'react';
import { getStoreSlug } from '@/lib/api/config';

function toInt(v: unknown, fallback = 0): number {
  const n = typeof v === 'string' ? parseInt(v, 10) : Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

/** Catalog names pasted from Instagram carry markdown bold ("**Name**") — strip it for display. */
function cleanCartName(name: string): string {
  return name.replace(/\*\*/g, '').replace(/\s{2,}/g, ' ').trim() || 'Product';
}

/** Fix legacy localStorage rows (missing quantity / wrong field names). */
export function normalizeCartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const out: CartItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const productId = String(r.productId ?? r.id ?? '').trim();
    if (!productId) continue;
    const quantity = toInt(r.quantity ?? r.qty ?? r.count, 0);
    if (quantity <= 0) continue;
    const price = Number(r.price) || 0;
    out.push({
      productId,
      slug: String(r.slug ?? ''),
      name: cleanCartName(String(r.name ?? 'Product')),
      price,
      image: (r.image as string | null) ?? null,
      stock: Math.max(quantity, toInt(r.stock, 99)),
      quantity,
      compareAt: (r.compareAt as number | null | undefined) ?? null,
      hexbeeCat: r.hexbeeCat as CartItem['hexbeeCat'],
      sizeLabel: r.sizeLabel as string | undefined,
      customization: r.customization as string | undefined,
    });
  }
  return out;
}

export type CartItem = {
  productId: string;
  slug: string;
  name: string;
  price: number;
  image: string | null;
  stock: number;
  quantity: number;
  /** Sale compare-at / MRP for checkout breakdown (optional). */
  compareAt?: number | null;
  /** HexBee category art fallback (honey | ghee | oil). */
  hexbeeCat?: 'honey' | 'ghee' | 'oil';
  sizeLabel?: string;
  /** Made-to-order notes (bouquet picks, photo frame details, etc.) */
  customization?: string;
};

export function cartLineKey(item: Pick<CartItem, 'productId' | 'customization'>): string {
  if (!item.customization?.trim()) return item.productId;
  return `${item.productId}::${item.customization.trim()}`;
}

export type FlyOrigin = { x: number; y: number };

type CartState = {
  items: CartItem[];
  open: boolean;
  bump: number;
  lastAddedName: string | null;
  lastAddedImage: string | null;
  lastAddOrigin: FlyOrigin | null;
  _hasHydrated: boolean;
  setHasHydrated: (v: boolean) => void;
  setOpen: (open: boolean) => void;
  add: (
    item: Omit<CartItem, 'quantity'>,
    qty?: number,
    origin?: FlyOrigin | null,
  ) => void;
  remove: (lineKey: string) => void;
  setQty: (lineKey: string, quantity: number) => void;
  clear: () => void;
  count: () => number;
  subtotal: () => number;
};

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      open: false,
      bump: 0,
      lastAddedName: null,
      lastAddedImage: null,
      lastAddOrigin: null,
      _hasHydrated: false,
      setHasHydrated: (v) => set({ _hasHydrated: v }),
      setOpen: (open) => set({ open }),
      add: (rawItem, qty = 1, origin = null) => {
        const item = { ...rawItem, name: cleanCartName(rawItem.name) };
        const key = cartLineKey(item);
        const existing = get().items.find((i) => cartLineKey(i) === key);
        const stock = Math.max(0, item.stock);
        if (stock <= 0) return;
        const bumpMeta = {
          bump: get().bump + 1,
          lastAddedName: item.name,
          lastAddedImage: item.image,
          lastAddOrigin: origin,
        };
        if (existing) {
          const prev = toInt(existing.quantity, 0);
          const addQ = Math.max(1, toInt(qty, 1));
          const nextQty = Math.min(stock, prev + addQ);
          if (nextQty <= prev) return;
          set({
            items: normalizeCartItems(
              get().items.map((i) =>
                cartLineKey(i) === key ? { ...i, quantity: nextQty, stock } : i,
              ),
            ),
            ...bumpMeta,
          });
        } else {
          const firstQty = Math.min(stock, Math.max(1, toInt(qty, 1)));
          set({
            items: normalizeCartItems([
              ...get().items,
              { ...item, quantity: firstQty, stock },
            ]),
            ...bumpMeta,
          });
        }
      },
      remove: (lineKey) =>
        set({ items: get().items.filter((i) => cartLineKey(i) !== lineKey) }),
      setQty: (lineKey, quantity) => {
        const q = toInt(quantity, 0);
        if (q <= 0) {
          get().remove(lineKey);
          return;
        }
        set({
          items: normalizeCartItems(
            get().items.map((i) =>
              cartLineKey(i) === lineKey
                ? { ...i, quantity: Math.min(toInt(i.stock, 99), q) }
                : i,
            ),
          ),
        });
      },
      clear: () => set({ items: [] }),
      count: () =>
        get().items.reduce((s, i) => s + Math.max(0, toInt(i.quantity, 0)), 0),
      subtotal: () =>
        get().items.reduce(
          (s, i) =>
            s + (Number(i.price) || 0) * Math.max(0, toInt(i.quantity, 0)),
          0,
        ),
    }),
    {
      name: 'gumasta-shop-cart-v3',
      partialize: (s) => ({
        items: s.items,
        storeSlug: getStoreSlug(),
      }),
      merge: (persisted, current) => {
        const p = persisted as { items?: unknown; storeSlug?: string } | undefined;
        const slug = getStoreSlug();
        if (!p?.storeSlug || p.storeSlug !== slug) {
          return { ...current, items: [] };
        }
        return {
          ...current,
          items: normalizeCartItems(p?.items ?? []),
        };
      },
      onRehydrateStorage: () => (state) => {
        try {
          localStorage.removeItem('hexbee-cart-v2');
        } catch {
          /* ignore */
        }
        if (state?.items?.length) {
          state.items = normalizeCartItems(state.items);
        }
        state?.setHasHydrated(true);
      },
    },
  ),
);

/** Persisted cart count only after client rehydrate — avoids SSR mismatch. */
export function useCartCount() {
  const items = useCart((s) => s.items);
  const count = useCart((s) => s.count());
  const hydrated = useCart((s) => s._hasHydrated);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    const mark = () => useCart.getState().setHasHydrated(true);
    if (useCart.persist.hasHydrated()) mark();
    return useCart.persist.onFinishHydration(mark);
  }, []);

  if (!ready) return 0;
  if (!hydrated && items.length === 0) return 0;
  return Number.isFinite(count) && count > 0 ? count : 0;
}

export const CART_BAG_ID = 'drytuch-cart-target';

export function originFromEvent(e: { clientX: number; clientY: number }): FlyOrigin {
  return { x: e.clientX, y: e.clientY };
}
