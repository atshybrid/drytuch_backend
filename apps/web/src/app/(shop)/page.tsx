'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowRight, Search, Sparkles, Truck } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { ProductCard } from '@/components/shop/product-card';
import { MobileHomeApp } from '@/components/shop/mobile-home';
import { HomeDecorHome } from '@/components/shop/home-decor-home';
import { AmrAgroHome } from '@/components/shop/amr-agro-home';
import { BloomHome } from '@/components/shop/bloom/bloom-home';
import { HexBeeHome } from '@/components/shop/hexbee-home';
import { DriedFoodsHome } from '@/components/shop/dried-foods-home';
import { SafeImage } from '@/components/ui/safe-image';
import { CATEGORY_PLANES, categoryCoverSrc } from '@/lib/category-planes';
import {
  homeCopy,
  planesFromCategories,
  themeIdForStore,
  themeSkinForStore,
} from '@/lib/store-theme';
import { formatInr } from '@/lib/utils';

const ease = [0.22, 1, 0.36, 1] as const;

export default function HomePage() {
  const router = useRouter();
  const [q, setQ] = useState('');

  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: featured, isLoading: featuredLoading } = useQuery({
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

  if (themeSkinForStore(store) === 'bloom-craft') {
    return <BloomHome />;
  }
  if (theme === 'home-decor') {
    return <HomeDecorHome />;
  }
  if (theme === 'farm-mill') {
    return <AmrAgroHome />;
  }
  if (theme === 'hexbee') {
    return <HexBeeHome />;
  }
  if (theme === 'dried-foods') {
    return <DriedFoodsHome />;
  }

  const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));
  const picks = featured?.products?.length ? featured.products : (latest?.products ?? []);
  const heroProducts = picks.slice(0, 6);
  const shelf = picks.slice(0, 8);
  const productCoverBySlug = Object.fromEntries(
    (latest?.products ?? picks).map((p) => [p.category.slug, p.image]),
  );

  const headline =
    store?.metaTitle?.replace(/\s*[—|].*$/, '').trim() || 'Shop sun-dried essentials';
  const sub =
    store?.metaDescription ||
    'Farm-picked vegetables, fruits & meat — packed natural, ready to order.';

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/products?search=${encodeURIComponent(term)}` : '/products');
  }

  return (
    <>
      <MobileHomeApp />

      <div className="hidden overflow-x-hidden md:block">
        <section className="border-b border-forest/10 bg-sand/90 pt-20 backdrop-blur-[2px]">
          <div className="mx-auto max-w-6xl px-6 pb-5">
            <form
              onSubmit={onSearch}
              className="flex h-12 items-center gap-2 rounded-full border border-forest/12 bg-white px-4 shadow-sm"
            >
              <Search size={18} className="shrink-0 text-forest/40" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={copy.searchPlaceholder}
                className="min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted"
                aria-label="Search products"
              />
              <button
                type="submit"
                className="rounded-full bg-forest px-4 py-1.5 text-xs font-semibold text-sand"
              >
                Search
              </button>
            </form>
            <nav aria-label="Categories" className="mt-4 flex flex-wrap items-center gap-2">
              {planes.map((plane) => (
                <Link
                  key={plane.slug}
                  href={`/products?category=${plane.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-meadow px-3.5 py-1.5 text-sm font-medium text-forest transition hover:bg-forest hover:text-sand"
                >
                  {plane.title}
                </Link>
              ))}
              <Link
                href="/products"
                className="inline-flex items-center gap-1 rounded-full border border-forest/20 px-3.5 py-1.5 text-sm font-semibold text-forest transition hover:bg-forest hover:text-sand"
              >
                All products <ArrowRight size={14} />
              </Link>
            </nav>
          </div>
        </section>

        <section className="bg-sand/80">
          <div className="mx-auto max-w-6xl px-6 py-8 lg:py-10">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
                  {headline}
                </h1>
                <p className="mt-1.5 max-w-lg text-sm text-ink/70">{sub}</p>
              </div>
              {store && (
                <p className="inline-flex items-center gap-2 text-xs font-medium text-forest">
                  <Truck size={14} className="text-leaf" />
                  Free shipping over {formatInr(store.freeShippingMin)}
                </p>
              )}
            </div>

            {featuredLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="aspect-3/4 animate-pulse bg-meadow-deep" />
                ))}
              </div>
            ) : heroProducts.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {heroProducts.map((product, i) => (
                  <motion.div
                    key={product.id}
                    {...(i < 6
                      ? { initial: false as const }
                      : {
                          initial: { opacity: 0, y: 12 },
                          animate: { opacity: 1, y: 0 },
                          transition: { delay: i * 0.04, duration: 0.4, ease },
                        })}
                  >
                    <Link href={`/products/${product.slug}`} className="group block">
                      <div className="relative aspect-3/4 overflow-hidden bg-meadow-deep">
                        {product.image ? (
                          <SafeImage
                            src={product.image}
                            alt={product.name}
                            fill
                            priority={i < 4}
                            className="object-cover transition duration-500 group-hover:scale-105"
                          />
                        ) : null}
                      </div>
                      <div className="mt-2">
                        <p className="line-clamp-1 text-sm font-medium text-forest">
                          {product.name}
                        </p>
                        <p className="mt-0.5 text-sm tabular-nums text-ink/80">
                          {formatInr(product.price)}
                        </p>
                      </div>
                    </Link>
                  </motion.div>
                ))}
              </div>
            ) : (
              <Link
                href="/products"
                className="flex aspect-21/9 items-center justify-center bg-meadow text-sm font-semibold text-forest"
              >
                Browse the catalog <ArrowRight size={14} className="ml-1.5" />
              </Link>
            )}
          </div>
        </section>

        <section className="border-t border-forest/10 py-12 sm:py-14">
          <div className="mx-auto max-w-6xl px-6">
            <div className="mb-7 flex items-end justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-caption font-semibold uppercase tracking-[0.18em] text-leaf">
                  <Sparkles size={12} /> {copy.bestsellers}
                </p>
                <h2 className="mt-1.5 font-display text-3xl text-forest sm:text-4xl">
                  Add to bag
                </h2>
              </div>
              <Link
                href="/products?featured=true"
                className="shrink-0 text-sm font-semibold text-forest underline-offset-4 hover:underline"
              >
                View all
              </Link>
            </div>

            {featuredLoading ? (
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="aspect-3/4 animate-pulse rounded-2xl bg-sand-deep" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {shelf.map((p, i) => (
                  <ProductCard key={p.id} product={p} index={i} />
                ))}
              </div>
            )}

            {!featuredLoading && shelf.length === 0 && (
              <p className="py-12 text-center text-muted">No products yet.</p>
            )}
          </div>
        </section>

        <section className="border-t border-forest/10 bg-meadow/55 py-12 sm:py-14 backdrop-blur-[1px]">
          <div className="mx-auto max-w-6xl px-6">
            <div className="mb-7 flex items-end justify-between gap-4">
              <div>
                <p className="text-caption font-semibold uppercase tracking-[0.18em] text-leaf">
                  {copy.categoriesEyebrow}
                </p>
                <h2 className="mt-1.5 font-display text-3xl text-forest sm:text-4xl">
                  {copy.categoriesTitle}
                </h2>
              </div>
              <Link
                href="/products"
                className="hidden text-sm font-semibold text-forest sm:inline-flex sm:items-center sm:gap-1"
              >
                All products <ArrowRight size={14} />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                    : 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=800');
                return (
                  <motion.div
                    key={plane.slug}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-40px' }}
                    transition={{ delay: i * 0.06, duration: 0.45, ease }}
                  >
                    <Link
                      href={`/products?category=${plane.slug}`}
                      className="group relative block aspect-16/10 overflow-hidden rounded-2xl bg-forest-deep shadow-md ring-1 ring-forest/10"
                    >
                      <SafeImage
                        src={cover}
                        alt={plane.title}
                        fill
                        className="scale-100 transition duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-linear-to-t from-forest-deep/90 via-forest-deep/35 to-forest-deep/10" />
                      <div className="absolute inset-0 flex flex-col justify-end p-5">
                        <h3 className="font-display text-2xl text-sand drop-shadow-sm">
                          {plane.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-sand/75">{plane.blurb}</p>
                        <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-sand transition group-hover:gap-2.5">
                          Shop now <ArrowRight size={14} />
                        </span>
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="px-6 py-12 sm:py-14">
          <div className="relative mx-auto flex max-w-6xl flex-col gap-6 bg-forest-deep px-8 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-10">
            <div className="max-w-md">
              <h2 className="font-display text-2xl text-sand sm:text-3xl">{copy.ctaTitle}</h2>
              <p className="mt-2 text-sm text-sand/65">{copy.ctaBody}</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/products"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-sun px-6 text-sm font-semibold text-forest-deep"
              >
                {copy.ctaShop} <ArrowRight size={16} />
              </Link>
              <Link
                href="/track"
                className="inline-flex h-11 items-center justify-center rounded-full border border-sand/30 px-6 text-sm font-medium text-sand"
              >
                Track order
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
