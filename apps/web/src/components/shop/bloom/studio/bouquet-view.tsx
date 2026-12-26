'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { BouquetPainter, type Hit } from './bouquet-canvas';
import type { Design } from './design';

/** A bouquet you can turn with a finger or the arrow keys. */
export function BouquetView({
  design,
  selected = null,
  onPick,
  onReady,
  label,
  tag,
  className,
}: {
  design: Design;
  selected?: number | null;
  onPick?: (id: number | null) => void;
  onReady?: (p: BouquetPainter | null) => void;
  label: string;
  /** Small name shown under the chosen flower. */
  tag?: string | null;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const painter = useRef<BouquetPainter | null>(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const drag = useRef<{ x: number; y: number; yaw: number; moved: boolean } | null>(null);
  const [mark, setMark] = useState<Hit | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const p = new BouquetPainter(ref.current, calm);
    p.onFrame = (hits) => {
      const h = p.selected == null ? null : (hits.find((q) => q.id === p.selected) ?? null);
      setMark((old) => (old?.x === h?.x && old?.y === h?.y && old?.id === h?.id ? old : h));
    };
    painter.current = p;
    readyRef.current?.(p);
    return () => {
      readyRef.current?.(null);
      painter.current = null;
      p.destroy();
    };
  }, []);

  useEffect(() => painter.current?.setDesign(design), [design]);
  useEffect(() => painter.current?.select(selected), [selected]);

  return (
    <div className={cn('relative', className)}>
      <canvas
        ref={ref}
        role="img"
        aria-label={label}
        tabIndex={0}
        className="bloom-canvas h-full w-full"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, yaw: painter.current?.yawTo ?? 0, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          if (Math.abs(dx) > 5) d.moved = true;
          if (d.moved) painter.current?.turn(d.yaw + dx * 0.22);
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d?.moved) painter.current?.settle();
          if (!d || d.moved || !onPick) return;
          const b = e.currentTarget.getBoundingClientRect();
          onPick(painter.current?.hit(e.clientX - b.left, e.clientY - b.top) ?? null);
        }}
        onPointerCancel={() => {
          drag.current = null;
          painter.current?.settle();
        }}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowLeft' ? -28 : e.key === 'ArrowRight' ? 28 : 0;
          if (!step) return;
          e.preventDefault();
          painter.current?.turn((painter.current?.yawTo ?? 0) + step);
        }}
      />
      {mark && tag ? (
        <span className="bloom-mark" style={{ left: mark.x, top: mark.y + mark.r + 4 }} aria-hidden>
          {tag}
        </span>
      ) : null}
    </div>
  );
}
