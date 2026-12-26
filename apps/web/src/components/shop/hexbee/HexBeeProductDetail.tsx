'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import type { StoreProduct } from '@/lib/api/types';
import { trackMetaViewContent } from '@/lib/meta-pixel-events';
import { formatInr } from '@/lib/utils';
import { embedUrlForVideo, shopMediaUrl } from '@/lib/video';
import { ProductReviews } from '@/components/shop/product-reviews';
import { HexBeeAppLayout, useHexBeeShop } from './HexBeeAppLayout';
import { HexBeeProductCard, Stepper } from './HexBeeProductGrid';
import { Price } from './Price';
import { ProductImage } from './ProductImage';
import { mapStoreProductToHexBee } from './map-product';

type Props = { product: StoreProduct; variants?: StoreProduct[]; related: StoreProduct[] };

export function HexBeeProductDetail(props: Props) {
  return (
    <HexBeeAppLayout>
      <Detail {...props} />
    </HexBeeAppLayout>
  );
}

function Detail({ product: raw, variants = [], related }: Props) {
  const { addProduct, openCheckout, openPin, pinLabel } = useHexBeeShop();
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const p = useMemo(() => mapStoreProductToHexBee(raw), [raw]);
  const more = useMemo(() => related.map(mapStoreProductToHexBee).slice(0, 4), [related]);
  const photos = useMemo(() => [p.image, ...(raw.images ?? []).filter((u) => u && u !== raw.image).map(shopMediaUrl)], [p.image, raw]);
  const video = raw.video ? embedUrlForVideo(raw.video) : null;
  const [shot, setShot] = useState(0);
  const [qty, setQty] = useState(1);
  const freeAbove = Number(store?.freeShippingMin ?? 0);
  const fee = Number(store?.shippingFee ?? 0);
  const prepaid = Number(store?.prepaidDiscount ?? 0);
  const out = p.stock <= 0;

  useEffect(() => {
    setQty(1);
    setShot(0);
    trackMetaViewContent({ id: p.id, name: p.name, price: p.price });
  }, [p.id, p.name, p.price]);

  const buttons = (
    <>
      <button type="button" className="hb-btn is-line" disabled={out} onClick={(e) => addProduct(p, qty, e.currentTarget)}>
        {out ? 'Out of stock' : 'Add to cart'}
      </button>
      <button type="button" className="hb-btn" disabled={out} onClick={() => addProduct(p, qty, null) && openCheckout()}>
        Buy now
      </button>
    </>
  );

  return (
    <>
      <section className="hb-wrap hb-pdp">
        <div className={`hb-pdp-media is-${p.cat}`}>
          {shot === photos.length && video ? (
            video.kind === 'file' ? (
              <video src={video.src} controls muted autoPlay playsInline />
            ) : (
              <iframe src={`${video.src}?autoplay=1&mute=1`} title={`${p.name} video`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            )
          ) : (
            <ProductImage src={photos[shot]} slug={p.slug} kind={p.cat} alt={p.name} eager />
          )}
          {photos.length > 1 || video ? (
            <div className="hb-thumbs">
              {photos.map((src, i) => (
                <button key={src} type="button" aria-label={`Photo ${i + 1}`} aria-pressed={shot === i} onClick={() => setShot(i)}>
                  <ProductImage src={src} slug={p.slug} kind={p.cat} alt="" />
                </button>
              ))}
              {video ? (
                <button type="button" aria-pressed={shot === photos.length} onClick={() => setShot(photos.length)}>
                  Video
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="hb-pdp-info">
          <nav aria-label="Breadcrumb">
            <Link href="/products">Shop</Link> <span aria-hidden>/</span> <Link href={`/products?category=${raw.category.slug}`}>{raw.category.name}</Link>
          </nav>
          <h1>{p.name}</h1>
          <p className="hb-pdp-size">{p.sizeLabel}</p>
          <Price product={p} />
          {p.desc ? <p className="hb-pdp-desc">{p.desc}</p> : null}

          {variants.length ? (
            <div className="hb-variants">
              {variants.map((v) => {
                const m = mapStoreProductToHexBee(v);
                return (
                  <Link key={v.id} href={`/products/${v.slug}`} aria-current={v.id === p.id ? 'true' : undefined}>
                    {m.sizeLabel || m.name}
                    <b>{formatInr(m.price)}</b>
                  </Link>
                );
              })}
            </div>
          ) : null}

          <div className="hb-pdp-qty">
            <span>Quantity</span>
            <Stepper qty={qty} min={1} max={Math.max(1, Math.min(20, p.stock))} onChange={setQty} label={p.name} />
          </div>
          <div className="hb-pdp-buy">{buttons}</div>

          <dl className="hb-pdp-facts">
            <div>
              <dt>Delivery</dt>
              <dd>
                {freeAbove > 0 ? `Free above ${formatInr(freeAbove)}. ` : ''}
                {fee > 0 ? `Below that, from ${formatInr(fee)}.` : ''}{' '}
                <button type="button" onClick={openPin}>
                  {pinLabel || 'Add your pincode'}
                </button>
              </dd>
            </div>
            <div>
              <dt>Payment</dt>
              <dd>
                UPI and cards{store?.codEnabled ? ', or cash on delivery' : ''}.{prepaid > 0 ? ` Pay online and get ${formatInr(prepaid)} off.` : ''}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="hb-wrap">
        <ProductReviews productSlug={p.slug} realOnly />
      </div>

      {more.length ? (
        <section className="hb-wrap hb-shelf">
          <h2>More from the shelf</h2>
          <div className="hb-grid">
            {more.map((m) => (
              <HexBeeProductCard key={m.id} product={m} />
            ))}
          </div>
        </section>
      ) : null}

      <div className="hb-buybar">{buttons}</div>
    </>
  );
}
