'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  FlaskConical,
  Leaf,
  MessageCircle,
  Package,
  ShieldCheck,
  Star,
  Truck,
  Users,
} from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { AmrAgroNav } from '@/components/shop/amr-agro-nav';
import { AmrAgroMobileBar } from '@/components/shop/amr-agro-mobile-bar';
import { AmrAgroHero } from '@/components/shop/amr-agro-hero';
import { AmrAgroProductCard } from '@/components/shop/amr-agro-product-card';
import { amrSectionEnabled } from '@/components/shop/amr-home-sections';
import { planesFromCategories, themeIdForStore } from '@/lib/store-theme';

const ease = [0.22, 1, 0.36, 1] as const;

const PROMISE = [
  { icon: Leaf, title: '100% natural', body: 'No artificial colours or flavours.' },
  { icon: ShieldCheck, title: 'No preservatives', body: 'Sealed fresh — honest shelf life.' },
  { icon: Users, title: 'Farmer direct', body: 'Fair price at the farm gate.' },
  { icon: FlaskConical, title: 'Lab checked', body: 'Aroma, colour & purity tested.' },
] as const;

const REVIEWS = [
  {
    name: 'Ananya R.',
    place: 'Hyderabad',
    text: 'Turmeric colour is real — my kitchen smells honest again.',
    rating: 5,
  },
  {
    name: 'Chef Vikram',
    place: 'Bengaluru',
    text: 'Garam masala balanced, not harsh. We use it daily.',
    rating: 5,
  },
  {
    name: 'Meera K.',
    place: 'Chennai',
    text: 'Sambar powder tastes like home. Clean pack, clear label.',
    rating: 5,
  },
] as const;

const CERTS = ['FSSAI', 'Lab tested', 'Hygienic pack', 'Made in India'] as const;

function spiceMatch(p: { name: string; slug: string; category?: { slug?: string } }) {
  const n = `${p.name} ${p.slug} ${p.category?.slug ?? ''}`.toLowerCase();
  return (
    n.includes('chilli') ||
    n.includes('chili') ||
    n.includes('turmeric') ||
    n.includes('garam') ||
    n.includes('sambar') ||
    n.includes('masala') ||
    n.includes('spice')
  );
}

function SectionTitle({
  label,
  title,
  href,
  linkText = 'See all',
}: {
  label: string;
  title: string;
  href?: string;
  linkText?: string;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-forest/70">{label}</p>
        <h2 className="mt-1 font-display text-xl text-forest-deep sm:text-2xl">{title}</h2>
      </div>
      {href ? (
        <Link href={href} className="shrink-0 text-xs font-semibold text-forest">
          {linkText}
        </Link>
      ) : null}
    </div>
  );
}

/**
 * AMR Agro — mobile-app style home (search, decks, grids). No legacy farm banner layout.
 */
export function AmrAgroHome() {
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: featured } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => storeApi.products({ featured: 'true', limit: 12 }),
  });
  const { data: latest } = useQuery({
    queryKey: ['products', 'home-latest'],
    queryFn: () => storeApi.products({ limit: 16 }),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: storeApi.categories,
  });

  const theme = themeIdForStore(store);
  const brand = store?.brandName || store?.name || 'AMR Agro Foods';
  const phone = store?.supportPhone;
  const mail = store?.supportEmail;
  const tagline =
    store?.metaDescription ||
    'Farm spices, honestly packed — direct sourcing, lab checked, delivered fresh.';

  const categoryChips = useMemo(() => {
    const planes = planesFromCategories(categories, theme);
    const active = (categories ?? []).filter((c) => c.active !== false).sort((a, b) => a.sortOrder - b.sortOrder);
    if (planes.length) {
      return planes.map((p) => ({ slug: p.slug, label: p.short || p.title }));
    }
    return active.slice(0, 8).map((c) => ({ slug: c.slug, label: c.name }));
  }, [categories, theme]);

  const bestsellers = useMemo(() => {
    const pool = [...(featured?.products ?? []), ...(latest?.products ?? [])];
    const seen = new Set<string>();
    const uniq = pool.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
    const spices = uniq.filter(spiceMatch);
    return (spices.length ? spices : uniq).slice(0, 8);
  }, [featured, latest]);

  const waHref = phone
    ? `https://wa.me/91${phone.replace(/\D/g, '').slice(-10)}`
    : undefined;

  return (
    <div className="amr-agro-shell relative min-h-[100dvh] overflow-x-hidden pb-24 text-ink lg:pb-8">
      <div className="amr-hero-mesh pointer-events-none fixed inset-0 -z-10" aria-hidden />

      <AmrAgroNav appStyleHome />
      <AmrAgroMobileBar />

      <AmrAgroHero
        brand={brand}
        tagline={tagline}
        bestsellers={bestsellers.slice(0, 4)}
        freeShippingMin={store?.freeShippingMin}
      />

      <div className="relative mx-auto max-w-6xl space-y-10 px-4 sm:px-6 lg:px-8 lg:space-y-14">
        {/* Categories */}
        {categoryChips.length > 0 ? (
          <section aria-label="Categories">
            <SectionTitle label="Browse" title="Shop by category" href="/products" />
            <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categoryChips.map((c) => (
                <Link
                  key={c.slug}
                  href={`/products?category=${encodeURIComponent(c.slug)}`}
                  className="inline-flex shrink-0 items-center rounded-full border border-forest/12 bg-white/90 px-4 py-2.5 text-xs font-semibold text-forest shadow-sm transition active:scale-[0.98]"
                >
                  {c.label}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {/* Grid bestsellers */}
        <section id="bestsellers" aria-label="Bestsellers">
          <SectionTitle label="Bestsellers" title="Add to bag in one tap" href="/products" />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {bestsellers.map((p, i) => (
              <AmrAgroProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
          {!bestsellers.length ? (
            <Link
              href="/products"
              className="flex min-h-[140px] items-center justify-center rounded-2xl border border-dashed border-forest/20 bg-white/60 text-sm font-semibold text-forest"
            >
              Open shop
            </Link>
          ) : null}
        </section>

        {/* Natural promise */}
        <section id="natural" aria-label="Natural promise">
          <SectionTitle label="Why AMR" title="Clean food, simple rules" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {PROMISE.map((item, i) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-20px' }}
                transition={{ delay: i * 0.05, duration: 0.4, ease }}
                className="rounded-2xl border border-forest/10 bg-white/90 p-4 shadow-sm"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-meadow text-forest">
                  <item.icon size={18} strokeWidth={1.75} />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-forest-deep">{item.title}</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">{item.body}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Delivery strip */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45, ease }}
          className="flex flex-wrap items-center gap-4 rounded-2xl border border-forest/10 bg-white/90 px-4 py-4 shadow-sm sm:px-6"
        >
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-meadow text-forest">
            <Truck size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-forest-deep">Pan-India delivery</p>
            <p className="text-[12px] text-muted">
              {store?.freeShippingMin
                ? `Free shipping on orders above ₹${store.freeShippingMin}`
                : 'Tracked shipping to your door'}
            </p>
          </div>
          <Link
            href="/track"
            className="inline-flex items-center gap-1 rounded-xl bg-forest px-4 py-2.5 text-xs font-semibold text-white"
          >
            Track <ArrowRight size={14} />
          </Link>
        </motion.div>

        {amrSectionEnabled('reviews') ? (
          <section aria-label="Reviews">
            <SectionTitle label="Reviews" title="Real kitchens" />
            <div className="flex gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {REVIEWS.map((r, i) => (
                <motion.blockquote
                  key={r.name}
                  initial={{ opacity: 0, x: 16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.06, duration: 0.4, ease }}
                  className="w-[min(85vw,300px)] shrink-0 snap-center rounded-2xl border border-forest/10 bg-white/90 p-4 shadow-sm"
                >
                  <div className="mb-2 flex gap-0.5 text-sun">
                    {Array.from({ length: r.rating }).map((_, j) => (
                      <Star key={j} size={12} fill="currentColor" className="text-forest" />
                    ))}
                  </div>
                  <p className="text-[13px] leading-relaxed text-ink/90">“{r.text}”</p>
                  <footer className="mt-3 text-[11px] font-semibold text-forest">
                    {r.name}
                    <span className="font-normal text-muted"> · {r.place}</span>
                  </footer>
                </motion.blockquote>
              ))}
            </div>
          </section>
        ) : null}

        {amrSectionEnabled('certifications') ? (
          <section aria-label="Certifications" className="pb-2">
            <div className="flex flex-wrap justify-center gap-2">
              {CERTS.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1.5 rounded-full border border-forest/10 bg-white/80 px-3 py-1.5 text-[11px] font-medium text-forest"
                >
                  <Package size={12} />
                  {c}
                </span>
              ))}
            </div>
          </section>
        ) : null}

        {/* App-style footer */}
        <footer
          id="contact"
          className="rounded-[1.5rem] border border-forest/10 bg-white/95 p-6 shadow-sm sm:p-8"
        >
          <p className="font-display text-lg text-forest-deep">{brand}</p>
          <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted">{tagline}</p>

          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-forest/60">Shop</p>
              <ul className="mt-2 space-y-2 text-sm font-medium text-forest">
                <li>
                  <Link href="/products">All products</Link>
                </li>
                <li>
                  <Link href="/cart">Your bag</Link>
                </li>
                <li>
                  <Link href="/track">Track order</Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-forest/60">Help</p>
              <ul className="mt-2 space-y-2 text-sm text-forest">
                {mail ? (
                  <li>
                    <a href={`mailto:${mail}`}>{mail}</a>
                  </li>
                ) : null}
                {waHref ? (
                  <li>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5"
                    >
                      <MessageCircle size={14} />
                      WhatsApp
                    </a>
                  </li>
                ) : null}
              </ul>
            </div>
          </div>

          <p className="mt-8 border-t border-forest/8 pt-4 text-center text-[11px] text-muted">
            © {new Date().getFullYear()} {brand}
          </p>
        </footer>
      </div>
    </div>
  );
}
