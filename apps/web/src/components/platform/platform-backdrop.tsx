'use client';

import { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

export function FloatingOrb({
  className,
  delay = 0,
  duration = 18,
}: {
  className?: string;
  delay?: number;
  duration?: number;
}) {
  return (
    <motion.div
      className={cn('absolute rounded-full blur-3xl', className)}
      animate={{
        x: [0, 28, -18, 0],
        y: [0, -22, 14, 0],
        scale: [1, 1.08, 0.96, 1],
      }}
      transition={{ duration, delay, repeat: Infinity, ease: 'easeInOut' }}
      aria-hidden
    />
  );
}

export function PlatformBackdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#08080a] text-zinc-100">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
        aria-hidden
      />
      <FloatingOrb className="left-[-8%] top-[-10%] h-[420px] w-[420px] bg-emerald-500/25" delay={0} />
      <FloatingOrb className="right-[-5%] top-[15%] h-[360px] w-[360px] bg-amber-500/20" delay={2} duration={22} />
      <FloatingOrb className="bottom-[-8%] left-[25%] h-[380px] w-[380px] bg-violet-600/20" delay={4} duration={20} />
      <FloatingOrb className="right-[10%] bottom-[20%] h-[280px] w-[280px] bg-sky-500/15" delay={1} duration={24} />
      <div
        className="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent via-[#08080a]/30 to-[#08080a]"
        aria-hidden
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
