'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import { useCart, useCartCount } from '@/store/cart';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { href: '/products?category=dry-fruits', label: 'Dry Fruits' },
  { href: '/products?category=dry-vegetables', label: 'Dehydrated' },
  { href: '/products?category=dry-meat', label: 'Dry Meat' },
  { href: '/track', label: 'Track Order' },
] as const;

function saleCountdownLabel() {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const ms = end.getTime() - Date.now();
  if (ms <= 0) return '00:00:00';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Harvest-crate ribbon + sticky nav for DryTuch / dried-foods stores. */
export function DriedFoodsNav({ showRibbon = true }: { showRibbon?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [timer, setTimer] = useState(saleCountdownLabel());
  const setCartOpen = useCart((s) => s.setOpen);
  const cartCount = useCartCount();
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });

  const brand = store?.brandName || store?.name || 'DryTuch';
  const stamp = brand.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() || 'DT';
  const isHome = pathname === '/';

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!showRibbon) return;
    const id = setInterval(() => setTimer(saleCountdownLabel()), 1000);
    return () => clearInterval(id);
  }, [showRibbon]);

  return (
    <>
      {showRibbon ? (
        <div
          className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-[var(--dt-tamarind)] px-3 py-2.5 text-center font-mono text-[0.78rem] tracking-wide text-[var(--dt-parchment)]"
          role="status"
        >
          <span>🔥</span>
          <b className="text-[var(--dt-saffron-2)]">Harvest Sale</b>
          <span>— Flat deals + Free shipping above {formatInr(store?.freeShippingMin ?? 499)}</span>
          <span>· Ends in</span>
          <span
            id="ribbonTimer"
            className="rounded-sm bg-black/25 px-2 py-0.5 font-bold"
          >
            {timer}
          </span>
        </div>
      ) : null}

      <nav
        className={cn(
          'sticky z-[59] flex items-center justify-between gap-4 border-b border-[var(--dt-parchment)]/12 px-[6vw] py-4 backdrop-blur-md',
          showRibbon ? 'top-[2.25rem]' : 'top-0 pt-safe',
          isHome
            ? 'bg-gradient-to-b from-[var(--dt-crate)] from-70% to-[var(--dt-crate)]/90'
            : 'bg-[var(--dt-crate)]/95',
        )}
      >
        <Link
          href="/"
          className="flex items-center gap-2.5 font-display text-[1.35rem] font-black tracking-wide text-[var(--dt-parchment)]"
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[var(--dt-saffron)] font-mono text-[0.72rem] font-bold text-[var(--dt-saffron)] -rotate-6"
          >
            {stamp}
          </span>
          {brand}
        </Link>

        <div className="hidden items-center gap-8 text-[0.9rem] font-medium text-[var(--dt-parchment-dim)] md:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="transition-colors hover:text-[var(--dt-saffron-2)]"
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="relative flex items-center gap-2 rounded-sm bg-[var(--dt-saffron)] px-4 py-2.5 font-mono text-[0.8rem] font-bold tracking-wide text-[var(--dt-ink)] transition hover:-translate-y-0.5 hover:bg-[var(--dt-saffron-2)]"
          >
            🧺 Bill
            {cartCount > 0 ? (
              <span
                className="absolute -right-2 -top-2 flex h-[19px] w-[19px] items-center justify-center rounded-full bg-[var(--dt-tamarind)] text-[0.65rem] font-bold text-[var(--dt-parchment)]"
              >
                {cartCount}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded border border-[var(--dt-parchment)]/30 text-[var(--dt-parchment)] md:hidden"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={20} />
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            className="fixed inset-0 z-[120] flex flex-col bg-[var(--dt-crate)] px-[6vw] py-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              className="self-end text-[var(--dt-parchment)]"
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
            >
              <X size={28} />
            </button>
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="border-b border-[var(--dt-parchment)]/10 py-4 font-display text-[1.3rem] text-[var(--dt-parchment)]"
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            <button
              type="button"
              className="mt-4 py-4 text-left font-display text-[1.3rem] text-[var(--dt-parchment)]"
              onClick={() => {
                setMenuOpen(false);
                router.push('/products');
              }}
            >
              All products
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
