'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bike, Check, Gift, MapPin, Package, Play, RotateCcw, Wallet } from 'lucide-react';
import type { StoreProduct } from '@/lib/api/types';
import { storeApi } from '@/lib/api/store';
import { useCart, originFromEvent } from '@/store/cart';
import { SafeImage } from '@/components/ui/safe-image';
import { CustomOrderPanel, customOrderEnabledForProduct } from '@/components/shop/custom-order-panel';
import { parseCustomOrderConfig } from '@/lib/custom-order-config';
import { ProductReviews } from '@/components/shop/product-reviews';
import { BloomProductCard } from '@/components/shop/bloom/bloom-product-card';
import { cleanProductName } from '@/components/shop/nish-product-tile';
import { embedUrlForVideo, shopMediaUrl } from '@/lib/video';
import { trackMetaAddToCart, trackMetaViewContent } from '@/lib/meta-pixel-events';
import { storeFacts } from '@/lib/store-facts';
import { studioEnabled } from '@/lib/store-theme';
import { designForProduct } from '@/components/shop/bloom/studio/design';
import { cn, discountPercent, formatInr } from '@/lib/utils';

const PIN_KEY = 'bloom_pin_v1';
const NOTE_MAX = 160;
const GIFT_FOR = ['Anniversary', 'Birthday', 'Valentine’s', 'Mother’s Day', 'Teacher', 'Just because'];

/** Hours and minutes left before today's same-day cut-off, in India time. Null once it has passed. */
function timeToCutoff(cutoffHour: number): string | null {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const left = cutoffHour * 60 - (h * 60 + m);
  if (left <= 0) return null;
  if (left > 6 * 60) return 'by-cutoff';
  const hh = Math.floor(left / 60);
  const mm = left % 60;
  return hh > 0 ? `${hh} h ${mm} min` : `${mm} min`;
}

function dayLabel(offset: number) {
  const d = new Date(Date.now() + offset * 86_400_000);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}

type Quote = { pin: string; place: string; fee: number; sameDay: string | null; sameDayFee: number | null; ok: boolean };

/** Bouquet product page for the Bloom skin: gift-first, honest delivery dates, a free gift note. */
export function BloomProductDetail({ product: p, related }: { product: StoreProduct; related: StoreProduct[] }) {
  const router = useRouter();
  const add = useCart((s) => s.add);
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const facts = useMemo(() => storeFacts(store), [store]);
  const customCfg = parseCustomOrderConfig(store?.customOrderConfig);
  const orderKind = customOrderEnabledForProduct(customCfg, p);

  const images = useMemo(
    () => [p.image, ...(p.images ?? [])].filter(Boolean).map((u) => shopMediaUrl(u as string)) as string[],
    [p.image, p.images],
  );
  const video = p.video ? embedUrlForVideo(p.video) : null;
  const [active, setActive] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  const [note, setNote] = useState('');
  const [custom, setCustom] = useState<{ text: string; extra: number } | null>(null);
  const [added, setAdded] = useState(false);
  const [pin, setPin] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [checking, setChecking] = useState(false);
  const [left, setLeft] = useState<string | null>(null);
  const [moreText, setMoreText] = useState(false);

  const name = cleanProductName(p.name);
  const price = p.price + (custom?.extra ?? 0);
  const off = discountPercent(p.price, p.compareAt) ?? 0;
  const out = p.stock <= 0;

  useEffect(() => {
    trackMetaViewContent({ id: p.id, name: p.name, price: p.price });
  }, [p.id, p.name, p.price]);

  useEffect(() => {
    if (!facts.sameDay) return;
    const cutoff = Number(store?.sameDay?.cutoffHour ?? 17);
    const tick = () => setLeft(timeToCutoff(cutoff));
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, [facts.sameDay, store?.sameDay?.cutoffHour]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PIN_KEY);
      if (saved && /^\d{6}$/.test(saved)) {
        setPin(saved);
        void check(saved);
      }
    } catch {
      /* private mode */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(false), 2200);
    return () => clearTimeout(t);
  }, [added]);

  async function check(code: string) {
    if (!/^\d{6}$/.test(code)) {
      toast.error('Enter a 6-digit pincode');
      return;
    }
    setChecking(true);
    try {
      const q = await storeApi.shipping(p.price, undefined, {
        pincode: code,
        items: [{ productId: p.id, quantity: 1 }],
      });
      const sd = q.deliveryOptions?.sameDay;
      setQuote({
        pin: code,
        place: [q.serviceability?.district, q.serviceability?.stateName].filter(Boolean).join(', '),
        fee: q.shippingFee,
        sameDay: sd?.enabled && sd.available ? sd.etaLabel : null,
        sameDayFee: sd?.fee ?? null,
        ok: !(q.serviceability && !q.serviceability.serviceable && !q.serviceability.checkFailed),
      });
      window.localStorage.setItem(PIN_KEY, code);
    } catch {
      toast.error('Could not check that pincode right now');
    } finally {
      setChecking(false);
    }
  }

  function addToBag(e: React.MouseEvent, thenCheckout = false) {
    if (out || added) return;
    if (orderKind && !custom) {
      toast.error('Choose your options above first');
      return;
    }
    const giftNote = note.trim() ? `Gift note: ${note.trim()}` : '';
    const customization = [custom?.text, giftNote].filter(Boolean).join('\n') || undefined;
    add(
      { productId: p.id, slug: p.slug, name, price, image: p.image, stock: p.stock, customization },
      1,
      originFromEvent(e),
    );
    trackMetaAddToCart({ productId: p.id, name: p.name, price, quantity: 1 });
    setAdded(true);
    if (thenCheckout) router.push('/checkout');
  }

  const paragraphs = (p.description ?? '')
    .replace(/\*\*|__/g, '')
    .split(/\n+/)
    .map((s) => s.replace(/^#+\s*/, '').trim())
    .filter(Boolean);
  const details = paragraphs.filter((s) => /^[-•·]\s*/.test(s)).map((s) => s.replace(/^[-•·]\s*/, ''));
  const story = paragraphs.filter((s) => !/^[-•·]\s*/.test(s));

  return (
    <div className="bloom-skin bloom-page">
      <div className="mx-auto max-w-6xl px-4 pb-24 pt-[calc(4.25rem+env(safe-area-inset-top)+1rem)] md:px-8 md:pb-10 md:pt-28">
        <nav className="mb-4 hidden text-xs text-[var(--bloom-muted)] md:block" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-[var(--bloom-ink)]">Home</Link>
          <span aria-hidden> / </span>
          <Link href="/products" className="hover:text-[var(--bloom-ink)]">Shop</Link>
          <span aria-hidden> / </span>
          <Link href={`/products?category=${p.category.slug}`} className="hover:text-[var(--bloom-ink)]">
            {p.category.name}
          </Link>
        </nav>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:gap-12">
          {/* Gallery */}
          <div className="min-w-0 md:sticky md:top-24 md:self-start">
            <div className="bloom-pd-stage">
              {showVideo && video ? (
                video.kind === 'file' ? (
                  <video src={video.src} controls autoPlay muted playsInline className="absolute inset-0 h-full w-full bg-black object-contain" />
                ) : (
                  <iframe
                    src={`${video.src}?autoplay=1&mute=1`}
                    title={`${name} video`}
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                    className="absolute inset-0 h-full w-full border-0"
                  />
                )
              ) : images[active] ? (
                <SafeImage key={images[active]} src={images[active]} alt={name} fill priority fit="contain" />
              ) : null}
              {off > 0 ? <span className="bloom-pd-off">{off}% off</span> : null}
            </div>
            {images.length > 1 || video ? (
              <div className="bloom-rail mt-3 gap-2" aria-label="More photos">
                {images.map((src, i) => (
                  <button
                    key={src + i}
                    type="button"
                    onClick={() => {
                      setShowVideo(false);
                      setActive(i);
                    }}
                    className={cn('bloom-pd-thumb', !showVideo && i === active && 'is-on')}
                    aria-label={`Photo ${i + 1}`}
                  >
                    <SafeImage src={src} alt="" fill />
                  </button>
                ))}
                {video ? (
                  <button
                    type="button"
                    onClick={() => setShowVideo(true)}
                    className={cn('bloom-pd-thumb grid place-items-center bg-[var(--bloom-ink)] text-white', showVideo && 'is-on')}
                    aria-label="Play video"
                  >
                    <Play size={18} fill="currentColor" />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Buy box */}
          <div>
            <Link href={`/products?category=${p.category.slug}`} className="text-sm font-semibold text-[var(--bloom-stem)]">
              {p.category.name}
            </Link>
            <h1 className="bloom-display mt-1 text-[1.75rem] leading-[1.12] md:text-[2.4rem]">{name}</h1>

            <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[1.6rem] font-bold tabular-nums">{formatInr(price)}</span>
              {p.compareAt != null && p.compareAt > p.price ? (
                <span className="text-base text-[var(--bloom-muted)] line-through tabular-nums">{formatInr(p.compareAt)}</span>
              ) : null}
              {off > 0 ? <span className="text-sm font-semibold text-[var(--bloom-rose-deep)]">You save {formatInr((p.compareAt ?? 0) - p.price)}</span> : null}
            </div>
            <p className="mt-1 text-xs text-[var(--bloom-muted)]">Price includes GST where it applies.</p>

            <p className="mt-4 text-[1.02rem] leading-relaxed">
              A bouquet that is still on their shelf next year. Bent by hand from soft pipe cleaner,
              it never wilts, needs no water and carries no pollen.
            </p>

            <div className="mt-4" aria-label="Loved as a gift for">
              <div className="flex flex-wrap gap-1.5">
                {GIFT_FOR.map((g) => (
                  <span key={g} className="bloom-pd-occasion">{g}</span>
                ))}
              </div>
            </div>

            {/* Delivery promise */}
            <div className="bloom-pd-box mt-5">
              {facts.sameDay && left ? (
                <p className="flex items-start gap-2 font-semibold">
                  <Bike size={18} className="mt-0.5 shrink-0 text-[var(--bloom-rose-deep)]" aria-hidden />
                  <span>
                    Want it today{facts.city ? ` in ${facts.city}` : ''}?{' '}
                    {left === 'by-cutoff' ? (
                      <>Order by <span className="text-[var(--bloom-rose-deep)]">{facts.sameDay.cutoff}</span></>
                    ) : (
                      <>Order in <span className="text-[var(--bloom-rose-deep)] tabular-nums">{left}</span></>
                    )}
                  </span>
                </p>
              ) : null}
              <p className={cn('flex items-start gap-2', facts.sameDay && left && 'mt-2')}>
                <Package size={18} className="mt-0.5 shrink-0 text-[var(--bloom-stem)]" aria-hidden />
                <span>
                  Anywhere in India by <strong>{dayLabel(4)} – {dayLabel(9)}</strong>
                </span>
              </p>
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void check(pin);
                }}
              >
                <label className="relative flex-1">
                  <span className="sr-only">Delivery pincode</span>
                  <MapPin size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--bloom-muted)]" aria-hidden />
                  <input
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputMode="numeric"
                    placeholder="Pincode"
                    className="bloom-input !min-h-11 !pl-9"
                  />
                </label>
                <button type="submit" className="bloom-btn is-ghost !h-11 !px-4 text-sm" disabled={checking}>
                  {checking ? 'Checking…' : 'Check'}
                </button>
              </form>
              {quote ? (
                <p className="mt-2 text-sm" aria-live="polite">
                  {quote.ok ? (
                    <>
                      {quote.sameDay ? (
                        <strong className="text-[var(--bloom-stem)]">
                          Same-day available to {quote.pin}
                          {quote.sameDayFee != null ? ` (${formatInr(quote.sameDayFee)}, prepaid)` : ''}.{' '}
                        </strong>
                      ) : (
                        <>Delivers to {quote.pin}{quote.place ? ` (${quote.place})` : ''}. </>
                      )}
                      {quote.sameDay ? 'Courier delivery' : 'Delivery'} {quote.fee > 0 ? formatInr(quote.fee) : 'free'}
                      {facts.india.freeAbove > 0 && quote.fee > 0 ? `, free above ${formatInr(facts.india.freeAbove)}` : ''}.
                    </>
                  ) : (
                    <>Sorry, our courier does not reach {quote.pin} yet. Message us and we will try.</>
                  )}
                </p>
              ) : null}
            </div>

            {orderKind ? (
              <CustomOrderPanel
                product={p}
                store={store}
                disabled={out}
                onConfirm={({ text, extraPrice }) => setCustom({ text, extra: extraPrice })}
              />
            ) : null}

            {studioEnabled(store) && designForProduct(p.slug) ? (
              <Link href={`/bouquet?from=${encodeURIComponent(p.slug)}`} className="bloom-link mt-5 inline-flex min-h-11 items-center">
                Change its flowers, colours or wrap
              </Link>
            ) : null}

            {/* Gift note */}
            <label className="bloom-pd-note mt-5 block">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Gift size={17} className="text-[var(--bloom-rose-deep)]" aria-hidden />
                Add a gift message <span className="font-normal text-[var(--bloom-muted)]">(free)</span>
              </span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
                rows={2}
                placeholder="Happy anniversary, love. These will last as long as we do."
                className="bloom-input mt-2 resize-none"
              />
              <span className="mt-1 block text-right text-xs text-[var(--bloom-muted)]">
                {note.length}/{NOTE_MAX} · sent to us with your order
              </span>
            </label>

            <div className="mt-5 hidden gap-2.5 md:flex">
              <button type="button" onClick={(e) => addToBag(e)} disabled={out} className={cn('bloom-btn flex-1', added && '!bg-[var(--bloom-stem)]')}>
                {out ? 'Sold out' : added ? (<><Check size={18} /> Added to bag</>) : `Add to bag · ${formatInr(price)}`}
              </button>
              <button type="button" onClick={(e) => addToBag(e, true)} disabled={out} className="bloom-btn is-ghost">
                Buy now
              </button>
            </div>

            <ul className="bloom-pd-trust mt-5">
              {facts.sameDay ? (
                <li><Bike size={16} aria-hidden /> Same-day{facts.city ? ` in ${facts.city}` : ''}</li>
              ) : null}
              <li><Package size={16} aria-hidden /> Boxed for travel</li>
              {facts.india.cod ? <li><Wallet size={16} aria-hidden /> Cash on delivery</li> : null}
              <li>
                <RotateCcw size={16} aria-hidden />
                <Link href="/returns" className="underline-offset-2 hover:underline">7-day returns</Link>
              </li>
            </ul>

            {/* Story and details */}
            {story.length ? (
              <section className="mt-7">
                <h2 className="bloom-display text-[1.3rem]">About this bouquet</h2>
                <div className={cn('mt-2 space-y-3 text-[0.95rem] leading-relaxed text-[var(--bloom-muted)]', !moreText && 'line-clamp-4')}>
                  {story.map((s) => (
                    <p key={s.slice(0, 30)}>{s}</p>
                  ))}
                </div>
                {story.join(' ').length > 260 ? (
                  <button type="button" onClick={() => setMoreText((v) => !v)} className="bloom-link mt-1 text-sm">
                    {moreText ? 'Show less' : 'Read more'}
                  </button>
                ) : null}
              </section>
            ) : null}

            {details.length || p.lengthCm != null || p.weight != null ? (
              <section className="mt-6">
                <h2 className="bloom-display text-[1.3rem]">Details</h2>
                <dl className="bloom-pd-specs mt-2">
                  {p.lengthCm != null ? (
                    <div><dt>Size</dt><dd>{p.lengthCm} × {p.widthCm ?? '–'} × {p.heightCm ?? '–'} cm</dd></div>
                  ) : null}
                  {p.weight != null ? (
                    <div><dt>Weight</dt><dd>{p.weight}{p.unit ?? 'g'}</dd></div>
                  ) : null}
                  {details.slice(0, 8).map((d) => {
                    const [k, ...v] = d.split(':');
                    return v.length ? (
                      <div key={d}><dt>{k.trim()}</dt><dd>{v.join(':').trim()}</dd></div>
                    ) : (
                      <div key={d}><dt className="sr-only">Detail</dt><dd className="col-span-2">{d}</dd></div>
                    );
                  })}
                </dl>
              </section>
            ) : null}

            <section className="bloom-pd-care mt-6">
              <p className="font-semibold">Why it beats fresh flowers</p>
              <p className="mt-1 text-sm text-[var(--bloom-muted)]">
                Fresh bouquets fade in about a week. This one keeps its colour for years: no water,
                no pollen, just a light dusting now and then.
              </p>
            </section>

            <ProductReviews productSlug={p.slug} className="mt-6" realOnly />
          </div>
        </div>

        {related.length ? (
          <section className="mt-14" aria-labelledby="bloom-related">
            <h2 id="bloom-related" className="bloom-display text-[1.5rem]">
              More bouquets to love
            </h2>
            <div className="bloom-rail -mx-4 mt-3 px-4 md:mx-0 md:px-0">
              {related.slice(0, 10).map((r) => (
                <BloomProductCard key={r.id} product={r} className="w-[44vw] max-w-[13rem] shrink-0 snap-start" />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {/* Mobile buy bar, above the tab bar */}
      <div className="bloom-pd-bar md:hidden">
        <div className="min-w-0">
          <p className="text-[1.05rem] font-bold tabular-nums leading-tight">{formatInr(price)}</p>
          <p className="truncate text-[0.7rem] text-[var(--bloom-muted)]">
            {facts.sameDay && left
              ? `Today in ${facts.city ?? 'town'} if you order ${left === 'by-cutoff' ? `by ${facts.sameDay.cutoff}` : `in ${left}`}`
              : `Delivered ${dayLabel(4)} – ${dayLabel(9)}`}
          </p>
        </div>
        <button type="button" onClick={(e) => addToBag(e)} disabled={out} className={cn('bloom-btn !h-11 shrink-0 !px-5 text-sm', added && '!bg-[var(--bloom-stem)]')}>
          {out ? 'Sold out' : added ? 'Added' : 'Add to bag'}
        </button>
      </div>
    </div>
  );
}
