'use client';

import Link from 'next/link';
import { resolveUploadMediaUrl } from '@/lib/api/config';

type Props = {
  brand: string;
  logoUrl?: string | null;
  query: string;
  onQueryChange: (q: string) => void;
  pinLabel: string;
  cartCount: number;
  onOpenCart: () => void;
  onOpenPin: () => void;
  /** Route-based nav (shop / cart / account) instead of home anchors */
  subpage?: boolean;
};

function HexBeeLogoMark({
  brand,
  logoUrl,
  compact,
}: {
  brand: string;
  logoUrl?: string | null;
  compact?: boolean;
}) {
  const src = logoUrl?.trim() ? resolveUploadMediaUrl(logoUrl.trim()) : '';
  if (src) {
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          className="hexbee-logo-img"
          style={{
            height: compact ? 26 : 34,
            width: 'auto',
            maxWidth: compact ? 120 : 160,
            objectFit: 'contain',
          }}
          decoding="async"
        />
        <span className="sr-only">{brand}</span>
      </>
    );
  }
  return (
    <>
      <svg viewBox="0 0 40 40" aria-hidden>
        <path d="M20 2l16 9v18l-16 9-16-9V11z" fill="#F4A916" />
        <path d="M20 10l8 4.5v9L20 28l-8-4.5v-9z" fill="#3A2210" />
      </svg>
      {brand}
    </>
  );
}

export function HexBeeHeader({
  brand,
  logoUrl,
  query,
  onQueryChange,
  pinLabel,
  cartCount,
  onOpenCart,
  onOpenPin,
  subpage = false,
}: Props) {
  const logo = <HexBeeLogoMark brand={brand} logoUrl={logoUrl} />;
  const logoCompact = <HexBeeLogoMark brand={brand} logoUrl={logoUrl} compact />;

  return (
    <>
      <div className="app-top">
        <div className="at-row">
          {subpage ? (
            <Link href="/" className="logo">
              {logoCompact}
            </Link>
          ) : (
            <a href="#top" className="logo">
              {logoCompact}
            </a>
          )}
          <button type="button" className="pin-chip" onClick={onOpenPin}>
            <svg className="ico" style={{ width: 16, height: 16 }} viewBox="0 0 24 24">
              <path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            <span>
              Deliver to <b className="pinLabel">{pinLabel || 'Add pincode'}</b>
            </span>
          </button>
        </div>
        <label className="app-search">
          <svg className="ico" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
          <input
            type="search"
            className="q"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search honey, ghee, oils…"
            enterKeyHint="search"
          />
        </label>
      </div>

      <nav className="hb-nav">
        <div className="wrap">
          {subpage ? (
            <Link href="/" className="logo">
              {logo}
            </Link>
          ) : (
            <a href="#top" className="logo">
              {logo}
            </a>
          )}
          <div className="nav-links">
            {subpage ? (
              <>
                <Link href="/">Home</Link>
                <Link href="/products">Shop</Link>
                <Link href="/#story">Our Farm</Link>
                <Link href="/products?featured=true">Bestsellers</Link>
                <Link href="/account">Account</Link>
              </>
            ) : (
              <>
                <a href="#cats">Shop</a>
                <a href="#story">Our Farm</a>
                <a href="#products">Bestsellers</a>
                <a href="#offer">Offers</a>
              </>
            )}
          </div>
          <label className="nav-search">
            <svg className="ico" style={{ width: 18, height: 18 }} viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.3-4.3" />
            </svg>
            <input
              type="search"
              className="q"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search products"
            />
          </label>
          <button
            type="button"
            className="cart-btn"
            id="hexbee-cart-btn"
            onClick={onOpenCart}
          >
            <svg className="ico" style={{ width: 18, height: 18 }} viewBox="0 0 24 24">
              <path d="M6 7h15l-1.5 9h-12z" />
              <path d="M6 7L5 3H2" />
              <circle cx="9" cy="20" r="1.4" />
              <circle cx="18" cy="20" r="1.4" />
            </svg>
            Cart{' '}
            <span className="cart-count" id="navCount">
              {Number.isFinite(cartCount) ? cartCount : 0}
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
