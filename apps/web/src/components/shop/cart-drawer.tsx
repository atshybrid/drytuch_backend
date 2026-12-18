'use client';

import Link from 'next/link';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useCart, cartLineKey } from '@/store/cart';
import { formatInr } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';
import { motion, AnimatePresence } from 'framer-motion';
import { storeApi } from '@/lib/api/store';
import { themeIdForStore } from '@/lib/store-theme';
import { cn } from '@/lib/utils';

export function CartDrawer() {
  const { open, setOpen, items, setQty, remove, subtotal } = useCart();
  const total = subtotal();
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const isCrate = themeIdForStore(store) === 'dried-foods';
  const brand = store?.brandName || store?.name || 'Shop';
  const freeMin = store?.freeShippingMin ?? 499;
  const progress = Math.min(100, (total / freeMin) * 100);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Close cart"
            className={cn('fixed inset-0 z-50', isCrate ? 'bg-black/55' : 'bg-ink/45')}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />

          {/* Mobile: bottom sheet */}
          <motion.aside
            className={cn(
              'fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-[1.75rem] shadow-2xl md:hidden',
              isCrate
                ? 'bg-[repeating-linear-gradient(#F3E8D2,#F3E8D2_27px,#E9DBBB_28px)] text-[var(--dt-ink)]'
                : 'bg-sand',
            )}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
          >
            {!isCrate ? (
              <>
                <div className="flex flex-col items-center pt-2">
                  <span className="h-1 w-10 rounded-full bg-forest/20" />
                </div>
                <div className="flex items-center justify-between px-5 pb-3 pt-2">
                  <h2 className="text-[17px] font-bold text-forest">Your bag</h2>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-meadow text-forest"
                  >
                    <X size={18} />
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center pt-2">
                <span className="h-1 w-10 rounded-full bg-[var(--dt-ink)]/20" />
              </div>
            )}
            <CartBody
              items={items}
              total={total}
              setQty={setQty}
              remove={remove}
              setOpen={setOpen}
              sheet
              crate={isCrate}
              brand={brand}
              freeMin={freeMin}
              progress={progress}
            />
          </motion.aside>

          {/* Desktop: side drawer */}
          <motion.aside
            className={cn(
              'fixed right-0 top-0 z-50 hidden h-dvh w-full max-w-md flex-col shadow-2xl pt-safe md:flex',
              isCrate
                ? 'bg-[repeating-linear-gradient(#F3E8D2,#F3E8D2_27px,#E9DBBB_28px)] text-[var(--dt-ink)]'
                : 'bg-sand',
            )}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
          >
            {!isCrate ? (
              <div className="flex items-center justify-between border-b border-forest/10 px-5 py-4">
                <h2 className="font-display text-xl text-forest">Your bag</h2>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-2 hover:bg-forest/5"
                >
                  <X size={20} />
                </button>
              </div>
            ) : null}
            <CartBody
              items={items}
              total={total}
              setQty={setQty}
              remove={remove}
              setOpen={setOpen}
              crate={isCrate}
              brand={brand}
              freeMin={freeMin}
              progress={progress}
            />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function CartBody({
  items,
  total,
  setQty,
  remove,
  setOpen,
  sheet = false,
  crate = false,
  brand = 'Shop',
  freeMin = 499,
  progress = 0,
}: {
  items: ReturnType<typeof useCart.getState>['items'];
  total: number;
  setQty: (id: string, q: number) => void;
  remove: (id: string) => void;
  setOpen: (v: boolean) => void;
  sheet?: boolean;
  crate?: boolean;
  brand?: string;
  freeMin?: number;
  progress?: number;
}) {
  const remaining = Math.max(0, freeMin - total);

  return (
    <>
      {crate ? (
        <div className="relative border-b-2 border-dashed border-[var(--dt-ink)]/35 px-6 pb-3 pt-6 text-center">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute right-5 top-4 text-xl"
            aria-label="Close"
          >
            <X size={20} />
          </button>
          <p className="font-display text-xl font-black tracking-wide">{brand}</p>
          <p className="mt-1 font-mono text-[0.66rem] uppercase tracking-widest text-[#6b5a3f]">
            Your bill · receipt style
          </p>
          {items.length > 0 ? (
            <div className="mt-3 px-2">
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--dt-ink)]/15">
                <div
                  className="h-full bg-[var(--dt-pista)] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-1.5 font-mono text-[0.68rem] text-[#4a3c28]">
                {remaining > 0
                  ? `Add ${formatInr(remaining)} more for free shipping`
                  : 'You unlocked free shipping!'}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="flex-1 overflow-y-auto px-5 py-3">
        {items.length === 0 ? (
          <div
            className={cn(
              'flex h-40 flex-col items-center justify-center gap-2 text-center',
              crate ? 'font-mono text-[#6b5a3f]' : 'text-muted',
            )}
          >
            <p className={cn('font-semibold', !crate && 'text-forest')}>Bill is empty</p>
            <p className="text-sm">Add sun-dried picks from the crate.</p>
            <Link
              href="/products"
              onClick={() => setOpen(false)}
              className="mt-2 rounded-full bg-forest px-5 py-2.5 text-sm font-medium text-sand"
            >
              Browse products
            </Link>
          </div>
        ) : (
          <ul className="space-y-3.5">
            {items.map((item) => {
              const key = cartLineKey(item);
              return (
              <li key={key} className="flex gap-3">
                <div className="relative h-[72px] w-[72px] overflow-hidden rounded-2xl bg-sand-deep">
                  {item.image ? <SafeImage src={item.image} alt={item.name} fill /> : null}
                </div>
                <div className="flex flex-1 flex-col">
                  <div className="flex justify-between gap-2">
                    <div>
                      <p className="text-[14px] font-medium leading-snug">{item.name}</p>
                      {item.customization ? (
                        <p className="mt-0.5 line-clamp-2 text-caption text-muted whitespace-pre-line">
                          {item.customization.split('\n').slice(0, 3).join(' · ')}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(key)}
                      className="text-muted active:text-danger"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <p className="mt-0.5 text-[13px] font-semibold text-forest">
                    {formatInr(item.price)}
                  </p>
                  <div className="mt-auto flex items-center gap-2">
                    <button
                      type="button"
                      className="rounded-lg border border-forest/15 p-1.5 active:bg-meadow"
                      onClick={() => setQty(key, item.quantity - 1)}
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-6 text-center text-sm font-semibold">{item.quantity}</span>
                    <button
                      type="button"
                      className="rounded-lg border border-forest/15 p-1.5 active:bg-meadow"
                      onClick={() => setQty(key, item.quantity + 1)}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              </li>
            );
            })}
          </ul>
        )}
      </div>

      {items.length > 0 && (
        <div
          className={sheet ? 'border-t border-forest/10 px-5 pt-3' : 'border-t border-forest/10 px-5 py-4'}
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <div className="mb-3 flex justify-between text-sm">
            <span className="text-muted">Subtotal</span>
            <span className="font-semibold text-forest">{formatInr(total)}</span>
          </div>
          <Link
            href="/checkout"
            onClick={() => setOpen(false)}
              className={cn(
                'flex w-full items-center justify-center rounded-full py-3.5 text-sm font-semibold active:scale-[0.98]',
                crate
                  ? 'bg-[var(--dt-tamarind)] text-[var(--dt-parchment)]'
                  : 'bg-forest text-sand',
              )}
          >
            Checkout
          </Link>
        </div>
      )}
    </>
  );
}
