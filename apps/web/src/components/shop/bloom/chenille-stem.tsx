'use client';

import { cn } from '@/lib/utils';

/**
 * Pipe-cleaner (chenille) stem — the Bloom skin's signature mark.
 * A thick round-capped core plus a dashed "fuzz" stroke on the same path.
 * `progress` (0–1) reveals the stem; omit it for a one-time draw-in on mount.
 */
export function ChenilleStem({
  d,
  viewBox,
  color = 'var(--bloom-stem)',
  width = 7,
  progress,
  className,
}: {
  d: string;
  viewBox: string;
  color?: string;
  width?: number;
  progress?: number;
  className?: string;
}) {
  const controlled = typeof progress === 'number';
  const offset = controlled ? 1 - Math.min(1, Math.max(0, progress)) : undefined;
  return (
    <svg viewBox={viewBox} fill="none" aria-hidden className={cn('overflow-visible', className)}>
      <path
        d={d}
        pathLength={1}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(!controlled && 'bloom-draw')}
        style={controlled ? { strokeDasharray: 1, strokeDashoffset: offset, transition: 'stroke-dashoffset 500ms ease' } : undefined}
      />
      <path
        d={d}
        stroke={color}
        strokeWidth={width + 6}
        strokeLinecap="round"
        strokeDasharray="0.6 3.2"
        opacity={0.28}
        className={cn(!controlled && 'bloom-fade-in')}
        style={controlled ? { opacity: 0.28 * Math.min(1, Math.max(0, progress) * 1.2) } : undefined}
      />
    </svg>
  );
}

/** Five looped petals — how a pipe-cleaner flower is actually bent. */
export function ChenilleFlower({
  color = 'var(--bloom-rose)',
  center = 'var(--bloom-butter)',
  className,
}: {
  color?: string;
  center?: string;
  className?: string;
}) {
  const petals = [0, 72, 144, 216, 288];
  return (
    <svg viewBox="-30 -30 60 60" aria-hidden className={className}>
      {petals.map((r) => (
        <ellipse
          key={r}
          cx="0"
          cy="-13"
          rx="7.5"
          ry="13"
          transform={`rotate(${r})`}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
        />
      ))}
      <circle r="6" fill={center} />
    </svg>
  );
}
