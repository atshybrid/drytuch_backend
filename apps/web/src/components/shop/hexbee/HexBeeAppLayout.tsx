'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { storeApi } from '@/lib/api/store';
import { trackMetaAddToCart } from '@/lib/meta-pixel-events';
import { storeFacts } from '@/lib/store-facts';
import { useCart, useCartCount } from '@/store/cart';
import { HexBeeHeader } from './HexBeeHeader';
import { HexBeeCheckoutSheet } from './CheckoutSheet';
import { HexBeeTabBar } from './HexBeeTabBar';
import { HexBeePinSheet } from './HexBeePinSheet';
import { useHexBeeLocale } from './hexbee-locale';
import { flyToCart } from './fly-to-cart';
import type { HexBeeCatalogProduct } from './map-product';

type Shop = {
  openCheckout: () => void;
  openPin: () => void;
  addProduct: (p: HexBeeCatalogProduct, qty: number, from: HTMLElement | null) => boolean;
  pinLabel: string;
};

const ShopContext = createContext<Shop | null>(null);

export function useHexBeeShop(): Shop {
  const v = useContext(ShopContext);
  if (!v) throw new Error('useHexBeeShop needs HexBeeAppLayout');
  return v;
}

type Props = {
  children: ReactNode;
  /** Kept for the shared track and account pages; the home page passes false. */
  subpage?: boolean;
  title?: string;
};

export function HexBeeAppLayout({ children, subpage = true, title }: Props) {
  const pathname = usePathname();
  const [cartOpen, setCartOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const { prefs, updatePrefs } = useHexBeeLocale();
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const brand = store?.brandName || store?.name || 'HexBee';
  const facts = storeFacts(store);
  const cartCount = useCartCount();
  const pinLabel = prefs.pin ? (prefs.city ? `${prefs.pin} · ${prefs.city}` : prefs.pin) : prefs.state;

  const openCheckout = useCallback(() => {
    if (!useCart.getState().items.length) {
      toast.message('Your cart is empty');
      return;
    }
    setCartOpen(true);
  }, []);

  const addProduct = useCallback<Shop['addProduct']>((p, qty, from) => {
    if (p.stock <= 0) {
      toast.error(`${p.name} is out of stock`);
      return false;
    }
    useCart.getState().add(
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        compareAt: p.compareAt,
        image: p.image,
        stock: p.stock,
        hexbeeCat: p.cat,
        sizeLabel: p.sizeLabel,
      },
      qty,
    );
    trackMetaAddToCart({ productId: p.id, name: p.name, price: p.price, quantity: qty });
    flyToCart(from);
    toast.message(`${p.name} added to cart`);
    return true;
  }, []);

  const anySheet = cartOpen || pinOpen;
  useEffect(() => {
    document.body.classList.toggle('hb-sheet-open', anySheet);
    return () => document.body.classList.remove('hb-sheet-open');
  }, [anySheet]);

  const shop = useMemo<Shop>(
    () => ({ openCheckout, openPin: () => setPinOpen(true), addProduct, pinLabel }),
    [openCheckout, addProduct, pinLabel],
  );

  return (
    <ShopContext.Provider value={shop}>
      <div className={`hb-shell${subpage ? '' : ' is-home'}`} id="top">
        <HexBeeHeader brand={brand} logoUrl={store?.logoUrl} pinLabel={pinLabel} cartCount={cartCount} onOpenCart={openCheckout} onOpenPin={shop.openPin} />
        {title ? <h1 className="sr-only">{title}</h1> : null}
        <div className="hb-main">{children}</div>

        <footer className="hb-footer">
          <div className="hb-wrap hb-footer-grid">
            <div>
              <p className="hb-footer-brand">{brand}</p>
              <p>Honey, ghee and cold-pressed oils.</p>
            </div>
            <nav aria-label="Shop">
              <Link href="/products?category=honey">Honey</Link>
              <Link href="/products?category=ghee">Ghee</Link>
              <Link href="/products?category=cold-pressed-oils">Cold-pressed oils</Link>
            </nav>
            <nav aria-label="Help">
              <Link href="/track">Track order</Link>
              <Link href="/account">Your account</Link>
              <Link href="/privacy">Privacy</Link>
            </nav>
            <div className="hb-footer-contact">
              {facts.phone ? <a href={`tel:${facts.phone.replace(/\s/g, '')}`}>{facts.phone}</a> : null}
              {facts.email ? <a href={`mailto:${facts.email}`}>{facts.email}</a> : null}
              {facts.instagram ? (
                <a href={facts.instagram} target="_blank" rel="noreferrer">
                  Instagram
                </a>
              ) : null}
            </div>
          </div>
          <p className="hb-wrap hb-footer-end">
            © {new Date().getFullYear()} {brand}
          </p>
        </footer>

        <HexBeeTabBar pathname={pathname} cartCount={cartCount} hidden={anySheet} onOpenCart={openCheckout} />
      </div>

      <HexBeeCheckoutSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        store={store}
        pinDefault={prefs.pin}
        onPinSaved={(pin) => updatePrefs({ pin })}
      />
      {pinOpen ? (
        <HexBeePinSheet
          open={pinOpen}
          initialPin={prefs.pin}
          initialState={prefs.state}
          onClose={() => setPinOpen(false)}
          onSave={(data) => {
            updatePrefs(data);
            setPinOpen(false);
            const where = data.city || data.state || data.pin;
            toast.message(where ? `Delivering to ${where}` : 'Location saved');
          }}
        />
      ) : null}
    </ShopContext.Provider>
  );
}
