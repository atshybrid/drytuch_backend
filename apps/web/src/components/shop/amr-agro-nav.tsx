'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Heart,
  Menu,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import { BrandLogo } from '@/components/shop/brand-logo';
import { useCart, useCartCount, CART_BAG_ID } from '@/store/cart';
import { cn } from '@/lib/utils';
import { amrSectionEnabled } from '@/components/shop/amr-home-sections';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/#natural', label: 'Natural' },
  { href: '/products', label: 'Shop' },
  { href: '/#farmers', label: 'Farmers' },
  { href: '/#contact', label: 'Contact' },
] as const;

const NAV_OPTIONAL = [
  { key: 'recipes' as const, href: '/#recipes', label: 'Recipes' },
] as const;

/** Transparent → sticky glass nav for AMR Agro spice brand. */
export function AmrAgroNav({ appStyleHome = false }: { appStyleHome?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const setCartOpen = useCart((s) => s.setOpen);
  const cartCount = useCartCount();
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const isHome = pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    setSearchOpen(false);
    router.push(term ? `/products?search=${encodeURIComponent(term)}` : '/products');
  }

  const light = isHome && !scrolled && !appStyleHome;

  return (
    <>
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-50 pt-safe transition-all duration-300',
          scrolled || !isHome
            ? 'border-b border-ink/8 bg-sand/92 shadow-[0_8px_30px_-18px_rgba(19,36,24,0.35)] backdrop-blur-xl'
            : 'border-transparent bg-transparent',
        )}
      >
        <div className="mx-auto flex h-[4.25rem] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            className={cn(
              'inline-flex h-10 w-10 items-center justify-center lg:hidden',
              light ? 'text-white' : 'text-ink',
            )}
            aria-label="Open menu"
            onClick={() => setOpen(true)}
          >
            <Menu size={22} />
          </button>

          <Link href="/" className="shrink-0" aria-label={store?.brandName || 'AMR Agro Foods'}>
            <BrandLogo heightClass="h-9 sm:h-10" light={light} />
          </Link>

          <nav
            className={cn(
              'hidden items-center gap-1 text-[13px] font-medium tracking-wide lg:flex',
              light ? 'text-white/85' : 'text-ink/75',
            )}
            aria-label="Primary"
          >
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'px-3 py-2 transition',
                  light ? 'hover:text-white' : 'hover:text-forest',
                )}
              >
                {item.label}
              </Link>
            ))}
            {NAV_OPTIONAL.filter((item) => amrSectionEnabled(item.key)).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'px-3 py-2 transition',
                  light ? 'hover:text-white' : 'hover:text-forest',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className={cn(
                'flex h-10 w-10 items-center justify-center transition',
                light ? 'text-white/90 hover:bg-white/10' : 'text-ink hover:bg-meadow',
              )}
              aria-label="Search"
            >
              <Search size={18} />
            </button>
            <Link
              href="/account"
              className={cn(
                'hidden h-10 w-10 items-center justify-center sm:inline-flex',
                light ? 'text-white/90 hover:bg-white/10' : 'text-ink hover:bg-meadow',
              )}
              aria-label="Wishlist / account"
            >
              <Heart size={18} />
            </Link>
            <button
              type="button"
              id={CART_BAG_ID}
              onClick={() => setCartOpen(true)}
              className={cn(
                'relative flex h-10 w-10 items-center justify-center',
                light ? 'text-white/90 hover:bg-white/10' : 'text-ink hover:bg-meadow',
              )}
              aria-label="Cart"
            >
              <ShoppingBag size={18} />
              {cartCount > 0 ? (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-chilli px-1 text-2xs font-bold text-white">
                  {cartCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {searchOpen ? (
            <motion.form
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              onSubmit={onSearch}
              className="border-t border-ink/8 bg-sand px-4 py-3 sm:px-6"
            >
              <div className="mx-auto flex max-w-6xl items-center gap-2">
                <Search size={16} className="text-muted" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search chilli, turmeric, garam masala…"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted"
                  autoFocus
                  aria-label="Search products"
                />
                <button
                  type="submit"
                  className="rounded-full bg-forest px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Search
                </button>
              </div>
            </motion.form>
          ) : null}
        </AnimatePresence>
      </header>

      <AnimatePresence>
        {open ? (
          <motion.div
            className="fixed inset-0 z-[60] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              className="absolute inset-0 bg-black/45"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col bg-sand pt-safe shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-ink/8 px-4 py-4">
                <BrandLogo heightClass="h-8" />
                <button type="button" onClick={() => setOpen(false)} aria-label="Close">
                  <X size={22} />
                </button>
              </div>
              <nav className="flex flex-col gap-1 p-4 text-base font-medium text-ink">
                {[...NAV, ...NAV_OPTIONAL.filter((item) => amrSectionEnabled(item.key))].map(
                  (item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="rounded-lg px-3 py-3 hover:bg-meadow"
                    onClick={() => setOpen(false)}
                  >
                    {item.label}
                  </Link>
                ),
                )}
              </nav>
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
