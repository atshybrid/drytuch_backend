'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bike, Gift, Package } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import type { StoreProduct } from '@/lib/api/types';
import { storeFacts, storeFaq } from '@/lib/store-facts';
import { formatDay, nextOccurrence, occasionBySlug } from '@/lib/occasions';
import { BloomProductCard } from '@/components/shop/bloom/bloom-product-card';
import { BloomDeliveryRibbon } from '@/components/shop/bloom/bloom-delivery';
import { StoreFaqList } from '@/components/shop/store-faq-list';
import { ChenilleFlower } from '@/components/shop/bloom/chenille-stem';

function score(p: StoreProduct, words: string[]) {
  const hay = `${p.name} ${(p.tags ?? []).join(' ')} ${p.category?.name ?? ''}`.toLowerCase();
  return words.reduce((s, w, i) => (hay.includes(w) ? s + (words.length - i) : s), 0);
}

/** Seasonal landing page: real delivery deadlines, matching bouquets, gift message ideas. */
export function BloomOccasion({ slug }: { slug: string }) {
  const o = occasionBySlug(slug)!;
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data } = useQuery({
    queryKey: ['products', 'occasion', slug],
    queryFn: () => storeApi.products({ limit: 60 }),
  });
  const facts = useMemo(() => storeFacts(store), [store]);
  const faq = useMemo(() => storeFaq(facts).filter((f) => ['last', 'same-day', 'india', 'cod'].includes(f.id)), [facts]);

  // Dates depend on "today": compute after mount so server and browser agree.
  const [when, setWhen] = useState<ReturnType<typeof nextOccurrence> | null>(null);
  useEffect(() => setWhen(nextOccurrence(o)), [o]);

  const picks = useMemo(() => {
    const list = (data?.products ?? []).filter((p) => p.stock > 0);
    const scored = list.map((p) => ({ p, s: score(p, o.match) })).filter((x) => x.s > 0);
    scored.sort((a, b) => b.s - a.s);
    return scored.map((x) => x.p);
  }, [data, o.match]);

  const maxDays = Number(facts.india.days.split(/[–-]/).pop()) || 9;
  const indiaBy = when ? new Date(when.date.getTime() - maxDays * 86_400_000) : null;
  const indiaOpen = when ? when.daysLeft >= maxDays : true;
  const indiaTight = when ? when.daysLeft < maxDays && when.daysLeft >= 4 : false;

  return (
    <div className="bloom-skin bloom-page">
      <div className="pt-[calc(4.25rem+env(safe-area-inset-top))]">
        <BloomDeliveryRibbon facts={facts} />
      </div>

      <section className="bloom-occ-hero">
        <div className="mx-auto max-w-6xl px-4 py-10 md:px-8 md:py-16">
          <p className="bloom-occ-count" aria-live="polite">
            {when
              ? when.daysLeft === 0
                ? `It’s ${o.name} today`
                : `${when.daysLeft} ${when.daysLeft === 1 ? 'day' : 'days'} to ${o.name} · ${formatDay(when.date)}`
              : o.name}
          </p>
          <h1 className="bloom-display mt-3 max-w-2xl text-[2.3rem] leading-[1.05] text-white md:text-[3.6rem]">
            {o.title}
          </h1>
          <p className="mt-4 max-w-xl text-[1.02rem] leading-relaxed text-white/85">{o.lead}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <a href="#occasion-picks" className="bloom-btn is-light">
              See the bouquets
            </a>
            <a href="#occasion-plan" className="bloom-btn is-ghost !border-white/40 !text-white">
              Delivery dates
            </a>
          </div>
        </div>
        <ChenilleFlower className="bloom-occ-flower" color="#ffd1df" center="var(--bloom-butter)" />
      </section>

      {/* Delivery plan */}
      <section id="occasion-plan" className="mx-auto mt-10 max-w-6xl scroll-mt-28 px-4 md:px-8">
        <h2 className="bloom-display text-[1.6rem]">Make sure it arrives in time</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="bloom-way is-stem">
            <span className="bloom-way-icon"><Package size={22} aria-hidden /></span>
            <p className="mt-3 font-semibold">Anywhere in India</p>
            <p className="mt-1 text-sm text-[var(--bloom-muted)]">
              {indiaOpen
                ? `Order by ${indiaBy ? formatDay(indiaBy) : 'early'} so the courier reaches even far pincodes before the day.`
                : indiaTight
                  ? 'Courier takes ' + facts.india.days + ' days, so some pincodes may get it after the day. Check your pincode on the bouquet page.'
                  : 'It is too late for courier delivery before the day. You can still send it as a sweet late surprise.'}
            </p>
          </div>
          {facts.sameDay ? (
            <div className="bloom-way is-rose">
              <span className="bloom-way-icon"><Bike size={22} aria-hidden /></span>
              <p className="mt-3 font-semibold">Same day in {facts.city ?? 'our city'}</p>
              <p className="mt-1 text-sm text-[var(--bloom-muted)]">
                Forgot? Order by {facts.sameDay.cutoff} on the day and a rider brings it that day
                {facts.sameDay.fee != null ? ` (₹${facts.sameDay.fee}, paid online)` : ''}. Ordering a day early is safer.
              </p>
            </div>
          ) : null}
          <div className="bloom-way is-butter">
            <span className="bloom-way-icon"><Gift size={22} aria-hidden /></span>
            <p className="mt-3 font-semibold">Add your words</p>
            <p className="mt-1 text-sm text-[var(--bloom-muted)]">
              Every bouquet page has a free gift message box. Tell us what to say and we pack it with the order.
            </p>
          </div>
        </div>
      </section>

      {/* Picks */}
      <section id="occasion-picks" className="mx-auto mt-12 max-w-6xl scroll-mt-28 px-4 md:px-8" aria-labelledby="occ-picks">
        <div className="flex items-baseline justify-between">
          <h2 id="occ-picks" className="bloom-display text-[1.6rem]">
            Picked for {o.name}
          </h2>
          <Link href="/products" className="bloom-link">
            All bouquets
          </Link>
        </div>
        {picks.length ? (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
            {picks.slice(0, 12).map((p, i) => (
              <BloomProductCard key={p.id} product={p} priority={i < 2} />
            ))}
          </div>
        ) : (
          <p className="mt-4 text-[var(--bloom-muted)]">
            {data ? 'New pieces are on the way. Browse all bouquets meanwhile.' : 'Loading bouquets…'}
          </p>
        )}
      </section>

      {/* Note ideas */}
      <section className="mx-auto mt-12 max-w-6xl px-4 md:px-8">
        <h2 className="bloom-display text-[1.6rem]">Not sure what to write?</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {o.noteIdeas.map((n) => (
            <li key={n} className="bloom-occ-note">
              “{n}”
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto mt-12 max-w-6xl px-4 md:px-8" aria-labelledby="occ-faq">
        <h2 id="occ-faq" className="bloom-display text-[1.6rem]">
          Good to know
        </h2>
        <StoreFaqList items={faq} className="store-faq mt-3" />
      </section>

      <section className="mx-4 mb-14 mt-12 md:mx-auto md:max-w-6xl md:px-8">
        <div className="bloom-closer">
          <ChenilleFlower className="bloom-closer-flower" color="#fff" center="var(--bloom-butter)" />
          <h2 className="bloom-display text-[1.7rem] leading-tight text-white md:text-[2.2rem]">
            A rose for every year you’re together.
          </h2>
          <p className="mt-2 max-w-md text-[0.95rem] text-white/85">Pick one now and it’s ready before the rush.</p>
          <a href="#occasion-picks" className="bloom-btn is-light mt-5">
            Choose a bouquet
          </a>
        </div>
      </section>
    </div>
  );
}
