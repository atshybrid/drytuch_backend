'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Package, ShoppingBag, User } from 'lucide-react';
import { useCart, useCartCount } from '@/store/cart';
import { cn } from '@/lib/utils';

/** Mobile bottom bar — matches Nish landing island (non-home routes). */
export function NishCraftsMobileBar() {
  const pathname = usePathname();
  const setCartOpen = useCart((s) => s.setOpen);
  const cartCount = useCartCount();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 md:hidden"
      style={{ paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))' }}
      aria-label="Primary"
    >
      <div className="mx-3 mb-1 rounded-[1.65rem] border border-ink/8 bg-sand/95 shadow-[0_-10px_40px_-12px_rgba(26,21,18,0.35)] backdrop-blur-2xl">
        <ul className="flex h-15 items-stretch justify-around px-1">
          <li className="flex flex-1">
            <Link
              href="/"
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 text-2xs font-semibold',
                pathname === '/' ? 'text-leaf' : 'text-muted',
              )}
            >
              <Home size={19} />
              Home
            </Link>
          </li>
          <li className="flex flex-1">
            <Link
              href="/products"
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 text-2xs font-semibold',
                pathname.startsWith('/products') ? 'text-leaf' : 'text-muted',
              )}
            >
              <Package size={19} />
              Shop
            </Link>
          </li>
          <li className="relative flex flex-1">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative -mt-3 flex flex-1 flex-col items-center justify-end gap-0.5 pb-1 text-2xs font-semibold text-muted"
            >
              <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-ink text-sand shadow-lg ring-4 ring-sand">
                <ShoppingBag size={19} />
                {cartCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-sun px-1 text-3xs font-bold text-forest-deep">
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                ) : null}
              </span>
              Bag
            </button>
          </li>
          <li className="flex flex-1">
            <Link
              href="/account"
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 text-2xs font-semibold',
                pathname.startsWith('/account') ? 'text-leaf' : 'text-muted',
              )}
            >
              <User size={19} />
              Account
            </Link>
          </li>
        </ul>
      </div>
    </nav>
  );
}
