'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Check, Play, Plus, ShoppingBag } from 'lucide-react';
import { ProductCard } from '@/components/shop/product-card';
import { AmrAgroProductDetail } from '@/components/shop/amr-agro-product-detail';
import { DriedFoodsProductDetail } from '@/components/shop/dried-foods-product-detail';
import { HexBeeProductDetail } from '@/components/shop/hexbee/HexBeeProductDetail';
import { CustomOrderPanel, customOrderEnabledForProduct } from '@/components/shop/custom-order-panel';
import { parseCustomOrderConfig } from '@/lib/custom-order-config';
import { SafeImage } from '@/components/ui/safe-image';
import { useCart, originFromEvent } from '@/store/cart';
import { formatInr, cn, discountPercent } from '@/lib/utils';
import { planeForSlug } from '@/lib/category-planes';
import { embedUrlForVideo, shopMediaUrl } from '@/lib/video';
import { themeIdForStore, themeSkinForStore } from '@/lib/store-theme';
import { BloomProductDetail } from '@/components/shop/bloom/bloom-product-detail';
import { storeApi } from '@/lib/api/store';
import { trackMetaAddToCart, trackMetaViewContent } from '@/lib/meta-pixel-events';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ProductShippingLine, ShopTrustBadges } from '@/components/shop/trust-badges';
import { ProductReviews } from '@/components/shop/product-reviews';
import type { StoreProduct } from '@/lib/api/types';

export function ProductDetailClient({
  product,
  variants = [],
  related,
}: {
  product: StoreProduct;
  variants?: StoreProduct[];
  related: StoreProduct[];
}) {
  const add = useCart((s) => s.add);
  const [justAdded, setJustAdded] = useState(false);
  const [activeImg, setActiveImg] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [customization, setCustomization] = useState<string | undefined>();
  const [customExtraPrice, setCustomExtraPrice] = useState(0);

  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const theme = themeIdForStore(store);
  if (theme === 'farm-mill') {
    return (
      <AmrAgroProductDetail product={product} variants={variants} related={related} />
    );
  }
  if (theme === 'hexbee') {
    return <HexBeeProductDetail product={product} variants={variants} related={related} />;
  }
  if (theme === 'dried-foods') {
    return (
      <DriedFoodsProductDetail
        product={product}
        variants={variants}
        related={related}
      />
    );
  }

  if (themeSkinForStore(store) === 'bloom-craft') {
    return <BloomProductDetail product={product} related={related} />;
  }

  const isDecor = theme === 'home-decor';
  const customConfig = parseCustomOrderConfig(store?.customOrderConfig);
  const p = product;
  const orderKind = customOrderEnabledForProduct(customConfig, p);
  const images = [p.image, ...(p.images ?? [])]
    .filter(Boolean)
    .map((u) => shopMediaUrl(u as string)) as string[];
  const imagesKey = images.join('|');
  const videoEmbed = p.video ? embedUrlForVideo(p.video) : null;
  const plane = planeForSlug(p.category.slug);
  const keywords = p.seoKeywords?.length ? p.seoKeywords : p.tags;

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 2800);
    return () => clearTimeout(t);
  }, [justAdded]);

  useEffect(() => {
    setZoomed(false);
  }, [activeImg, showVideo]);

  // Prefetch neighbouring gallery images for snappier switches
  useEffect(() => {
    if (typeof window === 'undefined' || !imagesKey) return;
    const list = imagesKey.split('|').filter(Boolean);
    const nearby = [activeImg - 1, activeImg + 1]
      .filter((i) => i >= 0 && i < list.length)
      .map((i) => list[i]);
    nearby.forEach((url) => {
      const img = new window.Image();
      img.src = url;
    });
  }, [activeImg, imagesKey]);

  useEffect(() => {
    trackMetaViewContent({ id: p.id, name: p.name, price: p.price });
  }, [p.id, p.name, p.price]);

  function addToBag(e: React.MouseEvent) {
    if (justAdded || p.stock <= 0) return;
    if (orderKind && !customization?.trim()) {
      toast.error(
        orderKind === 'bouquet'
          ? 'Pick flowers and tap “Make bouquet” first'
          : orderKind === 'photo-upload'
            ? 'Upload your photo and tap “Save photo & continue” first'
            : 'Fill custom details and save first',
      );
      return;
    }
    add(
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price + customExtraPrice,
        image: p.image,
        stock: p.stock,
        customization,
      },
      1,
      originFromEvent(e),
    );
    trackMetaAddToCart({
      productId: p.id,
      name: p.name,
      price: p.price + customExtraPrice,
      quantity: 1,
    });
    setJustAdded(true);
  }

  const addButton = (mobileSticky = false) => (
    <motion.button
      type="button"
      disabled={p.stock <= 0}
      onClick={addToBag}
      animate={justAdded ? { scale: [1, 1.03, 1] } : { scale: 1 }}
      className={cn(
        'flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-40',
        !mobileSticky && 'mt-8 sm:w-auto sm:px-12',
        justAdded
          ? 'bg-sun text-forest-deep shadow-lg shadow-sun/30'
          : 'bg-forest text-sand shadow-lg shadow-forest/25',
      )}
    >
      {justAdded ? (
        <>
          <motion.span
            initial={{ scale: 0, rotate: -40 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
          >
            <Check size={18} strokeWidth={2.75} />
          </motion.span>
          {isDecor ? 'Added to bag' : 'Sun-dried & bagged'}
        </>
      ) : (
        <>
          <Plus size={18} strokeWidth={2.5} />
          Add to bag · {formatInr(p.price + customExtraPrice)}
          <ShoppingBag size={16} className="opacity-70" />
        </>
      )}
    </motion.button>
  );

  return (
    <div
      className={cn(
        'mx-auto max-w-6xl px-4 sm:px-6',
        isDecor
          ? 'nish-shop-shell pb-28 pt-[5rem] sm:pb-12 sm:pt-[5.5rem]'
          : 'py-6 pb-mobile-cta sm:py-10',
      )}
    >
      <nav className="mb-4 hidden text-xs text-muted sm:mb-6 sm:block" aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-forest">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href="/products" className="hover:text-forest">
              Shop
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link
              href={`/products?category=${p.category.slug}`}
              className="hover:text-forest"
            >
              {p.category.name}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="font-medium text-forest">{p.name}</li>
        </ol>
      </nav>

      <div className="grid gap-6 lg:grid-cols-2 lg:gap-14">
        <div>
          <motion.div
            initial={false}
            className={cn(
              'relative overflow-hidden rounded-3xl bg-[#F2EEE8] ring-1 ring-forest/10 sm:rounded-4xl',
              isDecor
                ? 'flex min-h-[260px] items-center justify-center'
                : 'aspect-square bg-meadow-deep',
              !showVideo && images[activeImg] && 'cursor-zoom-in',
              zoomed && 'cursor-zoom-out',
            )}
            onClick={() => {
              if (showVideo || !images[activeImg]) return;
              setZoomed((z) => !z);
            }}
          >
            {showVideo && videoEmbed ? (
              videoEmbed.kind === 'file' ? (
                <video
                  key={videoEmbed.src}
                  src={videoEmbed.src}
                  controls
                  autoPlay
                  muted
                  playsInline
                  preload="metadata"
                  className="absolute inset-0 h-full w-full bg-black object-contain"
                  onClick={(e) => e.stopPropagation()}
                  onLoadedData={(e) => {
                    const el = e.currentTarget;
                    el.muted = true;
                    void el.play().catch(() => {
                      /* user can tap controls */
                    });
                  }}
                />
              ) : (
                <iframe
                  src={`${videoEmbed.src}?autoplay=1&mute=1`}
                  title={`${p.name} video`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="absolute inset-0 h-full w-full border-0"
                  onClick={(e) => e.stopPropagation()}
                />
              )
            ) : images[activeImg] ? (
              <SafeImage
                key={images[activeImg]}
                src={images[activeImg]}
                alt={p.name}
                fill={!isDecor}
                fit="contain"
                priority
                zoom={!zoomed && !showVideo}
                className={cn(
                  isDecor &&
                    'max-h-[min(78dvh,760px)] w-full object-contain',
                  zoomed && 'scale-150! transition-transform duration-300 ease-out',
                )}
              />
            ) : null}

            {showVideo && videoEmbed ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowVideo(false);
                }}
                className="absolute right-3 top-3 z-20 rounded-full bg-black/70 px-3 py-1.5 text-xs font-medium text-white"
              >
                Photos
              </button>
            ) : null}

            {images.length > 1 && !showVideo ? (
              <p className="absolute bottom-3 left-3 z-20 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white">
                {images.length} photos · tap to zoom
              </p>
            ) : null}
          </motion.div>

          {(images.length > 0 || videoEmbed) && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden">
              {images.map((src, i) => (
                <button
                  key={src + i}
                  type="button"
                  onClick={() => {
                    setShowVideo(false);
                    setActiveImg(i);
                    setZoomed(false);
                  }}
                  className={cn(
                    'relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-meadow-deep ring-2',
                    !showVideo && i === activeImg ? 'ring-forest' : 'ring-transparent',
                  )}
                >
                  <SafeImage src={src} alt="" fill priority={i === activeImg} />
                </button>
              ))}
              {videoEmbed ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowVideo(true);
                    setZoomed(false);
                  }}
                  className={cn(
                    'relative flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-xl bg-[#1a1512] text-white ring-2',
                    showVideo ? 'ring-[#8b7355]' : 'ring-transparent',
                  )}
                  aria-label="Play product video"
                >
                  <Play size={18} fill="currentColor" />
                  <span className="text-3xs font-semibold uppercase tracking-wide">
                    Video
                  </span>
                </button>
              ) : null}
            </div>
          )}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
        >
          <Link
            href={`/products?category=${p.category.slug}`}
            className="text-xs font-semibold uppercase tracking-caps text-leaf"
          >
            {plane?.title ?? p.category.name}
          </Link>
          <h1 className="mt-2 font-display text-3xl text-forest sm:mt-3 sm:text-5xl">{p.name}</h1>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 sm:mt-5">
            <span className="text-2xl font-semibold tabular-nums text-forest sm:text-3xl">
              {formatInr(p.price)}
            </span>
            {p.compareAt != null && p.compareAt > p.price && (
              <>
                <span className="text-lg text-muted line-through tabular-nums sm:text-xl">
                  MRP {formatInr(p.compareAt)}
                </span>
                <span className="rounded-md bg-danger/10 px-2 py-0.5 text-sm font-bold text-danger">
                  {discountPercent(p.price, p.compareAt)}% OFF
                </span>
              </>
            )}
          </div>

          <ProductShippingLine
            freeShippingMin={store?.freeShippingMin}
            shippingFee={store?.shippingFee}
            className="mt-4"
          />

          {isDecor && store?.codEnabled && (store?.prepaidDiscount ?? 50) > 0 && (
            <p className="mt-3 rounded-xl bg-forest/5 px-3 py-2.5 text-[13px] font-semibold text-forest ring-1 ring-forest/10">
              Pay online & save {formatInr(store.prepaidDiscount ?? 50)} · COD: prepay delivery
              charge (or 5% of order if free delivery) via Razorpay, then pay balance on delivery
              (+{formatInr(store.codHandlingCharge ?? 50)} handling on COD)
            </p>
          )}

          {isDecor && (
            <p className="mt-2 text-sm text-muted">
              Trusted by craft & home décor buyers · prices include GST where applicable
            </p>
          )}

          <ShopTrustBadges codEnabled={store?.codEnabled} className="mt-4" compact />

          <p className="mt-3 text-[12px] text-muted">
            <Link href="/returns" className="font-semibold text-leaf underline-offset-2 hover:underline">
              Easy returns & refund policy
            </Link>
            — we stand behind every handmade piece.
          </p>

          {(p.lengthCm || p.widthCm || p.heightCm) && isDecor && (
            <ul className="mt-4 space-y-1 text-sm text-muted">
              {p.lengthCm != null && (
                <li>· Size: {p.lengthCm} × {p.widthCm ?? '—'} × {p.heightCm ?? '—'} cm (approx.)</li>
              )}
              {p.weight != null && (
                <li>· Weight: {p.weight}{p.unit ?? 'g'}</li>
              )}
            </ul>
          )}

          {p.weight != null && !isDecor && (
            <p className="mt-2 text-sm text-muted">
              Pack · {p.weight}
              {p.unit ?? 'g'}
            </p>
          )}

          {variants.length > 0 && (
            <div className="mt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Other packs
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-full bg-forest px-3 py-1.5 text-xs font-semibold text-sand">
                  {p.weight != null ? `${p.weight}${p.unit ?? 'g'}` : 'This pack'} ·{' '}
                  {formatInr(p.price)}
                </span>
                {variants.map((v) => (
                  <Link
                    key={v.id}
                    href={`/products/${v.slug}`}
                    className="rounded-full border border-forest/20 bg-white px-3 py-1.5 text-xs font-medium text-forest hover:border-forest"
                  >
                    {v.weight != null ? `${v.weight}${v.unit ?? 'g'}` : v.name} ·{' '}
                    {formatInr(v.price)}
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 space-y-3 text-[15px] leading-relaxed text-ink/80 sm:mt-6">
            {(p.description ?? 'Premium quality dried food, carefully sourced.')
              .split(/\n+/)
              .filter(Boolean)
              .map((para) => (
                <p key={para.slice(0, 24)}>{para}</p>
              ))}
          </div>

          {keywords && keywords.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {keywords.map((k) => (
                <li
                  key={k}
                  className="rounded-full bg-meadow px-3 py-1 text-xs font-medium text-forest"
                >
                  {k}
                </li>
              ))}
            </ul>
          )}

          <p className="mt-4 text-sm font-medium text-forest-soft">
            {p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}
          </p>

          {orderKind ? (
            <CustomOrderPanel
              product={p}
              store={store}
              disabled={p.stock <= 0}
              onConfirm={({ text, extraPrice }) => {
                setCustomization(text);
                setCustomExtraPrice(extraPrice);
              }}
            />
          ) : null}

          <div className="hidden sm:block">{addButton(false)}</div>

          <section className="mt-8 border-t border-forest/10 pt-6 sm:mt-10 sm:pt-8">
            <h2 className="font-display text-xl text-forest">Why customers choose this</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink/75">
              {isDecor ? (
                <>
                  <li>· Handcrafted piece for modern Indian homes</li>
                  <li>· Carefully packed for gifting and display</li>
                  <li>· Made to last as pooja and home décor</li>
                  <li>· Easy returns — contact us if anything is not right</li>
                </>
              ) : (
                <>
                  <li>· Sun-dried naturally for deeper flavour</li>
                  <li>· Carefully packed for freshness</li>
                  <li>· Ideal for everyday Indian cooking</li>
                </>
              )}
            </ul>
          </section>

          {isDecor && <ProductReviews productSlug={p.slug} className="mt-6" />}
        </motion.div>
      </div>

      {related.length > 0 && (
        <section className="mt-14 sm:mt-20">
          <h2 className="font-display text-2xl text-forest sm:text-3xl">You may also like</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-5">
            {related.map((r, i) => (
              <ProductCard key={r.id} product={r} index={i} />
            ))}
          </div>
        </section>
      )}

      <div className="mobile-sticky-cta md:hidden">{addButton(true)}</div>
    </div>
  );
}
