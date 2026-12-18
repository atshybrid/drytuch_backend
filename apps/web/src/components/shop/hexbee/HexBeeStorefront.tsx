'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { storeApi } from '@/lib/api/store';
import { useCart, useCartCount } from '@/store/cart';
import { HexBeeArtDefs } from './HexBeeArtDefs';
import { HexBeeHeader } from './HexBeeHeader';
import { HexBeeHero } from './hero/HexBeeHero';
import { HexBeeMarquee, HexBeeCategories } from './HexBeeMarqueeCategories';
import { HexBeeProductGrid } from './HexBeeProductGrid';
import { HexBeeProductSheet } from './ProductSheet';
import { HexBeeCheckoutSheet } from './CheckoutSheet';
import { HexBeeMobileShell } from './MobileAppShell';
import { mapStoreProductToHexBee, type HexBeeCatalogProduct } from './map-product';
import { computeTotals } from './cart-math';
import {
  hexbeeFlyToCart,
  HEXBEE_CART_BTN_ID,
  HEXBEE_TAB_CART_ID,
} from './fly-to-cart';
import { useHexBeeLocale } from './hexbee-locale';
import { HexBeePinSheet } from './HexBeePinSheet';
type Filter = 'all' | 'honey' | 'ghee' | 'oil';

function flyTarget() {
  if (typeof window === 'undefined') return HEXBEE_CART_BTN_ID;
  return window.matchMedia('(max-width:760px)').matches
    ? HEXBEE_TAB_CART_ID
    : HEXBEE_CART_BTN_ID;
}

export function HexBeeStorefront() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [pdpId, setPdpId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { prefs: delivery, updatePrefs } = useHexBeeLocale();
  const pinSaved = delivery.pin;
  const pinHeaderLabel =
    pinSaved && delivery.city
      ? `${pinSaved} · ${delivery.city}`
      : pinSaved
        ? pinSaved
        : delivery.state
          ? delivery.state
          : 'Add pincode';
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: catalog } = useQuery({
    queryKey: ['products', 'hexbee-home'],
    queryFn: () => storeApi.products({ limit: 40 }),
  });

  const products = useMemo(
    () => (catalog?.products ?? []).map(mapStoreProductToHexBee),
    [catalog],
  );
  const pdpProduct = products.find((p) => p.id === pdpId) ?? null;
  const brand = store?.brandName || store?.name || 'HexBee';
  const cartCount = useCartCount();
  const items = useCart((s) => s.items);
  const subtotal = useMemo(() => computeTotals(items).sub, [items]);

  useEffect(() => {
    document.body.classList.toggle('has-cart', cartCount > 0);
    document.body.classList.toggle('sheet-open', sheetOpen);
    return () => {
      document.body.classList.remove('has-cart', 'sheet-open');
    };
  }, [cartCount, sheetOpen]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => {
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.12 },
    );
    document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [products.length]);

  const addProduct = useCallback(
    (p: HexBeeCatalogProduct, qty: number, el: HTMLElement | null) => {
      const stock = p.stock > 0 ? p.stock : 0;
      if (stock <= 0) {
        toast.error(`${p.name} is out of stock`);
        return;
      }
      useCart.getState().add(
        {
          productId: p.id,
          slug: p.slug,
          name: p.name,
          price: p.price,
          compareAt: p.compareAt,
          image: p.image,
          stock,
          hexbeeCat: p.cat,
          sizeLabel: p.sizeLabel,
        },
        qty,
        el
          ? {
              x: el.getBoundingClientRect().left + el.offsetWidth / 2,
              y: el.getBoundingClientRect().top + el.offsetHeight / 2,
            }
          : null,
      );
      hexbeeFlyToCart(el, flyTarget());
      toast.message(`${p.name} added`);
    },
    [],
  );

  const openCheckout = useCallback(() => {
    if (!items.length) {
      toast.message('Your cart is empty');
      return;
    }
    setCartOpen(true);
    setSheetOpen(true);
  }, [items.length]);

  const selectCategory = useCallback((cat: 'honey' | 'ghee' | 'oil') => {
    setFilter(cat);
    document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const anySheet = cartOpen || pinOpen || !!pdpId;

  useEffect(() => {
    setSheetOpen(anySheet);
  }, [anySheet]);

  return (
    <div className="hexbee-shell">
      <HexBeeArtDefs />
      <HexBeeHeader
        brand={brand}
        logoUrl={store?.logoUrl}
        query={query}
        onQueryChange={setQuery}
        pinLabel={pinHeaderLabel}
        cartCount={cartCount}
        onOpenCart={openCheckout}
        onOpenPin={() => {
          setPinOpen(true);
          setSheetOpen(true);
        }}
      />

      <HexBeeHero
        products={products}
        onShopCategory={selectCategory}
        onOpenProduct={(id) => setPdpId(id)}
        onAddProduct={(id, el) => {
          const p = products.find((x) => x.id === id);
          if (p) addProduct(p, 1, el);
        }}
      />

      <HexBeeMarquee />
      <HexBeeCategories onSelect={selectCategory} />

      <HexBeeProductGrid
        products={products}
        filter={filter}
        query={query.trim().toLowerCase()}
        onFilter={setFilter}
        onOpenPdp={setPdpId}
        onAdd={(p, el) => addProduct(p, 1, el)}
      />

      <section id="offer" style={{ paddingTop: 20 }}>
        <div className="wrap">
            <div className="coupon" data-reveal="zoom">
            <svg className="honeycomb" viewBox="0 0 100 100" aria-hidden>
              <g fill="none" stroke="#F4A916" strokeWidth="3">
                <path d="M50 5l20 11v23L50 50 30 39V16z" />
                <path d="M30 39l20 11v23L30 84 10 73V50z" />
                <path d="M70 39l20 11v23L70 84 50 73V50z" />
              </g>
            </svg>
            <div>
              <h3>Get 10% off your first order</h3>
              <p>On orders above ₹599 · Honey, ghee &amp; oils</p>
            </div>
            <button
              type="button"
              className="code"
              onClick={() => {
                try {
                  void navigator.clipboard.writeText('HONEY10');
                } catch {
                  /* ignore */
                }
                toast.message('Coupon HONEY10 copied 🎉');
              }}
            >
              HONEY10
            </button>
          </div>
        </div>
      </section>

      <section style={{ paddingTop: 20 }}>
        <div className="wrap trust">
          {[
            ['🧪', 'Lab tested', 'Every batch, NABL lab'],
            ['🚚', 'Fast delivery', 'Next day in Hyderabad'],
            ['🌱', 'Farm direct', 'No middlemen'],
            ['↩️', 'Easy returns', '7-day, no questions'],
          ].map(([icon, title, sub]) => (
            <div key={title} className="t-item" data-reveal>
              <div className="ti">{icon}</div>
              <b>{title}</b>
              <span>{sub}</span>
            </div>
          ))}
        </div>
      </section>

      <footer>
        <div className="wrap">
          <div>
            <div className="logo" style={{ color: '#F4A916' }}>
              ⬢ {brand}
            </div>
            <small>hexbeefarms.com · Pure honey, ghee &amp; oils</small>
          </div>
          <small>
            © {new Date().getFullYear()} {brand} ·{' '}
            <Link href="/track">Track order</Link> · Powered by Gumasta
          </small>
        </div>
      </footer>

      <HexBeeMobileShell
        cartCount={cartCount}
        subtotal={subtotal}
        items={items}
        hidden={sheetOpen}
        onOpenCart={openCheckout}
        onHome={() => document.getElementById('top')?.scrollIntoView({ behavior: 'smooth' })}
        onCategories={() => document.getElementById('cats')?.scrollIntoView({ behavior: 'smooth' })}
        onSearch={() => document.querySelector<HTMLInputElement>('.app-search input')?.focus()}
        onAccount={() => {
          window.location.href = '/account';
        }}
      />

      <HexBeeProductSheet
        product={pdpProduct}
        open={!!pdpId}
        onClose={() => setPdpId(null)}
        onAdd={addProduct}
        onBuy={(p, qty) => {
          addProduct(p, qty, null);
          openCheckout();
        }}
      />

      <HexBeeCheckoutSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        store={store}
        pinDefault={pinSaved}
        onPinSaved={(pin) => {
          updatePrefs({ pin });
        }}
      />

      {pinOpen ? (
        <HexBeePinSheet
          open={pinOpen}
          initialPin={pinSaved}
          initialState={delivery.state}
          onClose={() => setPinOpen(false)}
          onSave={(data) => {
            updatePrefs(data);
            setPinOpen(false);
            const where = data.city || data.state || data.pin;
            toast.message(where ? `Delivering to ${where}` : 'Location saved');
          }}
        />
      ) : null}

      <div className="toast" id="hexbee-toast" />
    </div>
  );
}
