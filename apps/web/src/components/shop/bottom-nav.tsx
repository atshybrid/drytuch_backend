'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Package, ShoppingBag, User } from 'lucide-react';
import { useCart, useCartCount } from '@/store/cart';
import { cn } from '@/lib/utils';

const TABS = [
  { href: '/', label: 'Home', icon: Home, match: (p: string) => p === '/' },
  {
    href: '/products',
    label: 'Shop',
    icon: Package,
    match: (p: string) => p.startsWith('/products'),
  },
  {
    href: '#bag',
    label: 'Bag',
    icon: ShoppingBag,
    match: () => false,
    isBag: true,
  },
  {
    href: '/account',
    label: 'Account',
    icon: User,
    match: (p: string) => p.startsWith('/account') || p.startsWith('/track'),
  },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();
  const setOpen = useCart((s) => s.setOpen);
  const cartCount = useCartCount();

  if (pathname.startsWith('/checkout') || pathname.startsWith('/admin')) {
    return null;
  }

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 md:hidden"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      <nav
        className="pointer-events-auto mx-3 mb-1 rounded-[1.75rem] border border-forest/10 bg-sand/95 shadow-[0_-8px_40px_-12px_rgba(15,42,31,0.35)] backdrop-blur-2xl"
        aria-label="Primary"
      >
        <ul className="flex h-[3.85rem] items-stretch justify-around px-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = 'isBag' in tab && tab.isBag ? false : tab.match(pathname);
            const isBag = 'isBag' in tab && tab.isBag;

            if (isBag) {
              return (
                <li key="bag" className="relative flex flex-1">
                  <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="relative -mt-4 flex flex-1 flex-col items-center justify-end gap-0.5 pb-1.5 text-2xs font-semibold text-ink/55 active:scale-95"
                  >
                    <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-forest text-sand shadow-[0_10px_24px_-8px_rgba(27,67,50,0.7)] ring-4 ring-sand">
                      <Icon size={22} strokeWidth={2.25} />
                      {cartCount > 0 && (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-sun px-1 text-3xs font-bold text-forest-deep">
                          {cartCount > 99 ? '99+' : cartCount}
                        </span>
                      )}
                    </span>
                    Bag
                  </button>
                </li>
              );
            }

            return (
              <li key={tab.href} className="flex flex-1">
                <Link
                  href={tab.href}
                  className={cn(
                    'flex flex-1 flex-col items-center justify-center gap-0.5 text-2xs font-semibold tracking-wide active:scale-95',
                    active ? 'text-forest' : 'text-ink/45',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-2xl transition',
                      active && 'bg-meadow text-forest',
                    )}
                  >
                    <Icon size={20} strokeWidth={active ? 2.4 : 2} />
                  </span>
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
