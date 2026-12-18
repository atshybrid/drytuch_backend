'use client';

import { Lottie } from 'lottie-react';
import winnieAnimation from '@/assets/animations/winnie_the_pooh.json';
import { cn } from '@/lib/utils';

export function MfgHoneyLoader({
  label = 'Loading…',
  size = 160,
  className,
  labelClassName,
}: {
  label?: string;
  size?: number;
  className?: string;
  labelClassName?: string;
}) {
  return (
    <div
      className={cn('flex flex-col items-center justify-center gap-3 py-6', className)}
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      <Lottie
        src={winnieAnimation}
        loop
        autoplay
        style={{ width: size, height: size }}
        className="pointer-events-none shrink-0"
      />
      {label ? (
        <p className={cn('text-sm font-medium text-stone-600 text-center', labelClassName)}>{label}</p>
      ) : null}
    </div>
  );
}
