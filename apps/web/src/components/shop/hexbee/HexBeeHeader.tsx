'use client';

import Link from 'next/link';
import { shopMediaUrl } from '@/lib/video';
import { Icon } from './icons';

type Props = {
  brand: string;
  logoUrl?: string | null;
  pinLabel: string;
  cartCount: number;
  onOpenCart: () => void;
  onOpenPin: () => void;
};

export function HexBeeHeader({ brand, logoUrl, pinLabel, cartCount, onOpenCart, onOpenPin }: Props) {
  const logo = logoUrl?.trim() ? shopMediaUrl(logoUrl.trim()) : '';
  return (
    <header className="hb-top">
      <div className="hb-wrap hb-top-row">
        <Link href="/" className="hb-logo" aria-label={`${brand} home`}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={brand} width={1600} height={712} decoding="async" />
          ) : (
            brand
          )}
        </Link>
        <nav className="hb-links" aria-label="Main">
          <Link href="/products">Shop all</Link>
          <Link href="/products?category=honey">Honey</Link>
          <Link href="/products?category=ghee">Ghee</Link>
          <Link href="/products?category=cold-pressed-oils">Oils</Link>
        </nav>
        <div className="hb-tools">
          <button type="button" className="hb-pin" onClick={onOpenPin}>
            <Icon name="pin" size={18} />
            <span>{pinLabel || 'Add pincode'}</span>
          </button>
          <Link href="/products?find=1" className="hb-tool" aria-label="Search products">
            <Icon name="search" />
          </Link>
          <Link href="/account" className="hb-tool hb-desk" aria-label="Your account">
            <Icon name="user" />
          </Link>
          <button type="button" className="hb-cartbtn hb-desk" data-hb-cart onClick={onOpenCart} aria-label={`Cart, ${cartCount} items`}>
            <Icon name="cart" size={20} />
            <span>Cart</span>
            {cartCount > 0 ? <b>{cartCount}</b> : null}
          </button>
        </div>
      </div>
    </header>
  );
}
