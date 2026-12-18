'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowRight, Leaf, Sprout, Wheat } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { ProductCard } from '@/components/shop/product-card';
import { SafeImage } from '@/components/ui/safe-image';
import { planesFromCategories, themeIdForStore, homeCopy } from '@/lib/store-theme';
import { formatInr } from '@/lib/utils';
import { BrandLogo } from '@/components/shop/brand-logo';
import { useCustomer } from '@/store/customer';

const FALLBACK_HERO =
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=2200&q=80';

const MILL_STORY = [
  {
    icon: Sprout,
    title: 'Farm lots',
    body: 'Grain & spice lots sourced from partner farms — batch tracked into our mill.',
  },
  {
    icon: Wheat,
    title: 'Own mill',
    body: 'Milling, oil pressing & grinding happen in-house — not trading-floor bags.',
  },
  {
    icon: Leaf,
    title: 'Fresh pack',
    body: 'Packed the same week for the store and online — mill freshness, everyday staples.',
  },
] as const;

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Agri manufacturing storefront — farm + mill story first.
 * Not DryTuch grocery search shell / Nish Crafts atelier.
 */
export function FarmMillHome() {
  const customer = useCustomer((s) => s.customer);
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: heroBanners } = useQuery({
    queryKey: ['banners', 'HOME_HERO'],
    queryFn: () => storeApi.banners('HOME_HERO'),
  });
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

  const theme = themeIdForStore(store);
  const copy = homeCopy(store, theme);
  const planes = useMemo(
    () => planesFromCategories(categories, theme),
    [categories, theme],
  );
  const picks = featured?.products?.length ? featured.products : (latest?.products ?? []);
  const brand = store?.brandName || store?.name || 'AMR Agro Foods';
  const heroImage = heroBanners?.[0]?.image || FALLBACK_HERO;
  const heroTitle = heroBanners?.[0]?.title;
  const heroSub = heroBanners?.[0]?.subtitle;
  const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));
  const productCoverBySlug = Object.fromEntries(
    (latest?.products ?? picks).map((p) => [p.category.slug, p.image]),
  );

  return (
    <div className="farm-mill-shell">
      {/* ── Mobile ── */}
      <div className="md:hidden">
        <section className="relative min-h-[88dvh] overflow-hidden">
          <motion.div
            initial={{ scale: 1.1 }}
            animate={{ scale: 1 }}
            transition={{ duration: 1.4, ease }}
            className="absolute inset-0"
          >
            <SafeImage src={heroImage} alt="" fill className="object-cover" priority />
          </motion.div>
          <div className="absolute inset-0 bg-linear-to-t from-[#0A140E] via-[#0A140E]/55 to-[#0A140E]/25" />

          <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(0.75rem,var(--safe-top))]">
            <BrandLogo heightClass="h-9" light />
            <Link
              href="/account"
              className="text-caption font-medium tracking-[0.08em] uppercase text-white/85"
            >
              {customer ? 'Account' : 'Sign in'}
            </Link>
          </div>

          <div className="absolute inset-x-0 bottom-0 px-5 pb-12">
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease }}
              className="font-display text-[2.85rem] leading-[0.9] tracking-tight text-white"
            >
              {brand}
            </motion.p>
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12, duration: 0.55, ease }}
              className="mt-3 max-w-[20rem] text-[14px] leading-relaxed text-white/75"
            >
              {heroSub ||
                heroTitle ||
                'Farm lots through our mill — millets, oils, flours & spices.'}
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.24, duration: 0.5, ease }}
              className="mt-7 flex flex-col gap-3"
            >
              <Link
                href="/products"
                className="inline-flex h-12 items-center justify-center gap-2 bg-sun px-5 text-[12px] font-semibold uppercase tracking-[0.14em] text-[#0E1A12]"
              >
                Shop farm goods <ArrowRight size={15} />
              </Link>
              <Link
                href="/products?category=millets"
                className="text-center text-[12px] font-medium uppercase tracking-[0.12em] text-white/70"
              >
                Start with millets
              </Link>
            </motion.div>
          </div>
        </section>

        <section className="border-b border-ink/10 px-4 py-10">
          <p className="text-2xs font-semibold uppercase tracking-[0.22em] text-leaf">
            Own manufacturing
          </p>
          <h2 className="mt-2 font-display text-[1.75rem] leading-[1.15] text-ink">
            Grown on farms. Finished in our mill.
          </h2>
          <ul className="mt-6 space-y-5">
            {MILL_STORY.map((step) => (
              <li key={step.title} className="flex gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center bg-meadow-deep text-forest">
                  <step.icon size={16} strokeWidth={1.75} />
                </span>
                <span>
                  <span className="block text-[14px] font-semibold text-ink">
                    {step.title}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">
                    {step.body}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="px-4 py-9">
          <p className="text-2xs font-semibold uppercase tracking-[0.22em] text-leaf">
            Mill aisles
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {planes.map((plane) => {
              const cover =
                plane.cover ||
                bySlug[plane.slug]?.image ||
                productCoverBySlug[plane.slug] ||
                FALLBACK_HERO;
              return (
                <Link
                  key={plane.slug}
                  href={`/products?category=${plane.slug}`}
                  className="group relative aspect-[4/5] overflow-hidden bg-meadow-deep"
                >
                  <SafeImage
                    src={cover}
                    alt={plane.title}
                    fill
                    className="object-cover transition duration-500 group-active:scale-105"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-[#0A140E]/85 via-[#0A140E]/20 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3">
                    <p className="font-display text-lg leading-tight text-white">{plane.title}</p>
                    <p className="mt-0.5 text-caption text-white/65">{plane.blurb}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="px-4 pb-12">
          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="text-2xs font-semibold uppercase tracking-[0.22em] text-leaf">
                {copy.bestsellers}
              </p>
              <h2 className="mt-1 font-display text-2xl text-ink">
                {copy.shelfTitle}
              </h2>
            </div>
            <Link href="/products" className="text-[12px] font-semibold text-leaf">
              View all
            </Link>
          </div>
          {isLoading ? (
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="aspect-[3/4] animate-pulse bg-meadow-deep" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {picks.slice(0, 6).map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} compact />
              ))}
            </div>
          )}
          {store ? (
            <p className="mt-8 text-center text-[12px] text-muted">
              Free shipping over {formatInr(store.freeShippingMin)} · Mill-fresh packing
            </p>
          ) : null}
        </section>
      </div>

      {/* ── Desktop ── */}
      <div className="hidden md:block">
        <section className="relative min-h-[100vh] overflow-hidden">
          <motion.div
            initial={{ scale: 1.08 }}
            animate={{ scale: 1 }}
            transition={{ duration: 1.6, ease }}
            className="absolute inset-0"
          >
            <SafeImage src={heroImage} alt="" fill className="object-cover" priority />
          </motion.div>
          <div className="absolute inset-0 bg-linear-to-r from-[#0A140E]/93 via-[#0A140E]/50 to-[#0A140E]/10" />
          <div className="absolute inset-0 bg-linear-to-t from-[#0A140E]/75 via-transparent to-[#0A140E]/30" />

          <div className="relative mx-auto flex min-h-[100vh] max-w-6xl flex-col justify-end px-6 pb-24 pt-28 lg:px-10">
            <motion.p
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease }}
              className="font-display text-[clamp(4rem,10vw,7.5rem)] leading-[0.86] tracking-tight text-white"
            >
              {brand}
            </motion.p>
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14, duration: 0.65, ease }}
              className="mt-6 max-w-xl text-lg leading-relaxed text-white/78"
            >
              {heroSub ||
                heroTitle ||
                'Farm-sourced lots. Own mill. Everyday staples with a clear origin.'}
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.28, duration: 0.55, ease }}
              className="mt-10 flex flex-wrap items-center gap-5"
            >
              <Link
                href="/products"
                className="inline-flex items-center gap-2 bg-sun px-8 py-4 text-[12px] font-semibold uppercase tracking-caps text-[#0E1A12] transition hover:brightness-105"
              >
                Shop farm goods <ArrowRight size={15} />
              </Link>
              <Link
                href="/products?category=cold-pressed-oils"
                className="text-[12px] font-medium uppercase tracking-[0.14em] text-white/80 underline-offset-4 hover:underline"
              >
                Cold-pressed oils
              </Link>
            </motion.div>
          </div>
        </section>

        <section className="border-b border-ink/10 bg-meadow">
          <div className="mx-auto max-w-6xl px-6 py-16 lg:px-10 lg:py-20">
            <div className="max-w-2xl">
              <p className="text-caption font-semibold uppercase tracking-[0.22em] text-leaf">
                Manufacturing story
              </p>
              <h2 className="mt-3 font-display text-4xl leading-tight text-ink lg:text-5xl">
                One company — farm intake to finished pack.
              </h2>
            </div>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {MILL_STORY.map((step, i) => (
                <motion.div
                  key={step.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ delay: i * 0.08, duration: 0.5, ease }}
                >
                  <step.icon
                    size={22}
                    strokeWidth={1.6}
                    className="text-leaf"
                  />
                  <h3 className="mt-4 font-display text-2xl text-ink">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted">
                    {step.body}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        <section>
          <div className="mx-auto max-w-6xl px-6 py-12 lg:px-10">
            <p className="text-caption font-semibold uppercase tracking-[0.22em] text-leaf">
              {copy.categoriesEyebrow}
            </p>
            <h2 className="mt-2 font-display text-4xl text-ink">
              {copy.categoriesTitle}
            </h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5">
            {planes.slice(0, 5).map((plane, i) => {
              const cat = bySlug[plane.slug];
              const cover =
                plane.cover ||
                cat?.image ||
                productCoverBySlug[plane.slug] ||
                FALLBACK_HERO;
              return (
                <motion.div
                  key={plane.slug}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.05, duration: 0.5, ease }}
                >
                  <Link
                    href={`/products?category=${plane.slug}`}
                    className="group relative block aspect-[3/4] overflow-hidden bg-meadow-deep"
                  >
                    <SafeImage
                      src={cover}
                      alt={plane.title}
                      fill
                      className="object-cover transition duration-700 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-[#0A140E]/88 via-[#0A140E]/25 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-5">
                      <p className="font-display text-2xl text-white">{plane.title}</p>
                      <p className="mt-1 text-[12px] text-white/65">{plane.blurb}</p>
                      <span className="mt-3 inline-flex items-center gap-1.5 text-caption font-semibold uppercase tracking-[0.12em] text-white/85 transition group-hover:gap-2.5">
                        Shop <ArrowRight size={12} />
                      </span>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16 lg:px-10 lg:py-20">
          <div className="mb-10 flex items-end justify-between gap-4">
            <div>
              <p className="text-caption font-semibold uppercase tracking-[0.22em] text-leaf">
                {copy.bestsellers}
              </p>
              <h2 className="mt-2 font-display text-4xl text-ink lg:text-5xl">
                {copy.shelfTitle}
              </h2>
            </div>
            <Link
              href="/products"
              className="hidden items-center gap-1 text-sm font-medium text-ink underline-offset-4 hover:underline sm:inline-flex"
            >
              Full catalog <ArrowRight size={14} />
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="aspect-[3/4] animate-pulse bg-meadow-deep" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-5 lg:grid-cols-4 lg:gap-6">
              {picks.slice(0, 8).map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} />
              ))}
            </div>
          )}
        </section>

        <section className="bg-forest-deep px-6 py-20 text-center text-white lg:px-10">
          <p className="font-display text-3xl tracking-tight sm:text-5xl">{copy.ctaTitle}</p>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-white/60">
            {copy.ctaBody}
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link
              href="/products"
              className="inline-flex items-center gap-2 bg-sun px-7 py-3.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-[#0E1A12]"
            >
              {copy.ctaShop} <ArrowRight size={14} />
            </Link>
            <Link
              href="/track"
              className="inline-flex items-center border border-white/30 px-7 py-3.5 text-[12px] font-medium uppercase tracking-[0.14em] text-white/85"
            >
              Track order
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
