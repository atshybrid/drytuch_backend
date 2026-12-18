'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Search,
  Sparkles,
  Truck,
} from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { ProductCard } from '@/components/shop/product-card';
import { SafeImage } from '@/components/ui/safe-image';
import { GoogleSignInButton } from '@/components/shop/google-sign-in';
import { BrandLogo } from '@/components/shop/brand-logo';
import { CATEGORY_PLANES, categoryCoverSrc } from '@/lib/category-planes';
import {
  homeCopy,
  planesFromCategories,
  themeIdForStore,
} from '@/lib/store-theme';
import { formatInr } from '@/lib/utils';
import { useCustomer } from '@/store/customer';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Phone-only home — product-first commerce (not a shrunk marketing site). */
export function MobileHomeApp() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const hello = useMemo(() => greeting(), []);
  const customer = useCustomer((s) => s.customer);

  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: featured, isLoading } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => storeApi.products({ featured: 'true', limit: 10 }),
  });
  const { data: latest } = useQuery({
    queryKey: ['products', 'home-latest'],
    queryFn: () => storeApi.products({ limit: 10 }),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: storeApi.categories,
  });

  const theme = themeIdForStore(store);
  const copy = homeCopy(store, theme);
  const planes = useMemo(() => {
    const fromApi = planesFromCategories(categories, theme);
    if (fromApi.length) return fromApi;
    if (theme === 'dried-foods') {
      return CATEGORY_PLANES.map((p) => ({
        slug: p.slug,
        short: p.short,
        title: p.title,
        blurb: p.blurb,
        cover: p.cover,
      }));
    }
    return fromApi;
  }, [categories, theme]);

  const picks = featured?.products?.length ? featured.products : (latest?.products ?? []);
  const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));
  const productCoverBySlug = Object.fromEntries(
    (latest?.products ?? picks).map((p) => [p.category.slug, p.image]),
  );

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/products?search=${encodeURIComponent(term)}` : '/products');
  }

  // Home décor uses HomeDecorHome — skip grocery mobile shell
  if (theme === 'home-decor') return null;
  // While config hydrates on décor hosts, don't flash grocery UI
  if (!store && typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host.includes('nishcraft') || host.includes('nish-craft') || host.includes('decor')) {
      return null;
    }
  }

  return (
    <div className="shop-product-bg pb-2 md:hidden">
      <div className="flex items-center justify-between gap-3 px-4 pt-2">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-muted">{hello}</p>
          {customer?.name ? (
            <p className="truncate text-[15px] font-semibold text-forest">
              {customer.name.split(' ')[0]}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <BrandLogo heightClass="h-10" />
          <Link
            href="/account"
            className="rounded-full bg-meadow px-3 py-1.5 text-caption font-semibold text-forest"
          >
            {customer ? 'Account' : 'Sign in'}
          </Link>
        </div>
      </div>
      {!customer && (
        <div className="mt-3 px-4">
          <div className="rounded-2xl bg-white px-3 py-3 ring-1 ring-forest/10">
            <p className="mb-2 text-center text-[12px] font-medium text-muted">
              Sign in with Gmail
            </p>
            <GoogleSignInButton />
          </div>
        </div>
      )}

      {/* Search — app pill */}
      <form onSubmit={onSearch} className="sticky top-0 z-20 mx-4 mt-3 pt-safe">
        <label className="flex h-12 items-center gap-2.5 rounded-2xl bg-white px-3.5 shadow-[0_8px_28px_-16px_rgba(27,67,50,0.45)] ring-1 ring-forest/8">
          <Search size={18} className="shrink-0 text-forest/45" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={copy.searchPlaceholder}
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-hidden placeholder:text-muted"
          />
        </label>
      </form>

      {/* Category circles */}
      <div className="mt-5 flex gap-4 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden">
        {planes.map((plane) => {
          const cat = bySlug[plane.slug];
          const staticPlane = CATEGORY_PLANES.find((p) => p.slug === plane.slug);
          const cover =
            plane.cover ||
            cat?.image ||
            productCoverBySlug[plane.slug] ||
            (staticPlane
              ? categoryCoverSrc(staticPlane, {
                  adminImage: cat?.image,
                  productImage: productCoverBySlug[plane.slug],
                })
              : 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=400');
          return (
            <Link
              key={plane.slug}
              href={`/products?category=${plane.slug}`}
              className="flex w-[72px] shrink-0 flex-col items-center gap-2 active:opacity-70"
            >
              <span className="relative flex h-[64px] w-[64px] items-center justify-center overflow-hidden rounded-full bg-meadow-deep ring-2 ring-white shadow-sm">
                <SafeImage src={cover} alt="" fill className="object-cover" />
              </span>
              <span className="text-center text-caption font-semibold leading-tight text-forest">
                {plane.short}
              </span>
            </Link>
          );
        })}
        <Link
          href="/products"
          className="flex w-[72px] shrink-0 flex-col items-center gap-2 active:opacity-70"
        >
          <span className="flex h-[64px] w-[64px] items-center justify-center rounded-full bg-forest text-sand shadow-sm">
            <ArrowRight size={22} />
          </span>
          <span className="text-center text-caption font-semibold leading-tight text-forest">
            All
          </span>
        </Link>
      </div>

      {/* Product-first shelf (replaces marketing hero banner) */}
      <section className="mt-5">
        <div className="mb-3 flex items-center justify-between px-4">
          <div className="flex items-center gap-1.5">
            <Sparkles size={14} className="text-leaf" />
            <h2 className="text-[15px] font-bold text-forest">Bestsellers</h2>
          </div>
          <Link href="/products?featured=true" className="text-[12px] font-semibold text-leaf">
            See all
          </Link>
        </div>

        {isLoading ? (
          <div className="flex gap-3 overflow-hidden px-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-[260px] w-[46vw] max-w-[180px] shrink-0 animate-pulse rounded-2xl bg-sand-deep"
              />
            ))}
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto px-4 pb-1 snap-x snap-mandatory [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden">
            {picks.map((p, i) => (
              <div key={p.id} className="w-[46vw] max-w-[180px] shrink-0 snap-start">
                <ProductCard product={p} index={i} compact />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Trust chip */}
      {store && (
        <div className="mx-4 mt-4 flex items-center gap-2.5 rounded-2xl bg-meadow px-3.5 py-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forest text-sand">
            <Truck size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-forest">
              Free delivery over {formatInr(store.freeShippingMin)}
            </p>
            <p className="text-caption text-muted">Packed fresh · delivered carefully</p>
          </div>
        </div>
      )}

      {/* Aisle rows */}
      <section className="mt-7 px-4">
        <h2 className="mb-3 text-[15px] font-bold text-forest">Shop aisles</h2>
        <ul className="overflow-hidden rounded-2xl bg-white/95 ring-1 ring-forest/8 backdrop-blur-sm">
          {planes.map((plane, i) => {
            const cat = bySlug[plane.slug];
            const staticPlane = CATEGORY_PLANES.find((p) => p.slug === plane.slug);
            const cover =
              plane.cover ||
              cat?.image ||
              productCoverBySlug[plane.slug] ||
              (staticPlane
                ? categoryCoverSrc(staticPlane, {
                    adminImage: cat?.image,
                    productImage: productCoverBySlug[plane.slug],
                  })
                : 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=400');
            return (
              <li key={plane.slug}>
                <Link
                  href={`/products?category=${plane.slug}`}
                  className={`flex items-center gap-3 px-3.5 py-3.5 active:bg-meadow/80 ${
                    i > 0 ? 'border-t border-forest/8' : ''
                  }`}
                >
                  <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-2xl bg-meadow">
                    <SafeImage src={cover} alt="" fill className="object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-forest">{plane.title}</p>
                    <p className="truncate text-[12px] text-muted">{plane.blurb}</p>
                  </div>
                  <ArrowRight size={16} className="shrink-0 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Grid shelf */}
      <section className="mt-7 px-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-forest">Popular picks</h2>
          <Link href="/products" className="text-[12px] font-semibold text-leaf">
            Browse
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {picks.slice(0, 6).map((p, i) => (
            <ProductCard key={p.id} product={p} index={i} compact />
          ))}
        </div>
      </section>
    </div>
  );
}
