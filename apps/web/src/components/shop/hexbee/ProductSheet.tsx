'use client';

import { useEffect, useState } from 'react';
import { hexbeeProductArt } from './hexbee-art';
import type { HexBeeCatalogProduct } from './map-product';
import { formatInr } from '@/lib/utils';
import { cartLineKey, useCart } from '@/store/cart';

type Props = {
  product: HexBeeCatalogProduct | null;
  open: boolean;
  onClose: () => void;
  onAdd: (p: HexBeeCatalogProduct, qty: number, el: HTMLElement | null) => void;
  onBuy: (p: HexBeeCatalogProduct, qty: number) => void;
};

export function HexBeeProductSheet({ product, open, onClose, onAdd, onBuy }: Props) {
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (open) setQty(1);
  }, [open, product?.id]);

  if (!product) return null;

  return (
    <>
      <div
        className={`overlay${open ? ' on' : ''}`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside className={`sheet pdp${open ? ' open' : ''}`} aria-label="Product" aria-hidden={!open}>
        <div className="sheet-top">
          <div className="grab" />
          <div className="sheet-head">
            <h4>Product details</h4>
            <button type="button" className="x" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
        </div>
        <div className="sheet-body">
          <div
            className="media"
            style={{ background: product.bg, borderRadius: 16, marginBottom: 12 }}
          >
            {product.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={product.image} alt={product.name} />
            ) : (
              <div dangerouslySetInnerHTML={{ __html: hexbeeProductArt(product.cat, product.c) }} />
            )}
          </div>
          <h3 style={{ fontFamily: 'var(--font-display)', marginBottom: 8 }}>{product.name}</h3>
          <p style={{ fontSize: '.92rem', lineHeight: 1.5, color: 'var(--hb-muted)' }}>
            {product.desc}
          </p>
          <ul style={{ marginTop: 12, fontSize: '.85rem', lineHeight: 1.6 }}>
            {product.hl.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          <p className="price" style={{ marginTop: 16, fontSize: '1.25rem', fontWeight: 800 }}>
            {formatInr(product.price)}{' '}
            <small>{product.sizeLabel}</small>
          </p>
        </div>
        <div className="sheet-foot">
          <div className="qty">
            <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))}>
              −
            </button>
            <b>{qty}</b>
            <button type="button" onClick={() => setQty((q) => Math.min(20, q + 1))}>
              +
            </button>
          </div>
          <button
            type="button"
            className="btn-add2"
            onClick={(e) => {
              onAdd(product, qty, e.currentTarget);
              onClose();
            }}
          >
            Add to cart
          </button>
          <button
            type="button"
            className="btn-buy"
            onClick={() => {
              onBuy(product, qty);
              onClose();
            }}
          >
            Buy now
          </button>
        </div>
      </aside>
    </>
  );
}

export function useHexBeeCartQty(productId: string) {
  return useCart((s) => s.items.find((i) => i.productId === productId)?.quantity ?? 0);
}

export { cartLineKey };
