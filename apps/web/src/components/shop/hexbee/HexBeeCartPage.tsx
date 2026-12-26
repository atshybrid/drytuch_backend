'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useCart, cartLineKey } from '@/store/cart';
import { HexBeeAppLayout, useHexBeeShop } from './HexBeeAppLayout';
import { Stepper } from './HexBeeProductGrid';
import { ProductImage } from './ProductImage';
import { inr } from './cart-math';

export function HexBeeCartPage() {
  return (
    <HexBeeAppLayout>
      <CartBody />
    </HexBeeAppLayout>
  );
}

function CartBody() {
  const { openCheckout } = useHexBeeShop();
  const wantsCheckout = useSearchParams().get('checkout') === '1';
  const { items, setQty, remove } = useCart();
  const total = useCart((s) => s.subtotal());
  const opened = useRef(false);

  // /checkout sends people here with ?checkout=1
  useEffect(() => {
    if (!wantsCheckout || opened.current || !items.length) return;
    opened.current = true;
    openCheckout();
  }, [wantsCheckout, items.length, openCheckout]);

  return (
    <section className="hb-wrap hb-page">
      <div className="hb-page-head">
        <h1>Your cart</h1>
      </div>
      {!items.length ? (
        <div className="hb-empty">
          <p>Your cart is empty.</p>
          <Link href="/products" className="hb-btn">
            See all products
          </Link>
        </div>
      ) : (
        <div className="hb-cart">
          <ul>
            {items.map((it) => {
              const key = cartLineKey(it);
              return (
                <li key={key}>
                  <Link href={`/products/${it.slug}`} className="hb-cart-pic">
                    <ProductImage src={it.image} slug={it.slug} kind={it.hexbeeCat ?? 'honey'} alt="" />
                  </Link>
                  <div className="hb-cart-info">
                    <Link href={`/products/${it.slug}`}>{it.name}</Link>
                    {it.sizeLabel ? <small>{it.sizeLabel}</small> : null}
                    <Stepper qty={it.quantity} max={it.stock} min={1} onChange={(n) => setQty(key, n)} label={it.name} />
                  </div>
                  <div className="hb-cart-sum">
                    <b>{inr(it.price * it.quantity)}</b>
                    <button type="button" onClick={() => remove(key)}>
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <aside>
            <p>
              <span>Subtotal</span>
              <b>{inr(total)}</b>
            </p>
            <small>Delivery and coupon are worked out at checkout.</small>
            <button type="button" className="hb-btn" onClick={openCheckout}>
              Go to checkout
            </button>
          </aside>
        </div>
      )}
    </section>
  );
}
