'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { SafeImage } from '@/components/ui/safe-image';
import { cn } from '@/lib/utils';
import { BouquetPainter } from './bouquet-canvas';
import { SCENES, encodeDesign } from './design';

const STAY = 7000;
const DESIGNS = SCENES.map((s) => s.make());

/**
 * Home page opening: loose flowers fly in and gather into a bouquet, then scatter
 * and gather again as the next one while the room changes colour.
 */
export function BouquetHero({
  live,
  photo,
  photoAlt,
  children,
}: {
  /** False when the store has the studio switched off: a plain photo is shown instead. */
  live: boolean;
  photo: string | null;
  photoAlt: string;
  children: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<BouquetPainter | null>(null);
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(true);
  const first = useRef(true);
  const drag = useRef<{ x: number; yaw: number } | null>(null);

  useEffect(() => {
    if (!live || !canvas.current) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm) setPlaying(false);
    const p = new BouquetPainter(canvas.current, calm, true);
    const wide = window.matchMedia('(min-width: 768px)');
    const place = () => {
      // beside the words on a computer, above them on a phone
      const el = canvas.current;
      const words = el?.parentElement?.querySelector('.bloom-hero-copy > div');
      const top = el && words ? (words.getBoundingClientRect().top - el.getBoundingClientRect().top) / (el.clientHeight || 1) : 0.45;
      p.frame = wide.matches ? { x: 0.5, y: 0.04, w: 0.46, h: 0.92 } : { x: 0.02, y: 0.015, w: 0.96, h: top - 0.025 };
      p.wake();
    };
    place();
    const size = new ResizeObserver(place);
    size.observe(canvas.current);
    painter.current = p;
    first.current = true;
    return () => {
      size.disconnect();
      painter.current = null;
      p.destroy();
    };
  }, [live]);

  useEffect(() => {
    const p = painter.current;
    if (!p) return;
    p.turn(0);
    if (first.current) p.setDesign(DESIGNS[scene]!);
    else p.change(DESIGNS[scene]!);
    first.current = false;
  }, [scene, live]);

  useEffect(() => {
    if (!live || !playing) return;
    // have the next one ready so it never has to wait
    const ahead = setTimeout(() => painter.current?.prepare(DESIGNS[(scene + 1) % SCENES.length]!), 2500);
    const since = Date.now();
    const next = setInterval(() => {
      if (Date.now() - since < STAY) return;
      const box = canvas.current?.getBoundingClientRect();
      const seen = !document.hidden && !!box && box.bottom > 120;
      if (seen && !drag.current && painter.current?.prepare(DESIGNS[(scene + 1) % SCENES.length]!)) {
        setScene((scene + 1) % SCENES.length);
      }
    }, 400);
    return () => {
      clearTimeout(ahead);
      clearInterval(next);
    };
  }, [live, playing, scene]);

  const now = SCENES[scene]!;

  return (
    <section className={cn('bloom-hero', live && 'is-dark')}>
      {live ? (
        <>
          {SCENES.map((s, i) => (
            <div key={s.tone} className={cn('bloom-hero-room', `is-${s.tone}`, i === scene && 'is-on')} aria-hidden />
          ))}
          <canvas
            ref={canvas}
            className="bloom-canvas"
            role="img"
            aria-label={`Handmade pipe cleaner bouquet: ${now.name}`}
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, yaw: painter.current?.yawTo ?? 0 };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (drag.current) painter.current?.turn(drag.current.yaw + (e.clientX - drag.current.x) * 0.22);
            }}
            onPointerUp={() => {
              drag.current = null;
              painter.current?.settle();
            }}
            onPointerCancel={() => {
              drag.current = null;
              painter.current?.settle();
            }}
          />
        </>
      ) : (
        <div className="absolute inset-x-6 top-4 h-[min(90vw,24rem)] overflow-hidden rounded-[28px] md:left-[54%] md:h-[88%]">
          {photo ? <SafeImage src={photo} alt={photoAlt} fill priority /> : null}
        </div>
      )}
      <div className="bloom-hero-copy mx-auto max-w-6xl px-4 md:px-8">
        <div className="md:max-w-[46%]">
          {children}
          {live ? (
            <div className="bloom-hero-scenes">
              <button
                type="button"
                className="-ml-3"
                onClick={() => setPlaying((v) => !v)}
                aria-label={playing ? 'Pause the changing bouquets' : 'Play the changing bouquets'}
              >
                {playing ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
              </button>
              {SCENES.map((s, i) => (
                <button key={s.name} type="button" aria-label={s.name} aria-current={i === scene} onClick={() => setScene(i)}>
                  <i />
                </button>
              ))}
              <Link href={`/bouquet?d=${encodeURIComponent(encodeDesign(DESIGNS[scene]!))}`}>Customise this one</Link>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
