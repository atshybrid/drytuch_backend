'use client';

import { ProductImage } from './ProductImage';
import type { HexBeeCatalogProduct } from './map-product';
import { formatInr } from '@/lib/utils';
import { cartLineKey, useCart } from '@/store/cart';

type Filter = 'all' | 'honey' | 'ghee' | 'oil';

type Props = {
  products: HexBeeCatalogProduct[];
  filter: Filter;
  query: string;
  onFilter: (f: Filter) => void;
  onOpenPdp: (id: string) => void;
  onAdd: (p: HexBeeCatalogProduct, el: HTMLElement | null) => void;
};

function discountPct(price: number, compareAt: number | null) {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round((1 - price / compareAt) * 100);
}

export function HexBeeProductGrid({
  products,
  filter,
  query,
  onFilter,
  onOpenPdp,
  onAdd,
}: Props) {
  const items = useCart((s) => s.items);

  const visible = products.filter((p) => {
    if (filter !== 'all' && p.cat !== filter) return false;
    if (query && !p.name.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  return (
    <section id="products">
      <div className="wrap">
        <div className="sec-head" data-reveal>
          <small>Bestsellers</small>
          <h2>Loved in 12,000+ kitchens</h2>
        </div>
        <div className="filters">
          {(
            [
              ['all', 'All'],
              ['honey', '🍯 Honey'],
              ['ghee', '🧈 Ghee'],
              ['oil', '🫒 Oils'],
            ] as const
          ).map(([f, label]) => (
            <button
              key={f}
              type="button"
              className={`chip${filter === f ? ' active' : ''}`}
              onClick={() => onFilter(f)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid" id="grid">
          {visible.map((p, i) => {
            const qty =
              items.find((it) => it.productId === p.id)?.quantity ?? 0;
            const off = discountPct(p.price, p.compareAt);
            return (
              <div
                key={p.id}
                className="card"
                data-cat={p.cat}
                data-id={p.id}
                data-name={p.name.toLowerCase()}
                data-reveal
                style={{ transitionDelay: `${(i % 4) * 0.07}s` }}
                onClick={(e) => {
                  const t = e.target as HTMLElement;
                  if (t.closest('.cta, .add, .stepper, button, a')) return;
                  onOpenPdp(p.id);
                }}
              >
                <div className="media" style={{ background: p.bg }}>
                  {p.tag ? <span className="tag">{p.tag}</span> : null}
                  {off > 0 ? <span className="off">{off}% OFF</span> : null}
                  <ProductImage
                    src={null}
                    alt={p.name}
                    category={p.cat}
                    tint={p.c}
                  />
                </div>
                <div className="body">
                  <div className="stars">
                    ★★★★★<em>{p.rating} ({p.reviews.toLocaleString('en-IN')})</em>
                  </div>
                  <h4>{p.name}</h4>
                  <div className="meta">{p.sizeLabel}</div>
                  <div className="foot">
                    <span className="price">
                      {formatInr(p.price)}
                      {p.compareAt ? <s>{formatInr(p.compareAt)}</s> : null}
                    </span>
                    <span className="cta" data-cta={p.id}>
                      {qty > 0 ? (
                        <div className="stepper" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            aria-label="Remove one"
                            onClick={() => {
                              useCart.getState().setQty(cartLineKey({ productId: p.id }), qty - 1);
                            }}
                          >
                            −
                          </button>
                          <b>{qty}</b>
                          <button
                            type="button"
                            aria-label="Add one"
                            disabled={p.stock <= 0}
                            onClick={() => onAdd(p, null)}
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="add"
                          data-act="add"
                          data-id={p.id}
                          disabled={p.stock <= 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onAdd(p, e.currentTarget);
                          }}
                        >
                          {p.stock <= 0 ? 'Out' : 'Add'}
                        </button>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          {visible.length === 0 ? (
            <div className="no-res">
              No products match &ldquo;{query}&rdquo;
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
