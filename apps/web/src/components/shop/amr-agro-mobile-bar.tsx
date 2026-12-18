'use client';

import Link from 'next/link';
import { Home, Leaf, ShoppingBag, Store } from 'lucide-react';
import { useCart, useCartCount, CART_BAG_ID } from '@/store/cart';

/** Fixed bottom nav for AMR Agro landing — mobile-first quick actions. */
export function AmrAgroMobileBar() {
  const setCartOpen = useCart((s) => s.setOpen);
  const cartCount = useCartCount();

  const items = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/#natural', label: 'Natural', icon: Leaf },
    { href: '/products', label: 'Shop', icon: Store },
  ] as const;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/8 bg-sand/95 pb-safe backdrop-blur-xl lg:hidden"
      aria-label="Mobile navigation"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex min-h-[3.25rem] min-w-[4rem] flex-1 flex-col items-center justify-center gap-0.5 px-2 py-2 text-[10px] font-medium text-muted transition active:scale-95"
          >
            <item.icon size={20} strokeWidth={1.75} className="text-forest" />
            {item.label}
          </Link>
        ))}
        <button
          type="button"
          id={`${CART_BAG_ID}-mobile`}
          onClick={() => setCartOpen(true)}
          className="relative flex min-h-[3.25rem] min-w-[4rem] flex-1 flex-col items-center justify-center gap-0.5 px-2 py-2 text-[10px] font-medium text-muted transition active:scale-95"
          aria-label="Cart"
        >
          <ShoppingBag size={20} strokeWidth={1.75} className="text-forest" />
          Cart
          {cartCount > 0 ? (
            <span className="absolute right-5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-chilli px-1 text-[9px] font-bold text-white">
              {cartCount}
            </span>
          ) : null}
        </button>
      </div>
    </nav>
  );
}
