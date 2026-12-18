'use client';

import { Bike, Package, Wallet } from 'lucide-react';
import type { StoreFacts } from '@/lib/store-facts';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Thin band under the app bar: the two delivery promises, straight from store settings. */
export function BloomDeliveryRibbon({ facts }: { facts: StoreFacts }) {
  return (
    <div className="bloom-ribbon" role="note" aria-label="Delivery">
      <div className="bloom-ribbon-track">
        {facts.sameDay ? (
          <span className="bloom-ribbon-item">
            <span className="bloom-live-dot" aria-hidden />
            Same-day delivery{facts.city ? ` in ${facts.city}` : ''} · order by {facts.sameDay.cutoff}
          </span>
        ) : null}
        <span className="bloom-ribbon-item">
          <Package size={14} aria-hidden />
          Delivered all over India
          {facts.india.freeAbove > 0 ? ` · free above ${inr(facts.india.freeAbove)}` : ''}
        </span>
        {facts.india.cod ? (
          <span className="bloom-ribbon-item max-sm:hidden">
            <Wallet size={14} aria-hidden />
            Cash on delivery
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Three ways a bouquet reaches the customer. */
export function BloomDeliveryWays({ facts }: { facts: StoreFacts }) {
  const ways = [
    facts.sameDay
      ? {
          icon: <Bike size={22} />,
          title: `Today${facts.city ? ` in ${facts.city}` : ''}`,
          body: `Order before ${facts.sameDay.cutoff} and a rider brings it the same day.${facts.sameDay.fee != null ? ` ${inr(facts.sameDay.fee)}, paid online.` : ''}`,
          tone: 'rose',
        }
      : null,
    {
      icon: <Package size={22} />,
      title: 'Anywhere in India',
      body: `Boxed so the petals hold their shape, delivered by courier in ${facts.india.days} days.${facts.india.freeAbove > 0 ? ` Free above ${inr(facts.india.freeAbove)}.` : ''}`,
      tone: 'stem',
    },
    {
      icon: <Wallet size={22} />,
      title: facts.india.cod ? 'Pay your way' : 'Easy payment',
      body: facts.india.cod
        ? 'UPI, cards or cash on delivery for courier orders.'
        : 'UPI, cards and net banking.',
      tone: 'butter',
    },
  ].filter(Boolean) as Array<{ icon: React.ReactNode; title: string; body: string; tone: string }>;

  return (
    <section className="mx-auto mt-14 max-w-6xl px-4 md:px-8" aria-labelledby="bloom-delivery">
      <h2 id="bloom-delivery" className="bloom-display text-[1.5rem]">
        How it reaches you
      </h2>
      <ul className={`mt-4 grid gap-3 ${ways.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        {ways.map((w) => (
          <li key={w.title} className={`bloom-way is-${w.tone}`}>
            <span className="bloom-way-icon" aria-hidden>
              {w.icon}
            </span>
            <p className="mt-3 text-[1.05rem] font-semibold">{w.title}</p>
            <p className="mt-1 text-sm text-[var(--bloom-muted)]">{w.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
