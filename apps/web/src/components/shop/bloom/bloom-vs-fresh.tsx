'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { SafeImage } from '@/components/ui/safe-image';
import { ChenilleFlower } from '@/components/shop/bloom/chenille-stem';

const ROWS: Array<[string, string, string]> = [
  ['How long it lasts', '5 to 7 days', 'Years'],
  ['Care', 'Fresh water and trimming every day', 'A light dusting once a month'],
  ['Pollen and allergies', 'Pollen, and it drops leaves', 'None, safe around anyone'],
  ['Sending it to another city', 'Often arrives tired or bruised', 'Boxed, arrives exactly as made'],
  ['Colours', 'Whatever is in season', 'Any colour, even blue or rainbow'],
];

/**
 * Fresh flowers vs pipe-cleaner flowers. The one animated moment on the page:
 * when the section scrolls into view, the fresh rose wilts while the bouquet photo stays put.
 */
export function BloomVsFresh({ image, brand }: { image: string | null; brand: string }) {
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView]);

  return (
    <section
      ref={ref}
      className={`bloom-vs mx-auto mt-14 max-w-6xl px-4 md:px-8 ${inView ? 'is-in' : ''}`}
      aria-labelledby="bloom-vs"
    >
      <h2 id="bloom-vs" className="bloom-display text-[1.6rem] leading-tight md:text-[2rem]">
        Fresh flowers fade in a week.
        <br />
        These stay.
      </h2>

      <div className="mt-5 grid grid-cols-2 gap-3 md:gap-5">
        <figure className="bloom-vs-card is-fresh">
          <div className="bloom-vs-stage">
            <svg viewBox="0 0 120 150" className="h-full w-auto" aria-hidden>
              <path d="M36 150 L42 104 H78 L84 150 Z" fill="#d9e4ee" />
              <path d="M42 104 H78" stroke="#b9c9d6" strokeWidth="3" />
              <g className="vs-plant">
                <path d="M60 106 C 60 86, 58 70, 60 52" stroke="#4f8a5b" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                <path className="vs-leaf" d="M60 82 C 48 78, 44 70, 46 64 C 54 66, 60 72, 60 82 Z" fill="#5f9c69" />
                <g className="vs-head">
                  <circle cx="60" cy="44" r="13" className="vs-petal" />
                  <circle cx="51" cy="40" r="8" className="vs-petal" />
                  <circle cx="69" cy="40" r="8" className="vs-petal" />
                  <circle cx="60" cy="34" r="8" className="vs-petal" />
                  <path d="M54 44 q6 -8 12 0" stroke="rgba(0,0,0,.18)" strokeWidth="2" fill="none" />
                </g>
              </g>
              <circle className="vs-drop" cx="70" cy="50" r="5" />
            </svg>
          </div>
          <figcaption>
            <p className="font-semibold">Fresh flowers</p>
            <p className="bloom-vs-days">
              <span>Day 1</span>
              <span>Day 4</span>
              <span>Day 7</span>
            </p>
          </figcaption>
        </figure>

        <figure className="bloom-vs-card is-ours">
          <div className="bloom-vs-stage relative overflow-hidden">
            {image ? (
              <SafeImage src={image} alt={`Pipe cleaner bouquet by ${brand}`} fill />
            ) : (
              <ChenilleFlower className="h-24 w-24" />
            )}
            <span className="bloom-vs-stamp">Still like new</span>
          </div>
          <figcaption>
            <p className="font-semibold">Pipe cleaner bouquet</p>
            <p className="bloom-vs-days">
              <span>Day 1</span>
              <span>Year 1</span>
              <span>Year 5</span>
            </p>
          </figcaption>
        </figure>
      </div>

      <div className="bloom-vs-table mt-5" role="table" aria-label="Fresh flowers compared with pipe cleaner flowers">
        <div className="bloom-vs-row is-head" role="row">
          <span role="columnheader" className="sr-only">
            What matters
          </span>
          <span role="columnheader">Fresh</span>
          <span role="columnheader">Pipe cleaner</span>
        </div>
        {ROWS.map(([label, fresh, ours]) => (
          <div key={label} className="bloom-vs-row" role="row">
            <span role="rowheader" className="font-semibold">
              {label}
            </span>
            <span role="cell" className="bloom-vs-cell is-fresh">
              <X size={15} aria-hidden className="shrink-0" />
              {fresh}
            </span>
            <span role="cell" className="bloom-vs-cell is-ours">
              <Check size={15} aria-hidden className="shrink-0" />
              {ours}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
