'use client';

import Link from 'next/link';
import { ArrowRight, BadgeIndianRupee, MessageCircle, PackageCheck, Truck } from 'lucide-react';
import { SafeImage } from '@/components/ui/safe-image';
import { BrandLogo } from '@/components/shop/brand-logo';
import { NishProductTile, cleanProductName } from '@/components/shop/nish-product-tile';
import type { StoreProduct } from '@/lib/api/types';
import { cn, formatInr } from '@/lib/utils';

export type NishCategoryTile = {
  slug: string;
  title: string;
  count: number;
  image: string | null;
};

export type NishStoreFacts = {
  codEnabled?: boolean;
  codHandlingCharge?: number;
  prepaidDiscount?: number;
  freeShippingMin?: number;
  supportPhone?: string | null;
  supportEmail?: string | null;
  socialLinks?: Record<string, string>;
};

export type NishCraftsLandingProps = {
  brand: string;
  categories: NishCategoryTile[];
  bestsellers: StoreProduct[];
  newArrivals: StoreProduct[];
  isLoading: boolean;
  facts: NishStoreFacts;
};

function whatsappHref(phone?: string | null) {
  const digits = phone?.replace(/\D/g, '') ?? '';
  if (digits.length < 10) return null;
  const full = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent('Hi Nish Crafts, I have a question about an order.')}`;
}

function SectionHead({ id, title, href, linkLabel }: { id: string; title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <h2 id={id} className="font-display text-[1.75rem] font-semibold leading-tight text-ink md:text-[2.25rem]">
        {title}
      </h2>
      {href ? (
        <Link
          href={href}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 text-[15px] font-medium text-ink underline-offset-4 hover:underline"
        >
          {linkLabel} <ArrowRight size={16} aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

function TileSkeleton({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>
          <div className="aspect-4/5 animate-pulse rounded-xl bg-meadow" />
          <div className="mt-3 h-4 w-4/5 animate-pulse rounded bg-meadow" />
          <div className="mt-2 h-4 w-1/3 animate-pulse rounded bg-meadow" />
        </div>
      ))}
    </div>
  );
}

/** Nish Crafts home — clean boutique storefront: photos first, one action per block. */
export function NishCraftsLanding({
  brand,
  categories,
  bestsellers,
  newArrivals,
  isLoading,
  facts,
}: NishCraftsLandingProps) {
  const hero = bestsellers[0];
  const heroName = hero ? cleanProductName(hero.name) : '';
  const wa = whatsappHref(facts.supportPhone);
  const year = new Date().getFullYear();

  const offers = [
    facts.freeShippingMin
      ? { icon: Truck, title: 'Free shipping', body: `On orders above ${formatInr(facts.freeShippingMin)}` }
      : null,
    facts.codEnabled
      ? {
          icon: PackageCheck,
          title: 'Cash on delivery',
          body: facts.codHandlingCharge
            ? `Available · ${formatInr(facts.codHandlingCharge)} handling`
            : 'Pay when it arrives',
        }
      : null,
    facts.prepaidDiscount
      ? {
          icon: BadgeIndianRupee,
          title: `${formatInr(facts.prepaidDiscount)} off online`,
          body: 'When you pay by UPI or card',
        }
      : null,
  ].filter((o): o is NonNullable<typeof o> => o != null);

  const ribbon = [
    facts.freeShippingMin ? `Free shipping over ${formatInr(facts.freeShippingMin)}` : null,
    facts.codEnabled ? 'Cash on delivery available' : null,
  ].filter(Boolean);

  return (
    <div className="nish-home pb-28 pt-[4.25rem] md:pb-0">
      {ribbon.length ? (
        <p className="bg-ink px-4 py-2 text-center text-[13px] font-medium text-white">
          {ribbon.join(' · ')}
        </p>
      ) : null}

      {/* Hero */}
      <section aria-labelledby="hero-heading" className="mx-auto max-w-6xl px-4 pt-4 md:px-6 md:pt-10 lg:px-8">
        <div className="grid items-center gap-6 md:grid-cols-[1fr_1.05fr] md:gap-12">
          <div className="order-2 md:order-1">
            <h1
              id="hero-heading"
              className="font-display text-[2.4rem] font-semibold leading-[1.02] tracking-tight text-ink md:text-[3.6rem]"
            >
              Handmade gifts &amp; home décor
            </h1>
            <p className="mt-3 max-w-[38ch] text-base leading-relaxed text-muted md:mt-4 md:text-lg">
              Everlasting pipe‑cleaner flowers, resin art and table pieces — made by hand in small
              batches and shipped across India.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/products"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink px-7 text-base font-semibold text-white transition duration-150 hover:bg-forest-deep active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Shop all products <ArrowRight size={18} aria-hidden />
              </Link>
              <Link
                href="#bestsellers"
                className="inline-flex h-12 items-center justify-center rounded-xl px-4 text-base font-medium text-ink underline-offset-4 hover:underline"
              >
                See bestsellers
              </Link>
            </div>
          </div>

          <div className="order-1 md:order-2">
            {hero ? (
              <Link
                href={`/products/${hero.slug}`}
                className="group relative block aspect-square overflow-hidden rounded-2xl bg-meadow md:aspect-4/5"
              >
                {hero.image ? (
                  <SafeImage
                    src={hero.image}
                    alt={heroName}
                    fill
                    priority
                    className="transition duration-700 group-hover:scale-[1.02]"
                  />
                ) : null}
                <span className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-xl bg-white/95 px-4 py-3 shadow-sm md:inset-x-4 md:bottom-4">
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-muted">Bestseller</span>
                    <span className="block truncate text-[15px] font-medium text-ink">{heroName}</span>
                  </span>
                  <span className="shrink-0 text-base font-semibold tabular-nums text-ink">
                    {formatInr(hero.price)}
                  </span>
                </span>
              </Link>
            ) : (
              <div className="aspect-square animate-pulse rounded-2xl bg-meadow md:aspect-4/5" />
            )}
          </div>
        </div>
      </section>

      {/* Categories */}
      {categories.length > 0 ? (
        <section aria-labelledby="cat-heading" className="mx-auto mt-14 max-w-6xl px-4 md:mt-20 md:px-6 lg:px-8">
          <SectionHead id="cat-heading" title="Shop by category" />
          <ul
            className={cn(
              'grid grid-cols-3 gap-3 md:gap-5',
              categories.length >= 5 ? 'md:grid-cols-5' : categories.length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3',
            )}
          >
            {categories.map((c) => (
              <li key={c.slug}>
                <Link href={`/products?category=${c.slug}`} className="group block">
                  <span
                    className={cn(
                      'relative block aspect-square overflow-hidden rounded-xl bg-meadow',
                      categories.length <= 3 && 'md:aspect-[16/10]',
                    )}
                  >
                    {c.image ? (
                      <SafeImage
                        src={c.image}
                        alt=""
                        fill
                        className="transition duration-500 group-hover:scale-[1.04]"
                      />
                    ) : null}
                  </span>
                  <span className="mt-2 block text-[15px] font-medium leading-tight text-ink">{c.title}</span>
                  <span className="block text-[13px] text-muted">
                    {c.count} {c.count === 1 ? 'piece' : 'pieces'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Bestsellers */}
      <section
        id="bestsellers"
        aria-labelledby="best-heading"
        className="mx-auto mt-14 max-w-6xl scroll-mt-24 px-4 md:mt-20 md:px-6 lg:px-8"
      >
        <SectionHead id="best-heading" title="Bestsellers" href="/products?featured=true" linkLabel="View all" />
        {isLoading ? (
          <TileSkeleton count={4} />
        ) : bestsellers.length ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-5">
            {bestsellers.slice(0, 8).map((p, i) => (
              <NishProductTile key={p.id} product={p} priority={i < 2} />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-ink/15 px-4 py-10 text-center text-muted">
            New pieces are on the way.{' '}
            <Link href="/products" className="font-medium text-ink underline">
              Browse the shop
            </Link>
          </p>
        )}
      </section>

      {/* Offers — real store settings only */}
      {offers.length ? (
        <section aria-label="Shipping and payment" className="mx-auto mt-14 max-w-6xl px-4 md:mt-20 md:px-6 lg:px-8">
          <ul className="grid gap-px overflow-hidden rounded-2xl border border-ink/10 bg-ink/10 sm:grid-cols-3">
            {offers.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3 bg-white px-5 py-5">
                <Icon size={22} strokeWidth={1.75} className="mt-0.5 shrink-0 text-leaf" aria-hidden />
                <span>
                  <span className="block text-base font-semibold text-ink">{title}</span>
                  <span className="block text-[15px] text-muted">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* New arrivals */}
      {newArrivals.length ? (
        <section aria-labelledby="new-heading" className="mx-auto mt-14 max-w-6xl px-4 md:mt-20 md:px-6 lg:px-8">
          <SectionHead id="new-heading" title="New arrivals" href="/products" linkLabel="Shop all" />
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-5">
            {newArrivals.slice(0, 4).map((p) => (
              <NishProductTile key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Help */}
      <section aria-labelledby="help-heading" className="mx-auto mt-14 max-w-6xl px-4 md:mt-20 md:px-6 lg:px-8">
        <div className="flex flex-col gap-5 rounded-2xl bg-meadow px-5 py-7 md:flex-row md:items-center md:justify-between md:px-10 md:py-9">
          <div>
            <h2 id="help-heading" className="font-display text-[1.75rem] font-semibold leading-tight text-ink">
              Need help with an order?
            </h2>
            <p className="mt-1 text-base text-muted">
              Track your parcel with your phone number, or message us directly.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href="/track"
              className="inline-flex h-12 items-center justify-center rounded-xl border border-ink/15 bg-white px-6 text-base font-semibold text-ink transition hover:border-ink"
            >
              Track my order
            </Link>
            {wa ? (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink px-6 text-base font-semibold text-white transition hover:bg-forest-deep"
              >
                <MessageCircle size={18} aria-hidden /> Chat on WhatsApp
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-16 border-t border-ink/10 bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1.4fr_1fr_1fr] md:px-6 lg:px-8">
          <div>
            <BrandLogo heightClass="h-8" />
            <p className="mt-3 max-w-[34ch] text-[15px] leading-relaxed text-muted">
              Handmade gifts and home décor, made in small batches.
            </p>
          </div>
          <nav aria-label="Shop links">
            <p className="text-[13px] font-semibold uppercase tracking-wider text-muted">Shop</p>
            <ul className="mt-3 space-y-1 text-[15px]">
              <li><Link href="/products" className="inline-flex min-h-10 items-center text-ink hover:underline">All products</Link></li>
              <li><Link href="/products?featured=true" className="inline-flex min-h-10 items-center text-ink hover:underline">Bestsellers</Link></li>
              <li><Link href="/track" className="inline-flex min-h-10 items-center text-ink hover:underline">Track order</Link></li>
              <li><Link href="/account" className="inline-flex min-h-10 items-center text-ink hover:underline">My account</Link></li>
            </ul>
          </nav>
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-wider text-muted">Contact</p>
            <ul className="mt-3 space-y-1 text-[15px]">
              {facts.supportPhone ? (
                <li><a href={`tel:${facts.supportPhone}`} className="inline-flex min-h-10 items-center text-ink hover:underline">{facts.supportPhone}</a></li>
              ) : null}
              {facts.supportEmail ? (
                <li><a href={`mailto:${facts.supportEmail}`} className="inline-flex min-h-10 items-center break-all text-ink hover:underline">{facts.supportEmail}</a></li>
              ) : null}
              {facts.socialLinks?.instagram ? (
                <li><a href={facts.socialLinks.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center text-ink hover:underline">Instagram</a></li>
              ) : null}
              {facts.socialLinks?.facebook ? (
                <li><a href={facts.socialLinks.facebook} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center text-ink hover:underline">Facebook</a></li>
              ) : null}
            </ul>
          </div>
        </div>
        <p className="border-t border-ink/8 px-4 py-5 text-center text-[13px] text-muted">
          © {year} {brand}
        </p>
      </footer>
    </div>
  );
}
