'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Hexagon, Search, Sparkles, Truck } from 'lucide-react';
import type { StoreProduct } from '@/lib/api/types';
import { SafeImage } from '@/components/ui/safe-image';
import { formatInr } from '@/lib/utils';

const ease = [0.22, 1, 0.36, 1] as const;

const TRUST_PILLS = ['Raw honey', 'Bilona ghee', 'Cold pressed', 'Lab checked'] as const;

type Props = {
  brand: string;
  tagline: string;
  bestsellers: StoreProduct[];
  freeShippingMin?: number;
};

/** Animated hero shell — drop your reference HTML/CSS into `.hexbee-hero-*` in globals.css */
export function HexBeeHero({ brand, tagline, bestsellers, freeShippingMin }: Props) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const items = bestsellers.length ? bestsellers : [];

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/products?search=${encodeURIComponent(term)}` : '/products');
  }

  return (
    <section className="hexbee-app-hero relative overflow-hidden pb-2 pt-[calc(4.25rem+env(safe-area-inset-top))] sm:pb-6 lg:pb-10">
      <div className="hexbee-hero-mesh pointer-events-none absolute inset-0" aria-hidden />
      <div className="hexbee-hero-drip pointer-events-none absolute inset-x-0 top-0 h-24" aria-hidden />
      <motion.div
        className="hexbee-hero-orb hexbee-hero-orb-a pointer-events-none absolute -left-16 top-24 h-56 w-56 rounded-full opacity-70"
        animate={{ y: [0, -14, 0], scale: [1, 1.05, 1] }}
        transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="hexbee-hero-orb hexbee-hero-orb-b pointer-events-none absolute -right-10 top-36 h-44 w-44 rounded-full opacity-55"
        animate={{ y: [0, 12, 0], rotate: [0, 6, 0] }}
        transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease }}
          className="flex flex-wrap items-center gap-2"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-forest/10 px-3 py-1 text-[11px] font-semibold text-forest">
            <Hexagon size={13} />
            {brand}
          </span>
          {freeShippingMin != null && freeShippingMin > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-meadow px-3 py-1 text-[11px] font-semibold text-forest">
              <Truck size={12} />
              Free ship {formatInr(freeShippingMin)}+
            </span>
          ) : null}
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06, duration: 0.55, ease }}
          className="mt-4 max-w-[14ch] font-display text-[clamp(2rem,7vw,3.75rem)] leading-[1.05] tracking-tight text-forest-deep"
        >
          Hive to home.
          <span className="mt-1 block text-sun">Honey, ghee &amp; ghani oils.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.5, ease }}
          className="mt-3 max-w-md text-[15px] leading-relaxed text-muted"
        >
          {tagline}
        </motion.p>

        <motion.form
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18, duration: 0.45, ease }}
          onSubmit={onSearch}
          className="mt-5 flex h-12 items-center gap-2 rounded-2xl border border-forest/12 bg-white/90 px-3 shadow-[0_12px_40px_-28px_rgba(61,41,20,0.45)] backdrop-blur-sm"
        >
          <Search size={18} className="shrink-0 text-forest/45" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search honey, ghee, oils…"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-hidden placeholder:text-muted/80"
            aria-label="Search products"
          />
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-forest px-3 py-1.5 text-xs font-semibold text-sand"
          >
            Go
          </button>
        </motion.form>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.26, duration: 0.5 }}
          className="mt-4 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {TRUST_PILLS.map((pill) => (
            <span
              key={pill}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sun/30 bg-sun/10 px-3 py-1.5 text-[11px] font-semibold text-forest-deep"
            >
              <Sparkles size={11} />
              {pill}
            </span>
          ))}
        </motion.div>

        {items.length > 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.32, duration: 0.55, ease }}
            className="mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3"
          >
            {items.map((product, i) => (
              <Link
                key={product.id}
                href={`/products/${product.slug}`}
                className="hexbee-hero-product-card group relative overflow-hidden rounded-2xl border border-forest/10 bg-white/95 shadow-sm"
              >
                <div className="relative aspect-square overflow-hidden bg-meadow">
                  {product.image ? (
                    <SafeImage
                      src={product.image}
                      alt={product.name}
                      fill
                      priority={i < 2}
                      className="object-cover transition duration-500 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="p-2.5">
                  <p className="line-clamp-2 text-[11px] font-semibold leading-snug text-forest">
                    {product.name}
                  </p>
                  <p className="mt-1 text-xs tabular-nums font-semibold text-sun-deep">
                    {formatInr(product.price)}
                  </p>
                </div>
              </Link>
            ))}
          </motion.div>
        ) : (
          <Link
            href="/products"
            className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-forest px-5 py-3 text-sm font-semibold text-sand"
          >
            Browse catalog <ArrowRight size={16} />
          </Link>
        )}
      </div>
    </section>
  );
}
