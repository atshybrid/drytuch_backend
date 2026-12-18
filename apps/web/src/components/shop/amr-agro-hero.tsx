'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Leaf, Search, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import type { StoreProduct } from '@/lib/api/types';
import { SafeImage } from '@/components/ui/safe-image';
import { formatInr } from '@/lib/utils';

const ease = [0.22, 1, 0.36, 1] as const;

const TRUST_PILLS = [
  'Farmer direct',
  'No colours',
  'Lab checked',
  'Sealed fresh',
] as const;

type Props = {
  brand: string;
  tagline: string;
  bestsellers: StoreProduct[];
  freeShippingMin?: number;
};

export function AmrAgroHero({ brand, tagline, bestsellers, freeShippingMin }: Props) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const items = bestsellers.length ? bestsellers : [];

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/products?search=${encodeURIComponent(term)}` : '/products');
  }

  return (
    <section className="amr-app-hero relative overflow-hidden pb-2 pt-[calc(4.25rem+env(safe-area-inset-top))] sm:pb-6 lg:pb-10">
      <div className="amr-hero-mesh pointer-events-none absolute inset-0" aria-hidden />
      <motion.div
        className="amr-hero-orb amr-hero-orb-a pointer-events-none absolute -left-16 top-24 h-56 w-56 rounded-full opacity-70"
        animate={{ y: [0, -12, 0], scale: [1, 1.04, 1] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="amr-hero-orb amr-hero-orb-b pointer-events-none absolute -right-12 top-40 h-48 w-48 rounded-full opacity-60"
        animate={{ y: [0, 10, 0], x: [0, -6, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease }}
          className="flex flex-wrap items-center gap-2"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-forest/10 px-3 py-1 text-[11px] font-semibold text-forest">
            <Leaf size={13} />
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
          className="mt-4 max-w-[16ch] font-display text-[clamp(2rem,7vw,3.75rem)] leading-[1.05] tracking-tight text-forest-deep"
        >
          Spices from the farm.
          <span className="mt-1 block text-forest">Your kitchen, honestly.</span>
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
          className="mt-5 flex h-12 items-center gap-2 rounded-2xl border border-forest/12 bg-white/90 px-3 shadow-[0_12px_40px_-28px_rgba(42,61,48,0.45)] backdrop-blur-sm"
        >
          <Search size={18} className="shrink-0 text-forest/45" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search turmeric, chilli, masala…"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-hidden placeholder:text-muted/80"
            aria-label="Search spices"
          />
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-forest px-3 py-1.5 text-xs font-semibold text-white"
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
          <Link
            href="/products"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-white shadow-sm"
          >
            Shop all <ArrowRight size={14} />
          </Link>
          <Link
            href="/products?category=spices"
            className="inline-flex shrink-0 rounded-full border border-forest/15 bg-white/80 px-4 py-2 text-xs font-semibold text-forest"
          >
            Spices
          </Link>
          <Link
            href="#natural"
            className="inline-flex shrink-0 rounded-full border border-forest/15 bg-white/80 px-4 py-2 text-xs font-semibold text-forest"
          >
            Why natural
          </Link>
        </motion.div>

        {/* Mobile app — horizontal product deck */}
        <div className="mt-7 lg:mt-10">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-forest/80">
              <Sparkles size={13} />
              Top picks
            </p>
            <Link href="/products" className="text-xs font-semibold text-forest">
              See all
            </Link>
          </div>

          <div
            className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 pt-1 [-ms-overflow-style:none] [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden"
          >
            {items.map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.08 * i, duration: 0.45, ease }}
                className="amr-hero-product-card snap-center shrink-0 w-[72vw] max-w-[280px] lg:w-auto lg:max-w-none"
              >
                <Link
                  href={`/products/${p.slug}`}
                  className="group relative flex h-full flex-col overflow-hidden rounded-[1.35rem] border border-forest/10 bg-white p-3 shadow-[0_20px_50px_-32px_rgba(42,61,48,0.35)] transition active:scale-[0.98]"
                >
                  <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-meadow">
                    {p.image ? (
                      <SafeImage
                        src={p.image}
                        alt={p.name}
                        fill
                        priority={i < 2}
                        className="object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : null}
                    <div className="absolute inset-x-2 top-2 flex justify-between">
                      <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-forest">
                        AMR
                      </span>
                      {p.featured ? (
                        <span className="rounded-full bg-meadow px-2 py-0.5 text-[10px] font-bold text-forest">
                          Best
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-1 flex-col">
                    <p className="line-clamp-2 font-display text-lg leading-snug text-forest-deep">
                      {p.name}
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-forest">
                      {formatInr(p.price)}
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-forest/80">
                      View pack <ArrowRight size={12} />
                    </span>
                  </div>
                </Link>
              </motion.div>
            ))}
            {items.length === 0 ? (
              <Link
                href="/products"
                className="flex min-h-[220px] w-[72vw] max-w-[280px] snap-center items-center justify-center rounded-[1.35rem] border border-dashed border-forest/25 bg-meadow/50 text-sm font-semibold text-forest lg:w-auto lg:max-w-none"
              >
                Browse catalog
              </Link>
            ) : null}
          </div>
        </div>

        <motion.ul
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.32, duration: 0.45 }}
          className="mt-5 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {TRUST_PILLS.map((t) => (
            <li
              key={t}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-meadow px-3 py-1.5 text-[11px] font-medium text-forest"
            >
              <ShieldCheck size={12} className="text-leaf" />
              {t}
            </li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
