'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useCart, cartLineKey } from '@/store/cart';
import { SafeImage } from '@/components/ui/safe-image';
import { HexBeeAppLayout } from './HexBeeAppLayout';
import { inr } from './cart-math';
import { ProductImage } from './ProductImage';
import type { HexBeeArtKind } from './hexbee-art';

export function HexBeeCartPage() {
  const params = useSearchParams();
  const openCheckout = params.get('checkout') === '1';
  const { items, setQty, remove, subtotal } = useCart();
  const total = subtotal();

  useEffect(() => {
    if (!openCheckout || !items.length) return;
    const btn = document.getElementById('hexbee-cart-btn');
    btn?.click();
  }, [openCheckout, items.length]);

  return (
    <HexBeeAppLayout subpage title="Your cart">
      <section className="wrap" style={{ paddingTop: 16, paddingBottom: 120 }}>
        <div className="sec-head">
          <small>Checkout</small>
          <h2>Your bag</h2>
        </div>

        {items.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 16px' }}>
            <p className="pin-msg">Your cart is empty</p>
            <Link href="/products" className="btn btn-primary" style={{ marginTop: 16, display: 'inline-block' }}>
              Browse shop
            </Link>
          </div>
        ) : (
          <ul className="hb-cart-lines">
            {items.map((item) => (
              <li key={cartLineKey(item)} className="hb-cart-line">
                <div className="hb-cart-thumb">
                  {item.image ? (
                    <SafeImage src={item.image} alt="" className="hb-cart-img" />
                  ) : (
                    <ProductImage
                      alt={item.name}
                      category={(item.hexbeeCat as HexBeeArtKind) ?? 'honey'}
                      variant="thumb"
                      className="hb-cart-img"
                    />
                  )}
                </div>
                <div className="hb-cart-info">
                  <b>{item.name}</b>
                  {item.sizeLabel ? <small>{item.sizeLabel}</small> : null}
                  <div className="hb-cart-qty">
                    <button
                      type="button"
                      aria-label="Decrease"
                      onClick={() => setQty(cartLineKey(item), item.qty - 1)}
                    >
                      −
                    </button>
                    <span>{item.qty}</span>
                    <button
                      type="button"
                      aria-label="Increase"
                      onClick={() => setQty(cartLineKey(item), item.qty + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="hb-cart-price">
                  <b>{inr(item.price * item.qty)}</b>
                  <button type="button" className="hb-cart-remove" onClick={() => remove(cartLineKey(item))}>
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {items.length > 0 ? (
          <div className="hb-cart-footer">
            <p>
              Subtotal <b>{inr(total)}</b>
            </p>
            <p className="pin-msg">Delivery &amp; coupon applied at checkout</p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 12 }}
              onClick={() => document.getElementById('hexbee-cart-btn')?.click()}
            >
              Proceed to checkout
            </button>
          </div>
        ) : null}
      </section>
    </HexBeeAppLayout>
  );
}