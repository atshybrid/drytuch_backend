'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Home, LayoutGrid, MessageCircle, Search, ShoppingBag, User } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { useCart, useCartCount } from '@/store/cart';
import { cn } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';
import { ChenilleFlower } from '@/components/shop/bloom/chenille-stem';
import {
  bookingEnabled,
  useBloomBooking,
  whatsappNumber,
} from '@/components/shop/bloom/bloom-booking';

/** Fixed app bar, 4.25rem tall (same as the craft nav, so inner pages keep their top padding). */
export function BloomAppBar() {
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const openBooking = useBloomBooking((s) => s.openBooking);
  const setCartOpen = useCart((s) => s.setOpen);
  const cartCount = useCartCount();
  const pathname = usePathname();
  const brand = store?.brandName || store?.name || 'Shop';
  const wa = whatsappNumber(store);
  const canBook = bookingEnabled(store);

  return (
    <header className="bloom-skin bloom-appbar fixed inset-x-0 top-0 z-50 pt-safe">
      <div className="mx-auto flex h-[4.25rem] max-w-6xl items-center gap-3 px-4 lg:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label={`${brand} home`}>
          {store?.logoUrl ? (
            <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-[var(--bloom-line)]">
              <SafeImage src={store.logoUrl} alt="" fill fit="contain" />
            </span>
          ) : (
            <ChenilleFlower className="h-9 w-9 shrink-0" />
          )}
          <span className="bloom-display truncate text-[1.3rem] leading-none">{brand}</span>
        </Link>

        <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
          <TopLink href="/" active={pathname === '/'}>
            Home
          </TopLink>
          <TopLink href="/products" active={pathname.startsWith('/products')}>
            Shop
          </TopLink>
          <TopLink href="/track" active={pathname.startsWith('/track')}>
            Track order
          </TopLink>
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <Link href="/products" className="bloom-icon-btn" aria-label="Search products">
            <Search size={20} />
          </Link>
          {wa ? (
            <a
              href={`https://wa.me/${wa}`}
              target="_blank"
              rel="noopener noreferrer"
              className="bloom-icon-btn md:hidden"
              aria-label="Chat on WhatsApp"
            >
              <MessageCircle size={20} />
            </a>
          ) : null}
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="bloom-icon-btn relative hidden md:inline-flex"
            aria-label="Open bag"
          >
            <ShoppingBag size={20} />
            {cartCount > 0 ? (
              <span className="bloom-badge">{cartCount > 99 ? '99+' : cartCount}</span>
            ) : null}
          </button>
          {canBook ? (
            <button
              type="button"
              onClick={() => openBooking()}
              className="bloom-btn hidden !h-10 !px-4 text-sm md:inline-flex"
            >
              Book a bouquet
            </button>
          ) : (
            <Link href="/products" className="bloom-btn hidden !h-10 !px-4 text-sm md:inline-flex">
              Shop now
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function TopLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'rounded-full px-3.5 py-2 text-sm font-semibold transition-colors',
        active
          ? 'bg-[var(--bloom-petal)] text-[var(--bloom-ink)]'
          : 'text-[var(--bloom-muted)] hover:text-[var(--bloom-ink)]',
      )}
    >
      {children}
    </Link>
  );
}

/** App-style bottom tabs with the booking action in the middle. Mobile only. */
export function BloomTabBar() {
  const pathname = usePathname();
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const openBooking = useBloomBooking((s) => s.openBooking);
  const setCartOpen = useCart((s) => s.setOpen);
  const cartCount = useCartCount();
  const canBook = bookingEnabled(store);

  return (
    <nav
      className="bloom-skin bloom-tabbar fixed inset-x-0 bottom-0 z-40 md:hidden"
      aria-label="Primary"
    >
      <ul className={cn('grid h-16 items-stretch', canBook ? 'grid-cols-5' : 'grid-cols-4')}>
        <Tab href="/" label="Home" active={pathname === '/'} icon={<Home size={21} />} />
        <Tab
          href="/products"
          label="Shop"
          active={pathname.startsWith('/products')}
          icon={<LayoutGrid size={21} />}
        />
        {canBook ? (
          <li className="flex items-start justify-center">
            <button
              type="button"
              onClick={() => openBooking()}
              className="bloom-fab"
              aria-label="Book a custom bouquet"
            >
              <ChenilleFlower className="h-8 w-8" color="#fff" center="var(--bloom-butter)" />
            </button>
          </li>
        ) : null}
        <li className="flex">
          <button type="button" onClick={() => setCartOpen(true)} className="bloom-tab">
            <span className="relative">
              <ShoppingBag size={21} />
              {cartCount > 0 ? (
                <span className="bloom-badge">{cartCount > 99 ? '99+' : cartCount}</span>
              ) : null}
            </span>
            Bag
          </button>
        </li>
        <Tab
          href="/account"
          label="Account"
          active={pathname.startsWith('/account')}
          icon={<User size={21} />}
        />
      </ul>
    </nav>
  );
}

function Tab({
  href,
  label,
  active,
  icon,
}: {
  href: string;
  label: string;
  active: boolean;
  icon: React.ReactNode;
}) {
  return (
    <li className="flex">
      <Link
        href={href}
        className={cn('bloom-tab', active && 'is-on')}
        aria-current={active ? 'page' : undefined}
      >
        {icon}
        {label}
      </Link>
    </li>
  );
}
