'use client';

import { SafeImage } from '@/components/ui/safe-image';
import { formatInr } from '@/lib/utils';
import type { CartItem } from '@/store/cart';
import { HEXBEE_TAB_CART_ID } from './fly-to-cart';

type Props = {
  cartCount: number;
  subtotal: number;
  items: CartItem[];
  hidden: boolean;
  onOpenCart: () => void;
  onHome: () => void;
  onCategories: () => void;
  onSearch: () => void;
  onAccount: () => void;
};

export function HexBeeMobileShell({
  cartCount,
  subtotal,
  items,
  hidden,
  onOpenCart,
  onHome,
  onCategories,
  onSearch,
  onAccount,
}: Props) {
  const thumbs = items.slice(0, 3);

  return (
    <>
      <nav className={`tabbar${hidden ? ' hide' : ''}`} id="tabbar">
        <button type="button" className="on" onClick={onHome}>
          <svg className="ico" viewBox="0 0 24 24">
            <path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" />
          </svg>
          Home
        </button>
        <button type="button" onClick={onCategories}>
          <svg className="ico" viewBox="0 0 24 24">
            <path d="M12 2l8 4.6v9.2L12 20.4 4 15.8V6.6z" />
            <path d="M12 11l8-4.4M12 11v9.4M12 11L4 6.6" />
          </svg>
          Categories
        </button>
        <button type="button" onClick={onSearch}>
          <svg className="ico" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
          Search
        </button>
        <button type="button" id={HEXBEE_TAB_CART_ID} onClick={onOpenCart}>
          <svg className="ico" viewBox="0 0 24 24">
            <path d="M6 7h15l-1.5 9h-12z" />
            <path d="M6 7L5 3H2" />
            <circle cx="9" cy="20" r="1.4" />
            <circle cx="18" cy="20" r="1.4" />
          </svg>
          Cart
          <span className="tb-badge" data-n={cartCount}>
            {Number.isFinite(cartCount) ? cartCount : 0}
          </span>
        </button>
        <button type="button" onClick={onAccount}>
          <svg className="ico" viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
          </svg>
          Account
        </button>
      </nav>

      <button
        type="button"
        className={`cartbar${hidden ? ' hide' : ''}`}
        onClick={onOpenCart}
        aria-label="Open checkout"
      >
        <span className="cb-thumbs">
          {thumbs.map((t) =>
            t.image ? (
              <SafeImage key={t.productId} src={t.image} alt="" className="h-8 w-8 rounded object-cover" />
            ) : (
              <span key={t.productId} />
            ),
          )}
        </span>
        <span className="cb-txt">
          <b>{cartCount} items</b>
          <small>{formatInr(subtotal)}</small>
        </span>
        <span className="cb-cta">
          Checkout{' '}
          <svg className="ico" style={{ width: 18 }} viewBox="0 0 24 24">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </span>
      </button>
    </>
  );
}
