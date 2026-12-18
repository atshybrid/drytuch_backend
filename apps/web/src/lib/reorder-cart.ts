import { storeApi } from '@/lib/api/store';
import type { StoreOrder } from '@/lib/api/types';
import { useCart, type CartItem } from '@/store/cart';

export type ReorderResult = {
  addedLines: number;
  addedQty: number;
  skipped: string[];
  priceChanged: string[];
};

/** Add order line items to cart using live catalog stock & prices. */
export async function reorderOrderToCart(
  order: StoreOrder,
  add: (item: Omit<CartItem, 'quantity'>, qty?: number) => void,
): Promise<ReorderResult> {
  const withProduct = order.items.filter((i) => i.productId);
  if (!withProduct.length) {
    return {
      addedLines: 0,
      addedQty: 0,
      skipped: order.items.map((i) => i.name),
      priceChanged: [],
    };
  }

  const { products } = await storeApi.products({ limit: 250, active: 1 });
  const byId = new Map(products.map((p) => [p.id, p]));
  const bySlug = new Map(products.map((p) => [p.slug, p]));

  let addedLines = 0;
  let addedQty = 0;
  const skipped: string[] = [];
  const priceChanged: string[] = [];

  for (const item of order.items) {
    const p =
      (item.productId ? byId.get(item.productId) : undefined) ??
      (item.slug ? bySlug.get(item.slug) : undefined);

    if (!p || !p.active) {
      skipped.push(item.name);
      continue;
    }
    if (p.stock <= 0) {
      skipped.push(`${item.name} (out of stock)`);
      continue;
    }

    const qty = Math.min(item.quantity, p.stock);
    if (qty <= 0) {
      skipped.push(item.name);
      continue;
    }

    if (Math.round(p.price) !== Math.round(item.price)) {
      priceChanged.push(item.name);
    }

    add(
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        image: p.image ?? item.image,
        stock: p.stock,
      },
      qty,
    );
    addedLines += 1;
    addedQty += qty;
  }

  return { addedLines, addedQty, skipped, priceChanged };
}

export function useReorderOrder() {
  const add = useCart((s) => s.add);
  const setOpen = useCart((s) => s.setOpen);

  return async (order: StoreOrder, opts?: { openCart?: boolean }) => {
    const result = await reorderOrderToCart(order, add);
    if (opts?.openCart !== false && result.addedQty > 0) {
      setOpen(true);
    }
    return result;
  };
}
