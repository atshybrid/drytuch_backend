'use client';

import Link from 'next/link';
import { formatInr } from '@/lib/utils';
import { useCart } from '@/store/cart';
import { Icon } from './icons';

type Props = { pathname: string; cartCount: number; hidden: boolean; onOpenCart: () => void };

/** Phone navigation, plus the cart bar that sits above it once something is in the cart. */
export function HexBeeTabBar({ pathname, cartCount, hidden, onOpenCart }: Props) {
  const subtotal = useCart((s) => s.subtotal());
  const tabs = [
    { href: '/', label: 'Home', icon: 'home', on: pathname === '/' },
    { href: '/products', label: 'Shop', icon: 'shop', on: pathname.startsWith('/products') },
    { href: '/account', label: 'Account', icon: 'user', on: pathname.startsWith('/account') },
  ] as const;
  // a product page has its own buy bar in the same place
  const showBar = cartCount > 0 && !/^\/products\/.+|^\/cart/.test(pathname);
  return (
    <div className={`hb-dock${hidden ? ' is-hidden' : ''}`}>
      {showBar ? (
        <button type="button" className="hb-cartbar" onClick={onOpenCart}>
          <span>
            {cartCount} {cartCount === 1 ? 'item' : 'items'} · {formatInr(subtotal)}
          </span>
          <b>
            Checkout <Icon name="arrow" size={18} />
          </b>
        </button>
      ) : null}
      <nav className="hb-tabs" aria-label="App">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className={t.on ? 'on' : ''} aria-current={t.on ? 'page' : undefined}>
            <Icon name={t.icon} />
            {t.label}
          </Link>
        ))}
        <button type="button" onClick={onOpenCart} data-hb-cart aria-label={`Cart, ${cartCount} items`}>
          <Icon name="cart" />
          Cart
          {cartCount > 0 ? <i>{cartCount}</i> : null}
        </button>
      </nav>
    </div>
  );
}
