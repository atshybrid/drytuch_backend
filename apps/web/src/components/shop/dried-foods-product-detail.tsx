'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { StoreProduct } from '@/lib/api/types';
import { DriedFoodsProductCard } from '@/components/shop/dried-foods-product-card';
import { SafeImage } from '@/components/ui/safe-image';
import { useCart, originFromEvent } from '@/store/cart';
import { formatInr, discountPercent, cn } from '@/lib/utils';
import { shopMediaUrl } from '@/lib/video';
import { storeApi } from '@/lib/api/store';
import { trackMetaAddToCart, trackMetaViewContent } from '@/lib/meta-pixel-events';

type Tab = 'desc' | 'why' | 'reviews';

export function DriedFoodsProductDetail({
  product: p,
  variants = [],
  related,
}: {
  product: StoreProduct;
  variants?: StoreProduct[];
  related: StoreProduct[];
}) {
  const router = useRouter();
  const add = useCart((s) => s.add);
  const setCartOpen = useCart((s) => s.setOpen);
  const [activeImg, setActiveImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [tab, setTab] = useState<Tab>('desc');
  const [justAdded, setJustAdded] = useState(false);

  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });

  const images = [p.image, ...(p.images ?? [])]
    .filter(Boolean)
    .map((u) => shopMediaUrl(u as string)) as string[];

  const discount =
    p.compareAt && p.compareAt > p.price ? discountPercent(p.price, p.compareAt) ?? 0 : 0;
  const out = p.stock <= 0;
  const low = p.stock > 0 && p.stock <= 5;

  useEffect(() => {
    trackMetaViewContent({ id: p.id, name: p.name, price: p.price });
  }, [p.id, p.name, p.price]);

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 2200);
    return () => clearTimeout(t);
  }, [justAdded]);

  function addToCart(e?: React.MouseEvent, goCheckout = false) {
    if (out || justAdded) return;
    add(
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        image: p.image,
        stock: p.stock,
      },
      qty,
      e ? originFromEvent(e) : undefined,
    );
    trackMetaAddToCart({
      productId: p.id,
      name: p.name,
      price: p.price,
      quantity: qty,
    });
    setJustAdded(true);
    if (goCheckout) {
      router.push('/checkout');
    } else {
      setCartOpen(true);
    }
  }

  const descParagraphs = (p.description ?? 'Premium sun-dried quality, carefully packed for your kitchen.')
    .split(/\n+/)
    .filter(Boolean);

  return (
    <div className="dried-foods-pdp mx-auto max-w-6xl px-[6vw] pb-32 pt-4 sm:pb-10">
      <button
        type="button"
        onClick={() => router.push('/products')}
        className="mb-4 inline-flex items-center gap-2 font-mono text-[0.8rem] text-[var(--dt-parchment-dim)] hover:text-[var(--dt-saffron-2)]"
      >
        ← Back to shop
      </button>

      <nav className="mb-6 hidden font-mono text-[0.72rem] text-[var(--dt-parchment-dim)] sm:block" aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="hover:text-[var(--dt-saffron-2)]">Home</Link></li>
          <li>/</li>
          <li><Link href="/products" className="hover:text-[var(--dt-saffron-2)]">Shop</Link></li>
          <li>/</li>
          <li><Link href={`/products?category=${p.category.slug}`} className="hover:text-[var(--dt-saffron-2)]">{p.category.name}</Link></li>
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        {/* Gallery */}
        <div>
          <div
            className="relative flex aspect-square max-h-[min(420px,70vh)] items-center justify-center overflow-hidden rounded-[14px] border border-[var(--dt-parchment)]/10 bg-[var(--dt-crate-2)]"
          >
            {images[activeImg] ? (
              <SafeImage
                src={images[activeImg]}
                alt={p.name}
                fill
                fit="contain"
                priority
                className="p-4 sm:p-6 transition duration-300 hover:scale-[1.03]"
              />
            ) : (
              <span className="text-5xl">🥜</span>
            )}
            {discount > 0 ? (
              <span className="absolute right-3 top-3 rounded-sm bg-[var(--dt-tamarind)] px-2 py-1 font-mono text-[0.72rem] font-bold text-[var(--dt-parchment)]">
                {discount}% OFF
              </span>
            ) : null}
          </div>
          {images.length > 1 ? (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {images.map((src, i) => (
                <button
                  key={src + i}
                  type="button"
                  onClick={() => setActiveImg(i)}
                  className={cn(
                    'relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 bg-[var(--dt-crate-3)] p-1',
                    i === activeImg ? 'border-[var(--dt-saffron)]' : 'border-transparent',
                  )}
                >
                  <SafeImage src={src} alt="" fill fit="contain" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Info */}
        <div>
          <div className="flex flex-wrap gap-2">
            {p.featured ? (
              <span className="rounded-sm bg-[var(--dt-saffron)] px-2 py-1 font-mono text-[0.65rem] font-bold uppercase text-[var(--dt-ink)]">
                Bestseller
              </span>
            ) : null}
            {low ? (
              <span className="rounded-sm bg-[var(--dt-danger)] px-2 py-1 font-mono text-[0.65rem] font-bold uppercase text-[var(--dt-parchment)]">
                Low stock
              </span>
            ) : null}
          </div>

          <p className="mt-3 font-mono text-[0.72rem] uppercase tracking-widest text-[var(--dt-pista)]">
            {p.category.name}
          </p>
          <h1 className="mt-2 font-display text-[clamp(1.75rem,4vw,2.25rem)] font-bold leading-tight text-[var(--dt-parchment)]">
            {p.name}
          </h1>

          <div className="mt-4 flex flex-wrap items-baseline gap-3">
            <span className="font-mono text-[1.9rem] font-extrabold text-[var(--dt-saffron-2)]">
              {formatInr(p.price)}
            </span>
            {p.compareAt != null && p.compareAt > p.price ? (
              <span className="font-mono text-lg text-[var(--dt-parchment-dim)] line-through">
                MRP {formatInr(p.compareAt)}
              </span>
            ) : null}
          </div>

          {store ? (
            <p className="mt-2 font-mono text-[0.78rem] text-[var(--dt-parchment-dim)]">
              Free shipping above {formatInr(store.freeShippingMin)} · Secure Razorpay checkout
            </p>
          ) : null}

          <p className="mt-2 font-mono text-[0.78rem] text-[var(--dt-tamarind-2)]">
            {out ? 'Out of stock' : low ? `Only ${p.stock} left in stock` : `${p.stock} in stock`}
          </p>

          {p.weight != null ? (
            <p className="mt-1 font-mono text-[0.8rem] text-[var(--dt-parchment-dim)]">
              Pack · {p.weight}{p.unit ?? 'g'}
            </p>
          ) : null}

          {variants.length > 0 ? (
            <div className="mt-5">
              <p className="font-mono text-[0.72rem] uppercase tracking-widest text-[var(--dt-parchment-dim)]">
                Choose pack size
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-md border border-[var(--dt-saffron-2)] bg-[var(--dt-saffron-2)] px-4 py-2.5 font-mono text-[0.82rem] font-semibold text-[var(--dt-ink)]">
                  {p.weight != null ? `${p.weight}${p.unit ?? 'g'}` : 'This pack'} · {formatInr(p.price)}
                </span>
                {variants.map((v) => (
                  <Link
                    key={v.id}
                    href={`/products/${v.slug}`}
                    className="rounded-md border border-[var(--dt-parchment)]/30 px-4 py-2.5 font-mono text-[0.82rem] font-semibold text-[var(--dt-parchment)] transition hover:border-[var(--dt-saffron-2)] hover:text-[var(--dt-saffron-2)]"
                  >
                    {v.weight != null ? `${v.weight}${v.unit ?? 'g'}` : v.name} · {formatInr(v.price)}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          <p className="mt-5 font-mono text-[0.72rem] uppercase tracking-widest text-[var(--dt-parchment-dim)]">
            Quantity
          </p>
          <div className="mt-2 flex items-center gap-4">
            <div className="flex items-center gap-3 rounded-md border border-[var(--dt-parchment)]/30 px-3 py-2">
              <button type="button" className="text-[var(--dt-parchment)]" onClick={() => setQty((n) => Math.max(1, n - 1))} aria-label="Decrease">
                <Minus size={16} />
              </button>
              <span className="min-w-[2ch] text-center font-mono font-bold">{qty}</span>
              <button type="button" className="text-[var(--dt-parchment)]" onClick={() => setQty((n) => Math.min(p.stock || 99, n + 1))} aria-label="Increase">
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={out}
              onClick={(e) => addToCart(e, false)}
              className={cn(
                'flex-1 rounded-md border-2 border-[var(--dt-saffron)] py-3.5 text-[0.92rem] font-bold transition',
                justAdded
                  ? 'bg-[var(--dt-pista)] text-[var(--dt-ink)] border-[var(--dt-pista)]'
                  : 'text-[var(--dt-saffron-2)] hover:bg-[var(--dt-saffron)] hover:text-[var(--dt-ink)]',
                out && 'opacity-40',
              )}
            >
              {out ? 'Out of stock' : justAdded ? 'Added to Bill ✓' : 'Add to Bill'}
            </button>
            <button
              type="button"
              disabled={out}
              onClick={(e) => addToCart(e, true)}
              className="flex-1 rounded-md bg-[var(--dt-tamarind)] py-3.5 text-[0.92rem] font-bold text-[var(--dt-parchment)] transition hover:bg-[var(--dt-tamarind-2)] disabled:opacity-40"
            >
              Buy Now
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-3 border-t border-dashed border-[var(--dt-parchment)]/20 pt-4 font-mono text-[0.72rem] text-[var(--dt-parchment-dim)]">
            <span>✓ Lab-tested</span>
            <span>✓ Reseal pouch</span>
            <span>✓ COD available</span>
            <Link href="/returns" className="text-[var(--dt-saffron-2)] hover:underline">Returns policy</Link>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-10 border-b border-[var(--dt-parchment)]/15 px-0">
        <div className="flex gap-6">
          {(['desc', 'why'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn(
                'pb-3 text-[0.88rem] font-semibold capitalize transition border-b-2 -mb-px',
                tab === t
                  ? 'border-[var(--dt-saffron-2)] text-[var(--dt-saffron-2)]'
                  : 'border-transparent text-[var(--dt-parchment-dim)] hover:text-[var(--dt-parchment)]',
              )}
            >
              {t === 'desc' ? 'Description' : "Why it's good"}
            </button>
          ))}
        </div>
      </div>

      {tab === 'desc' ? (
        <div className="max-w-3xl py-6 text-[0.92rem] leading-relaxed text-[var(--dt-parchment-dim)]">
          {descParagraphs.map((para) => (
            <p key={para.slice(0, 32)} className="mb-3">{para}</p>
          ))}
          {p.seoKeywords?.length ? (
            <ul className="mt-4 flex flex-wrap gap-2">
              {p.seoKeywords.slice(0, 8).map((k) => (
                <li key={k} className="rounded-full border border-[var(--dt-parchment)]/20 px-3 py-1 font-mono text-[0.68rem] text-[var(--dt-parchment-dim)]">
                  {k}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <ul className="max-w-3xl py-6 text-[0.92rem] leading-relaxed text-[var(--dt-parchment-dim)] space-y-2">
          <li className="before:mr-2 before:text-[var(--dt-pista)] before:content-['✓']">Sun-dried naturally — deeper flavour, no shortcuts</li>
          <li className="before:mr-2 before:text-[var(--dt-pista)] before:content-['✓']">Packed within days of processing in reseal pouches</li>
          <li className="before:mr-2 before:text-[var(--dt-pista)] before:content-['✓']">Ideal for everyday Indian cooking & snacking</li>
          <li className="before:mr-2 before:text-[var(--dt-pista)] before:content-['✓']">Pan-India delivery with COD option</li>
        </ul>
      )}

      {related.length > 0 ? (
        <section className="mt-10 border-t border-[var(--dt-parchment)]/10 pt-10">
          <h2 className="font-display text-[1.6rem] font-bold text-[var(--dt-parchment)]">
            You may also <span className="italic font-normal text-[var(--dt-saffron-2)]">like</span>
          </h2>
          <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-5">
            {related.map((r) => <DriedFoodsProductCard key={r.id} product={r} />)}
          </div>
        </section>
      ) : null}

      {/* Mobile sticky */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-[var(--dt-parchment)]/15 bg-[var(--dt-crate-2)] px-[6vw] py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.35)] md:hidden">
        <div className="font-mono text-[0.78rem]">
          <b className="block text-[1rem] text-[var(--dt-saffron-2)]">{formatInr(p.price)}</b>
          {out ? 'Out of stock' : `${p.stock} left`}
        </div>
        <div className="flex flex-1 max-w-[280px] gap-2">
          <button
            type="button"
            disabled={out}
            onClick={(e) => addToCart(e, false)}
            className="flex-1 rounded-md bg-[var(--dt-saffron)] py-3 text-[0.82rem] font-bold text-[var(--dt-ink)] disabled:opacity-40"
          >
            Add to Bill
          </button>
          <button
            type="button"
            disabled={out}
            onClick={(e) => addToCart(e, true)}
            className="flex-1 rounded-md bg-[var(--dt-tamarind)] py-3 text-[0.82rem] font-bold text-[var(--dt-parchment)] disabled:opacity-40"
          >
            Buy Now
          </button>
        </div>
      </div>
    </div>
  );
}
