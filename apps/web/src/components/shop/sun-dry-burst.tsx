'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { CART_BAG_ID, useCart, type FlyOrigin } from '@/store/cart';
import { SafeImage } from '@/components/ui/safe-image';

type Flight = {
  id: number;
  image: string | null;
  name: string | null;
  from: FlyOrigin;
  to: FlyOrigin;
};

/** Total story length — keep in sync with header bag pop delay. */
export const FLY_TO_CART_MS = 2600;

/**
 * Slow, readable story:
 * 1) Item appears · sun rises under it
 * 2) Hold — “Sun drying…”
 * 3) Arc gently into the bag
 */
export function SunDryBurst() {
  const bump = useCart((s) => s.bump);
  const name = useCart((s) => s.lastAddedName);
  const image = useCart((s) => s.lastAddedImage);
  const origin = useCart((s) => s.lastAddOrigin);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [phase, setPhase] = useState<'rise' | 'fly' | 'done'>('rise');

  useEffect(() => {
    if (bump <= 0) return;

    const bag = document.getElementById(CART_BAG_ID);
    const bagRect = bag?.getBoundingClientRect();
    const to: FlyOrigin = bagRect
      ? { x: bagRect.left + bagRect.width / 2, y: bagRect.top + bagRect.height / 2 }
      : { x: window.innerWidth - 40, y: 32 };

    const from: FlyOrigin = origin ?? {
      x: window.innerWidth / 2,
      y: window.innerHeight * 0.55,
    };

    setPhase('rise');
    setFlight({ id: bump, image, name, from, to });

    const toFly = setTimeout(() => setPhase('fly'), 1100);
    const done = setTimeout(() => {
      setPhase('done');
      setFlight(null);
    }, FLY_TO_CART_MS);

    return () => {
      clearTimeout(toFly);
      clearTimeout(done);
    };
  }, [bump, image, name, origin]);

  const midX = flight ? (flight.from.x + flight.to.x) / 2 : 0;
  const midY = flight
    ? Math.min(flight.from.y, flight.to.y) - 120
    : 0;

  return (
    <AnimatePresence>
      {flight && (
        <>
          {/* Soft dim so the motion is easy to notice */}
          <motion.div
            className="pointer-events-none fixed inset-0 z-[85] bg-forest-deep/20"
            initial={{ opacity: 0 }}
            animate={{ opacity: phase === 'rise' ? 1 : 0.35 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
          />

          <motion.div
            key={flight.id}
            className="pointer-events-none fixed left-0 top-0 z-[90]"
            initial={{
              x: flight.from.x,
              y: flight.from.y,
              scale: 0.4,
              opacity: 0,
            }}
            animate={
              phase === 'rise'
                ? {
                    x: flight.from.x,
                    y: flight.from.y - 56,
                    scale: 1.2,
                    opacity: 1,
                  }
                : {
                    x: [flight.from.x, midX, flight.to.x],
                    y: [flight.from.y - 56, midY, flight.to.y],
                    scale: [1.2, 0.85, 0.2],
                    opacity: [1, 1, 0.25],
                  }
            }
            exit={{ opacity: 0, scale: 0.05 }}
            transition={
              phase === 'rise'
                ? { duration: 0.95, ease: [0.22, 1, 0.36, 1] }
                : {
                    duration: 1.35,
                    times: [0, 0.55, 1],
                    ease: [0.4, 0, 0.2, 1],
                  }
            }
            transformTemplate={({ x, y, scale }) =>
              `translate(-50%, -50%) translate3d(${x}, ${y}, 0) scale(${scale})`
            }
          >
            <div className="relative flex h-32 w-32 flex-col items-center justify-center sm:h-36 sm:w-36">
              {/* Sun rises slowly */}
              <motion.div
                className="absolute inset-0"
                initial={{ scale: 0.15, opacity: 0, y: 28 }}
                animate={{
                  scale: phase === 'rise' ? 1.25 : 0.7,
                  opacity: phase === 'rise' ? 1 : 0.35,
                  y: phase === 'rise' ? 0 : -8,
                  rotate: phase === 'rise' ? 25 : 80,
                }}
                transition={{ duration: phase === 'rise' ? 1 : 1.2, ease: 'easeOut' }}
              >
                <div className="absolute inset-0" style={{ animation: 'sun-spin 8s linear infinite' }}>
                  {Array.from({ length: 12 }).map((_, i) => (
                    <span
                      key={i}
                      className="absolute left-1/2 top-1/2 h-[48%] w-[3px] origin-bottom rounded-full bg-linear-to-t from-sun/0 via-sun to-sun-deep"
                      style={{ transform: `translate(-50%, -100%) rotate(${i * 30}deg)` }}
                    />
                  ))}
                </div>
                <div className="absolute inset-[22%] rounded-full bg-linear-to-br from-sun via-accent to-sun-deep shadow-[0_0_36px_rgba(246,201,69,0.8)]" />
              </motion.div>

              {/* Heat lines during rise */}
              {phase === 'rise' && (
                <div className="absolute inset-x-10 bottom-2 flex justify-center gap-2">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="h-7 w-0.5 rounded-full bg-sun/85 animate-heat-rise"
                      style={{ animationDelay: `${i * 0.18}s`, animationDuration: '1.4s' }}
                    />
                  ))}
                </div>
              )}

              {/* Product */}
              <motion.div
                className="relative z-10 h-16 w-16 overflow-hidden rounded-2xl ring-[3px] ring-sand shadow-2xl sm:h-[4.5rem] sm:w-[4.5rem]"
                initial={{ y: 22, scale: 0.65 }}
                animate={{
                  y: phase === 'rise' ? -4 : 0,
                  scale: phase === 'rise' ? 1.05 : 0.95,
                }}
                transition={{ duration: 0.9, ease: 'easeOut' }}
              >
                {flight.image ? (
                  <SafeImage src={flight.image} alt={flight.name ?? ''} fill />
                ) : (
                  <div className="flex h-full items-center justify-center bg-meadow-deep text-xs font-semibold text-forest">
                    Dry
                  </div>
                )}
                <div className="absolute inset-0 bg-linear-to-t from-sun/40 to-transparent" />
              </motion.div>

              {/* Caption — only while rising so story is clear */}
              {phase === 'rise' && (
                <motion.p
                  className="absolute -bottom-9 whitespace-nowrap rounded-full bg-forest px-3 py-1 text-caption font-semibold text-sand shadow-lg"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.35, duration: 0.4 }}
                >
                  Sun drying…
                </motion.p>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
