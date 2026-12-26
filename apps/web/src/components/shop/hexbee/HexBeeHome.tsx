'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { storeApi } from '@/lib/api/store';
import { formatInr } from '@/lib/utils';
import { BeeJourney, BeeStop } from './bee/bee-journey';
import { HexBeeAppLayout, useHexBeeShop } from './HexBeeAppLayout';
import { HexBeeProductGrid, type HexBeeFilter } from './HexBeeProductGrid';
import { Price } from './Price';
import { ProductImage } from './ProductImage';
import { Icon } from './icons';
import { HEXBEE_COUPON } from './hexbee-constants';
import { mapStoreProductToHexBee, type HexBeeCatalogProduct } from './map-product';

const AISLES = [
  { kind: 'honey', name: 'Honey', href: '/products?category=honey', slug: 'wild-forest-honey-500g' },
  { kind: 'ghee', name: 'Ghee', href: '/products?category=ghee', slug: 'bilona-cow-ghee-500ml' },
  { kind: 'oil', name: 'Cold-pressed oils', href: '/products?category=cold-pressed-oils', slug: 'groundnut-cold-pressed-oil-1l' },
] as const;

export function HexBeeHome() {
  return (
    <HexBeeAppLayout subpage={false}>
      <HomeBody />
    </HexBeeAppLayout>
  );
}

function HomeBody() {
  const [filter, setFilter] = useState<HexBeeFilter>('all');
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: catalog, isLoading } = useQuery({
    queryKey: ['products', 'hexbee-home'],
    queryFn: () => storeApi.products({ limit: 40 }),
  });
  const products = useMemo(() => (catalog?.products ?? []).map(mapStoreProductToHexBee), [catalog]);
  const honeys = products.filter((p) => p.cat === 'honey').slice(0, 2);
  const hero = honeys.find((p) => p.slug === 'wild-forest-honey-500g') ?? honeys[0] ?? products[0];
  const freeAbove = Number(store?.freeShippingMin ?? 0);
  const prepaid = Number(store?.prepaidDiscount ?? 0);

  return (
    <>
      <div className="hb-journey">
        <BeeJourney />

        <section className="hb-hero">
          <i className="hb-comb is-a" aria-hidden />
          <i className="hb-comb is-b" aria-hidden />
          <div className="hb-wrap hb-hero-grid">
            <div className="hb-hero-copy">
              <h1>Honey the forest made.</h1>
              <p className="hb-hero-sub">Lightly filtered. No sugar syrup.</p>
              <HeroBuy product={hero} />
            </div>
            <div className="hb-hero-art">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/hexbee/hero-jar.webp" alt="Jar of HexBee Wild Forest Honey with a honey dipper" width={800} height={1000} fetchPriority="high" className="hb-hero-jar" />
              <BeeStop mode="hover" face="left" still="always" />
            </div>
          </div>
        </section>

        <section className="hb-aisles hb-wrap" aria-label="Shop by kind">
          {AISLES.map((a) => (
            <Link key={a.kind} href={a.href} className={`hb-aisle is-${a.kind}`}>
              <ProductImage slug={a.slug} kind={a.kind} alt="" />
              <span>
                {a.name}
                <Icon name="arrow" size={24} />
              </span>
            </Link>
          ))}
        </section>

        <section className="hb-meadow">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/hexbee/meadow.webp" alt="" loading="lazy" decoding="async" className="hb-meadow-bg" />
          <div className="hb-wrap hb-meadow-copy">
            <h2>It starts with a flower.</h2>
            <p>Bees visit many wild flowers for one jar. That is what multi-floral means.</p>
          </div>
          <div className="hb-flower">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/hexbee/flower.webp" alt="" width={760} height={760} loading="lazy" decoding="async" />
            <BeeStop mode="land" face="left" still="reduced" />
          </div>
        </section>

        <section className="hb-jars">
          <div className="hb-wrap">
            <h2>And ends in your jar.</h2>
            <div className="hb-jar-row">
              {honeys.map((p, i) => (
                <JarCard key={p.id} product={p} bee={i === 0} />
              ))}
              {!honeys.length && isLoading ? <div className="hb-jar is-wait" /> : null}
            </div>
          </div>
        </section>
      </div>

      <section className="hb-shelf hb-wrap" id="products">
        <h2>The full shelf</h2>
        <HexBeeProductGrid products={products} filter={filter} onFilter={setFilter} loading={isLoading} />
      </section>

      <section className="hb-offer" id="offer">
        <div className="hb-wrap hb-offer-row">
          <div>
            <h2>{HEXBEE_COUPON.percent}% off with a code</h2>
            <p>
              On orders above {formatInr(HEXBEE_COUPON.min)}, up to {formatInr(HEXBEE_COUPON.max)} off.
            </p>
          </div>
          <button
            type="button"
            className="hb-code"
            onClick={() => {
              void navigator.clipboard?.writeText(HEXBEE_COUPON.code).then(
                () => toast.message(`${HEXBEE_COUPON.code} copied`),
                () => toast.message(`Use code ${HEXBEE_COUPON.code} at checkout`),
              );
            }}
          >
            <b>{HEXBEE_COUPON.code}</b>
            <span>Tap to copy</span>
          </button>
        </div>
        <ul className="hb-wrap hb-facts">
          {freeAbove > 0 ? <li>Free delivery above {formatInr(freeAbove)}</li> : null}
          {prepaid > 0 ? <li>{formatInr(prepaid)} off when you pay online</li> : null}
          {store?.codEnabled ? <li>Cash on delivery available</li> : null}
          <li>
            <Link href="/track">Track your order any time</Link>
          </li>
        </ul>
      </section>
    </>
  );
}

function HeroBuy({ product }: { product?: HexBeeCatalogProduct }) {
  const { addProduct } = useHexBeeShop();
  return (
    <div className="hb-hero-buy">
      <button
        type="button"
        className="hb-btn"
        disabled={!product || product.stock <= 0}
        onClick={(e) => product && addProduct(product, 1, e.currentTarget)}
      >
        {product && product.stock <= 0 ? 'Out of stock' : 'Add to cart'}
      </button>
      <p className="hb-hero-price">
        {product ? (
          <>
            <Link href={`/products/${product.slug}`}>
              {product.name}, <span className="hb-nowrap">{product.sizeLabel}</span>
            </Link>
            <Price product={product} />
          </>
        ) : (
          <span className="hb-wait" />
        )}
      </p>
    </div>
  );
}

function JarCard({ product: p, bee }: { product: HexBeeCatalogProduct; bee: boolean }) {
  const { addProduct } = useHexBeeShop();
  return (
    <article className="hb-jar">
      <Link href={`/products/${p.slug}`} className="hb-jar-pic">
        <ProductImage src={p.image} slug={p.slug} kind={p.cat} alt={p.name} />
        {bee ? <BeeStop mode="land" face="right" still="reduced" /> : null}
      </Link>
      <div className="hb-jar-info">
        <h3>
          <Link href={`/products/${p.slug}`}>{p.name}</Link>
        </h3>
        <p>{p.sizeLabel}</p>
        <Price product={p} />
        <button type="button" className="hb-btn is-small" disabled={p.stock <= 0} onClick={(e) => addProduct(p, 1, e.currentTarget)}>
          {p.stock <= 0 ? 'Out of stock' : 'Add to cart'}
        </button>
      </div>
    </article>
  );
}
