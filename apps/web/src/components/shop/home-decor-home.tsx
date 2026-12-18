'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import { NishCraftsLanding, type NishCategoryTile } from '@/components/shop/nish-crafts-landing';

/** Nish Crafts / home-decor storefront home. */
export function HomeDecorHome() {
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: featured, isLoading } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => storeApi.products({ featured: 'true', limit: 8 }),
  });
  const { data: latest } = useQuery({
    queryKey: ['products', 'home-latest'],
    queryFn: () => storeApi.products({ limit: 12 }),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: storeApi.categories,
  });

  const latestProducts = latest?.products ?? [];
  const bestsellers = featured?.products?.length ? featured.products : latestProducts;

  const newArrivals = useMemo(() => {
    const shown = new Set(bestsellers.slice(0, 8).map((p) => p.id));
    return latestProducts.filter((p) => !shown.has(p.id));
  }, [bestsellers, latestProducts]);

  // Empty categories are hidden; prefer a real product photo over admin stock images.
  const categoryTiles = useMemo<NishCategoryTile[]>(() => {
    const productImage: Record<string, string> = {};
    for (const p of [...bestsellers, ...latestProducts]) {
      if (p.image && !productImage[p.category.slug]) productImage[p.category.slug] = p.image;
    }
    return categories
      .filter((c) => (c._count?.products ?? 0) > 0)
      .map((c) => {
        const own = c.image?.startsWith('/uploads/') ? c.image : null;
        return {
          slug: c.slug,
          title: c.name,
          count: c._count?.products ?? 0,
          image: own ?? productImage[c.slug] ?? c.image ?? null,
        };
      });
  }, [categories, bestsellers, latestProducts]);

  return (
    <NishCraftsLanding
      brand={store?.brandName || store?.name || 'Nish Crafts'}
      categories={categoryTiles}
      bestsellers={bestsellers}
      newArrivals={newArrivals}
      isLoading={isLoading}
      facts={{
        codEnabled: store?.codEnabled,
        codHandlingCharge: store?.codHandlingCharge,
        prepaidDiscount: store?.prepaidDiscount,
        freeShippingMin: store?.freeShippingMin,
        supportPhone: store?.supportPhone,
        supportEmail: store?.supportEmail,
        socialLinks: store?.socialLinks,
      }}
    />
  );
}
