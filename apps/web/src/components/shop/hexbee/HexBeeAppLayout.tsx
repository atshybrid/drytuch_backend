'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { storeApi } from '@/lib/api/store';
import { useCart, useCartCount } from '@/store/cart';
import { HexBeeArtDefs } from './HexBeeArtDefs';
import { HexBeeHeader } from './HexBeeHeader';
import { HexBeeCheckoutSheet } from './CheckoutSheet';
import { HexBeeMobileShell } from './MobileAppShell';
import { HexBeePinSheet } from './HexBeePinSheet';
import { computeTotals } from './cart-math';
import { useHexBeeLocale } from './hexbee-locale';

type Props = {
  children: ReactNode;
  /** Use route links in header (shop, account pages) */
  subpage?: boolean;
  title?: string;
};

export function HexBeeAppLayout({ children, subpage = true, title }: Props) {
  const [query, setQuery] = useState('');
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
  const brand = store?.brandName || store?.name || 'HexBee';
  const cartCount = useCartCount();
  const items = useCart((s) => s.items);
  const subtotal = useMemo(() => computeTotals(items).sub, [items]);

  const openCheckout = useCallback(() => {
    if (!items.length) {
      toast.message('Your cart is empty');
      return;
    }
    setCartOpen(true);
    setSheetOpen(true);
  }, [items.length]);

  useEffect(() => {
    document.body.classList.toggle('has-cart', cartCount > 0);
    document.body.classList.toggle('sheet-open', sheetOpen);
    return () => {
      document.body.classList.remove('has-cart', 'sheet-open');
    };
  }, [cartCount, sheetOpen]);

  useEffect(() => {
    const anySheet = cartOpen || pinOpen;
    setSheetOpen(anySheet);
  }, [cartOpen, pinOpen]);

  return (
    <div className="hexbee-shell" id="top">
      <HexBeeArtDefs />
      <HexBeeHeader
        brand={brand}
        logoUrl={store?.logoUrl}
        query={query}
        onQueryChange={setQuery}
        pinLabel={pinHeaderLabel}
        cartCount={cartCount}
        onOpenCart={openCheckout}
        onOpenPin={() => setPinOpen(true)}
        subpage={subpage}
      />

      {title ? (
        <h1 className="sr-only">{title}</h1>
      ) : null}

      <main className="hb-page-main">{children}</main>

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
            <Link href="/track">Track order</Link> · <Link href="/account">Account</Link>
          </small>
        </div>
      </footer>

      <HexBeeMobileShell
        cartCount={cartCount}
        subtotal={subtotal}
        items={items}
        hidden={sheetOpen}
        onOpenCart={openCheckout}
        onHome={() => {
          window.location.href = '/';
        }}
        onCategories={() => {
          window.location.href = '/products';
        }}
        onSearch={() => document.querySelector<HTMLInputElement>('.app-search input')?.focus()}
        onAccount={() => {
          window.location.href = '/account';
        }}
      />

      <HexBeeCheckoutSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        store={store}
        pinDefault={pinSaved}
        onPinSaved={(pin) => updatePrefs({ pin })}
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
    </div>
  );
}