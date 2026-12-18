'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { BrandLogo } from '@/components/shop/brand-logo';
import { useCart, useCartCount, CART_BAG_ID } from '@/store/cart';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/products', label: 'Shop' },
  { href: '/products?featured=true', label: 'Featured' },
  { href: '/track', label: 'Track' },
  { href: '/account', label: 'Account' },
] as const;

/** Sticky glass nav — Nish Crafts / home-decor storefront. */
export function NishCraftsNav({ transparentHome = false }: { transparentHome?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const setCartOpen = useCart((s) => s.setOpen);
  const cartCount = useCartCount();
  const isHome = pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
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

  const glass = scrolled || !isHome || !transparentHome;
  const light = isHome && !scrolled && transparentHome;

  return (
    <>
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-50 pt-safe transition-all duration-300',
          glass
            ? 'border-b border-ink/8 bg-sand/94 shadow-[0_8px_32px_-20px_rgba(26,21,18,0.35)] backdrop-blur-xl'
            : 'border-transparent bg-transparent',
        )}
      >
        <div className="mx-auto flex h-[4.25rem] max-w-6xl items-center justify-between gap-3 px-4 lg:px-8">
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

          <BrandLogo heightClass="h-8 sm:h-9" light={light} />

          <nav
            className={cn(
              'hidden items-center gap-6 text-[12px] font-semibold uppercase tracking-[0.14em] lg:flex',
              light ? 'text-white/88' : 'text-ink/75',
            )}
            aria-label="Primary"
          >
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'transition hover:opacity-100',
                  pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href.split('?')[0]!))
                    ? light
                      ? 'text-white'
                      : 'text-ink'
                    : 'opacity-70',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className={cn(
                'inline-flex h-10 w-10 items-center justify-center rounded-full transition',
                light ? 'bg-white/12 text-white' : 'bg-meadow text-ink',
              )}
              aria-label="Search"
            >
              <Search size={18} />
            </button>
            <button
              type="button"
              id={CART_BAG_ID}
              onClick={() => setCartOpen(true)}
              className={cn(
                'relative inline-flex h-10 w-10 items-center justify-center rounded-full transition',
                light ? 'bg-white/12 text-white' : 'bg-ink text-sand',
              )}
              aria-label="Open bag"
            >
              <ShoppingBag size={18} />
              {cartCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-sun px-1 text-3xs font-bold text-forest-deep">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {searchOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-ink/50 p-4 backdrop-blur-sm"
            onClick={() => setSearchOpen(false)}
          >
            <motion.form
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -12, opacity: 0 }}
              onSubmit={onSearch}
              onClick={(e) => e.stopPropagation()}
              className="mx-auto mt-[max(4rem,var(--safe-top))] max-w-lg rounded-2xl bg-sand p-4 shadow-xl"
            >
              <label className="text-2xs font-semibold uppercase tracking-[0.2em] text-muted">
                Search the collection
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Bouquets, resin art, gifts…"
                  className="flex-1 rounded-xl border-0 bg-white px-4 py-3 text-sm ring-1 ring-ink/10 outline-none focus:ring-2 focus:ring-leaf/40"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-ink px-4 py-3 text-xs font-bold uppercase tracking-widest text-sand"
                >
                  Go
                </button>
              </div>
            </motion.form>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-ink/45 lg:hidden"
            onClick={() => setOpen(false)}
          >
            <motion.nav
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-[min(86vw,320px)] flex-col bg-sand px-5 pb-safe pt-[max(1rem,var(--safe-top))]"
            >
              <div className="flex items-center justify-between">
                <BrandLogo heightClass="h-8" />
                <button type="button" aria-label="Close" onClick={() => setOpen(false)}>
                  <X size={22} />
                </button>
              </div>
              <ul className="mt-8 space-y-1">
                {NAV.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="block rounded-xl px-3 py-3 text-sm font-semibold text-ink active:bg-meadow"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
