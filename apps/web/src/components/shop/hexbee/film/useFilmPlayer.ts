'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SCENES, CH, sceneDuration } from './scenes-extract';

export { CH, SCENES };

export type FilmPlayerApi = {
  play: () => void;
  show: (index: number) => void;
};

type Options = {
  filmRef: React.RefObject<HTMLElement | null>;
  onChapterEnd?: () => void;
};

export function useFilmPlayer({ filmRef }: Options) {
  const [index, setIndex] = useState(-1);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [started, setStarted] = useState(false);
  const elapsedRef = useRef(0);
  const stopRunRef = useRef<(() => void) | null>(null);
  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const prevIndexRef = useRef(-1);

  const dur = useCallback((i: number) => sceneDuration(i), []);

  const setPausedState = useCallback((p: boolean) => {
    setPaused(p);
    const sv = svgRefs.current[index];
    if (sv) {
      if (p) sv.pauseAnimations();
      else sv.unpauseAnimations();
    }
  }, [index]);

  const show = useCallback(
    (i: number) => {
      const next = ((i % SCENES.length) + SCENES.length) % SCENES.length;
      if (stopRunRef.current) {
        stopRunRef.current();
        stopRunRef.current = null;
      }
      const prev = prevIndexRef.current;
      prevIndexRef.current = next;
      elapsedRef.current = 0;
      setIndex(next);

      svgRefs.current.forEach((s, k) => {
        if (!s) return;
        s.classList.toggle('on', k === next);
        if (k !== next && k !== prev) s.innerHTML = '';
      });
      if (prev >= 0 && prev !== next) {
        window.setTimeout(() => {
          if (prevIndexRef.current !== prev && svgRefs.current[prev]) {
            svgRefs.current[prev]!.innerHTML = '';
          }
        }, 800);
      }

      const S = SCENES[next];
      const sv = svgRefs.current[next];
      if (!sv) return;
      sv.innerHTML = `<g class="cam" style="--dur:${dur(next) / 1000}s">${S.svg(next)}</g>`;
      sv.querySelectorAll('[begin="indefinite"]').forEach((a) => {
        try {
          (a as SVGAnimationElement).beginElement();
        } catch {
          /* SMIL */
        }
      });
      if (S.run) {
        stopRunRef.current = S.run(sv, next);
      }
      if (paused) sv.pauseAnimations();
      else sv.unpauseAnimations();
    },
    [dur, paused],
  );

  useEffect(() => {
    const el = filmRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (es) => {
        const visible = es[0]?.isIntersecting ?? false;
        setInView(visible);
        if (visible && !started) {
          setStarted(true);
          show(0);
        }
      },
      { threshold: 0.35 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [filmRef, show, started]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPausedState(true);
    }
  }, [setPausedState]);

  useEffect(() => {
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (
        index >= 0 &&
        !paused &&
        inView &&
        typeof document !== 'undefined' &&
        !document.hidden
      ) {
        elapsedRef.current += dt;
        const d = dur(index);
        if (elapsedRef.current >= d) {
          show(index + 1);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [index, paused, inView, dur, show]);

  const play = useCallback(() => {
    filmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setStarted(true);
    show(0);
    setPausedState(false);
  }, [filmRef, show, setPausedState]);

  const registerSvg = useCallback((i: number, el: SVGSVGElement | null) => {
    svgRefs.current[i] = el;
  }, []);

  return {
    index,
    paused,
    show,
    play,
    setPaused: setPausedState,
    registerSvg,
    sceneCount: SCENES.length,
  };
}
