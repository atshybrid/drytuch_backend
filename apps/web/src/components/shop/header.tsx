'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, Search, ShoppingBag } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { useCart, useCartCount, CART_BAG_ID } from '@/store/cart';
import { CartDrawer } from './cart-drawer';
import { FLY_TO_CART_MS, SunDryBurst } from './sun-dry-burst';
import { cn } from '@/lib/utils';
import { BrandLogo } from './brand-logo';
import { storeApi } from '@/lib/api/store';
import { homeCopy, planesFromCategories, themeIdForStore } from '@/lib/store-theme';

export function ShopHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const setOpen = useCart((s) => s.setOpen);
  const bump = useCart((s) => s.bump);
  const cartCount = useCartCount();

  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: storeApi.categories,
  });
  const theme = themeIdForStore(store);
  const copy = homeCopy(store, theme);
  const isDecor = theme === 'home-decor';
  const heroChrome = isDecor || theme === 'farm-mill';
  const navPlanes = useMemo(
    () => planesFromCategories(categories, theme).slice(0, 5),
    [categories, theme],
  );

  const [bagPop, setBagPop] = useState(false);
  const isHome = pathname === '/';
  const showBack =
    pathname.startsWith('/products/') ||
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/cart');

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (bump <= 0) return;
    const landAt = Math.max(FLY_TO_CART_MS - 450, 1800);
    const a = setTimeout(() => setBagPop(true), landAt);
    const b = setTimeout(() => setBagPop(false), landAt + 700);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [bump]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const term = q.trim();
    setSearchOpen(false);
    router.push(term ? `/products?search=${encodeURIComponent(term)}` : '/products');
  }

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-40 border-b border-forest/10 bg-sand/85 backdrop-blur-xl pt-safe',
          isHome && 'max-md:hidden',
          heroChrome &&
            isHome &&
            'md:absolute md:inset-x-0 md:border-transparent md:bg-transparent md:backdrop-blur-none',
        )}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:h-[4.5rem] sm:px-6">
          {showBack ? (
            <button
              type="button"
              onClick={() => router.back()}
              className="flex h-10 w-10 items-center justify-center rounded-full text-forest active:bg-meadow-deep md:hidden"
              aria-label="Back"
            >
              <ArrowLeft size={22} />
            </button>
          ) : (
            <div className="w-10 md:hidden" aria-hidden />
          )}

          <div className="flex min-w-0 flex-1 items-center justify-center sm:justify-start md:flex-none">
            <BrandLogo light={heroChrome && isHome} />
          </div>

          <nav
            className={cn(
              'hidden items-center gap-1 text-sm font-medium lg:flex',
              heroChrome && isHome ? 'text-white/80' : 'text-ink/75',
            )}
          >
            {navPlanes.map((c) => (
              <Link
                key={c.slug}
                href={`/products?category=${c.slug}`}
                className={cn(
                  'rounded-none px-3 py-1.5 transition',
                  heroChrome && isHome
                    ? 'hover:bg-white/10 hover:text-white'
                    : 'rounded-full hover:bg-meadow-deep hover:text-forest',
                )}
              >
                {c.short}
              </Link>
            ))}
            <Link
              href="/products"
              className={cn(
                'px-3 py-1.5 transition',
                heroChrome && isHome
                  ? 'hover:bg-white/10 hover:text-white'
                  : 'rounded-full hover:bg-meadow-deep hover:text-forest',
              )}
            >
              All
            </Link>
          </nav>

          <div className="flex w-10 items-center justify-end gap-0.5 sm:w-auto sm:gap-1">
            <Link
              href="/account"
              className={cn(
                'hidden h-10 items-center px-2 text-xs font-semibold sm:inline-flex',
                heroChrome && isHome
                  ? 'text-white/90 hover:bg-white/10'
                  : 'rounded-full text-forest hover:bg-meadow-deep',
              )}
            >
              Account
            </Link>
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className={cn(
                'flex h-10 w-10 items-center justify-center transition',
                heroChrome && isHome
                  ? 'text-white active:bg-white/10'
                  : 'rounded-full text-forest active:bg-meadow-deep',
                searchOpen && !heroChrome && 'bg-meadow-deep',
                searchOpen && heroChrome && isHome && 'bg-white/10',
              )}
              aria-label="Search"
            >
              <Search size={20} />
            </button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className={cn(
                'relative hidden h-10 w-10 items-center justify-center transition sm:flex',
                heroChrome && isHome
                  ? 'text-white active:bg-white/10'
                  : 'rounded-full text-forest active:bg-meadow-deep',
                bagPop && 'animate-pulse-ring',
              )}
              aria-label="Cart"
            >
              <motion.span
                key={bump}
                animate={
                  bagPop
                    ? { scale: [1, 1.35, 0.92, 1.12, 1], rotate: [0, -12, 10, -4, 0] }
                    : { scale: 1, rotate: 0 }
                }
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="inline-flex"
              >
                <ShoppingBag size={20} />
              </motion.span>
              <AnimatePresence>
                {cartCount > 0 && (
                  <motion.span
                    key={cartCount}
                    initial={{ scale: 0.5, opacity: 0, y: 4 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                    className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-sun px-1 text-caption font-bold text-forest-deep"
                  >
                    {cartCount}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        </div>

        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-forest/10 bg-meadow/80"
            >
              <form
                onSubmit={onSearch}
                className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:px-6"
              >
                <Search size={18} className="shrink-0 text-forest/60" />
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={copy.searchPlaceholder}
                  enterKeyHint="search"
                  className="w-full bg-transparent text-base outline-hidden placeholder:text-muted sm:text-sm"
                />
                <button
                  type="submit"
                  className="rounded-full bg-forest px-4 py-1.5 text-xs font-semibold text-sand"
                >
                  Search
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
      {/* Single fly-to-bag target: mobile = above Bag tab, desktop = header bag area */}
      <div
        id={CART_BAG_ID}
        aria-hidden
        className="pointer-events-none fixed z-[45] h-2 w-2 -translate-x-1/2 -translate-y-1/2 opacity-0 max-md:bottom-[calc(var(--mobile-nav-h)*0.55+var(--safe-bottom))] max-md:left-[62.5%] md:right-8 md:top-8"
      />
      <CartDrawer />
      {!heroChrome && <SunDryBurst />}
    </>
  );
}
