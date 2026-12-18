'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { storeApi } from '@/lib/api/store';
import { useCart } from '@/store/cart';
import { HexBeeAppLayout } from './HexBeeAppLayout';
import { HexBeeProductGrid } from './HexBeeProductGrid';
import { HexBeeProductSheet } from './ProductSheet';
import { mapStoreProductToHexBee, type HexBeeCatalogProduct } from './map-product';
import { hexbeeFlyToCart, HEXBEE_CART_BTN_ID, HEXBEE_TAB_CART_ID } from './fly-to-cart';

type Filter = 'all' | 'honey' | 'ghee' | 'oil';

function flyTarget() {
  if (typeof window === 'undefined') return HEXBEE_CART_BTN_ID;
  return window.matchMedia('(max-width:760px)').matches ? HEXBEE_TAB_CART_ID : HEXBEE_CART_BTN_ID;
}

function slugToFilter(category: string): Filter {
  const s = category.toLowerCase();
  if (s.includes('honey') || s.includes('hive')) return 'honey';
  if (s.includes('ghee')) return 'ghee';
  if (s.includes('oil')) return 'oil';
  return 'all';
}

export function HexBeeCatalogPage() {
  const router = useRouter();
  const params = useSearchParams();
  const category = params.get('category') ?? '';
  const searchParam = params.get('search') ?? '';
  const featured = params.get('featured') === 'true';

  const [filter, setFilter] = useState<Filter>(() => slugToFilter(category));
  const [pdpId, setPdpId] = useState<string | null>(null);

  const { data: catalog, isLoading } = useQuery({
    queryKey: ['products', 'hexbee-catalog', category, searchParam, featured],
    queryFn: () =>
      storeApi.products({
        category: category || undefined,
        search: searchParam || undefined,
        featured: featured ? 'true' : undefined,
        limit: 60,
      }),
  });

  const products = useMemo(
    () => (catalog?.products ?? []).map(mapStoreProductToHexBee),
    [catalog],
  );
  const pdpProduct = products.find((p) => p.id === pdpId) ?? null;

  useEffect(() => {
    setFilter(slugToFilter(category));
  }, [category]);

  const addProduct = useCallback((p: HexBeeCatalogProduct, qty: number, el: HTMLElement | null) => {
    const stock = p.stock > 0 ? p.stock : 0;
    if (stock <= 0) {
      toast.error(`${p.name} is out of stock`);
      return;
    }
    useCart.getState().add(
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        compareAt: p.compareAt,
        image: p.image,
        stock,
        hexbeeCat: p.cat,
        sizeLabel: p.sizeLabel,
      },
      qty,
      el
        ? { x: el.getBoundingClientRect().left + el.offsetWidth / 2, y: el.getBoundingClientRect().top + el.offsetHeight / 2 }
        : null,
    );
    hexbeeFlyToCart(el, flyTarget());
    toast.message(`${p.name} added`);
  }, []);

  return (
    <HexBeeAppLayout subpage title="Shop all">
      <section className="wrap" style={{ paddingTop: 12, paddingBottom: 100 }}>
        <div className="sec-head">
          <small>Shop</small>
          <h2>
            {featured ? 'Bestsellers' : searchParam ? `Search: ${searchParam}` : 'All honey, ghee & oils'}
          </h2>
        </div>
        {isLoading ? <p className="pin-msg">Loading products…</p> : null}
        <HexBeeProductGrid
          products={products}
          filter={filter}
          query={searchParam.trim().toLowerCase()}
          onFilter={(f) => {
            setFilter(f);
            const q = new URLSearchParams(params.toString());
            router.replace(`/products${q.toString() ? `?${q}` : ''}`);
          }}
          onOpenPdp={setPdpId}
          onAdd={(p, el) => addProduct(p, 1, el)}
        />
      </section>

      <HexBeeProductSheet
        product={pdpProduct}
        open={!!pdpId}
        onClose={() => setPdpId(null)}
        onAdd={addProduct}
        onBuy={(p, qty) => {
          addProduct(p, qty, null);
        }}
      />
    </HexBeeAppLayout>
  );
}