'use client';

import Link from 'next/link';
import { cartLineKey, useCart } from '@/store/cart';
import { useHexBeeShop } from './HexBeeAppLayout';
import { Icon } from './icons';
import { Price } from './Price';
import { ProductImage } from './ProductImage';
import type { HexBeeCatalogProduct } from './map-product';

export type HexBeeFilter = 'all' | 'honey' | 'ghee' | 'oil';

const CHIPS: Array<[HexBeeFilter, string]> = [
  ['all', 'All'],
  ['honey', 'Honey'],
  ['ghee', 'Ghee'],
  ['oil', 'Oils'],
];

type Props = {
  products: HexBeeCatalogProduct[];
  filter: HexBeeFilter;
  onFilter: (f: HexBeeFilter) => void;
  loading?: boolean;
  query?: string;
};

export function HexBeeProductGrid({ products, filter, onFilter, loading, query = '' }: Props) {
  const shown = products.filter((p) => filter === 'all' || p.cat === filter);
  return (
    <>
      <div className="hb-chips" role="group" aria-label="Show">
        {CHIPS.map(([f, label]) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => onFilter(f)}>
            {label}
          </button>
        ))}
      </div>
      <div className="hb-grid">
        {shown.map((p) => (
          <HexBeeProductCard key={p.id} product={p} />
        ))}
        {loading && !shown.length ? Array.from({ length: 4 }, (_, i) => <div key={i} className="hb-card is-wait" />) : null}
      </div>
      {!loading && !shown.length ? (
        <p className="hb-none">{query ? `Nothing matches “${query}”. Try honey, ghee or oil.` : 'Nothing here right now.'}</p>
      ) : null}
    </>
  );
}

export function HexBeeProductCard({ product: p }: { product: HexBeeCatalogProduct }) {
  const { addProduct } = useHexBeeShop();
  const key = cartLineKey({ productId: p.id });
  const qty = useCart((s) => s.items.find((it) => cartLineKey(it) === key)?.quantity ?? 0);
  return (
    <article className={`hb-card is-${p.cat}`}>
      <Link href={`/products/${p.slug}`} className="hb-card-pic" tabIndex={-1} aria-hidden>
        <ProductImage src={p.image} slug={p.slug} kind={p.cat} alt="" />
      </Link>
      <div className="hb-card-body">
        <h3>
          <Link href={`/products/${p.slug}`}>{p.name}</Link>
        </h3>
        <p>{p.sizeLabel}</p>
        <Price product={p} />
        {qty > 0 ? (
          <Stepper qty={qty} max={p.stock} onChange={(n) => useCart.getState().setQty(key, n)} label={p.name} />
        ) : (
          <button type="button" className="hb-add" disabled={p.stock <= 0} onClick={(e) => addProduct(p, 1, e.currentTarget)}>
            {p.stock <= 0 ? 'Out of stock' : 'Add'}
          </button>
        )}
      </div>
    </article>
  );
}

export function Stepper({ qty, max, min = 0, onChange, label }: { qty: number; max: number; min?: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="hb-step">
      <button type="button" aria-label={`One less ${label}`} disabled={qty <= min} onClick={() => onChange(qty - 1)}>
        <Icon name="minus" size={18} />
      </button>
      <b aria-live="polite">{qty}</b>
      <button type="button" aria-label={`One more ${label}`} disabled={qty >= max} onClick={() => onChange(qty + 1)}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}
