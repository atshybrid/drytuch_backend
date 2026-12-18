'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatInr } from '@/lib/utils';
import type { HexBeeCatalogProduct } from '../map-product';
import { HERO_MEDIA, HOLD, LAST, STEP, TRAVEL, TT, type HeroMediaSlot, type HeroStoryKey } from './heroConstants';
import { STORIES, loadLottie, runGhani } from './heroTiles.js';
import { productForStory } from './resolveHeroProduct';

function mobile() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width:760px)').matches;
}

function esc(s: string) {
  return String(s).replace(/"/g, '&quot;');
}

function mediaHTML(M: HeroMediaSlot, alt: string) {
  if (M.video) {
    return `<video class="hx-media" muted loop playsinline preload="metadata" ${M.poster ? `poster="${esc(M.poster)}"` : ''} src="${esc(M.video)}" onerror="this.remove()"></video>`;
  }
  if (M.img) {
    return `<img class="hx-media img" src="${esc(M.img)}" alt="${esc(alt)}" loading="lazy" onerror="this.remove()">`;
  }
  if (M.lottie) {
    return `<div class="hx-media" data-lottie="${esc(M.lottie)}"></div>`;
  }
  return '';
}

export type HeroCopyState = {
  eye: string;
  titleHtml: string;
  subHtml: string;
  cta: string;
  chips: string[];
  shopCat: HeroStoryKey;
};

export type HeroProductState = {
  product: HexBeeCatalogProduct | null;
  artIsPhoto: boolean;
};

export type HeroStepRow = {
  title: string;
  sub: string;
  svgHtml: string;
  mediaHtml: string;
  runAnim?: (svg: SVGSVGElement) => () => void;
};

type TimelineRefs = {
  heroRef: React.RefObject<HTMLElement | null>;
  tabsRef: React.RefObject<HTMLDivElement | null>;
  stepsRef: React.RefObject<HTMLDivElement | null>;
  lineRef: React.RefObject<SVGSVGElement | null>;
  copyRef: React.RefObject<HTMLDivElement | null>;
  cardRef: React.RefObject<HTMLDivElement | null>;
  flowRef: React.RefObject<HTMLDivElement | null>;
};

export function useHeroTimeline(
  products: HexBeeCatalogProduct[],
  productPhotos: Record<string, string> | undefined,
  refs: TimelineRefs,
) {
  const reduce =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const H = useRef({
    i: 0,
    t: 0,
    paused: false,
    inView: true,
    idx: -1,
    ready: false,
    total: 0,
    stops: [] as Array<() => void>,
  });

  const [storyIndex, setStoryIndex] = useState(0);
  const [copy, setCopy] = useState<HeroCopyState>(() => ({
    eye: STORIES[0].eye,
    titleHtml: STORIES[0].title,
    subHtml: STORIES[0].sub,
    cta: STORIES[0].cta,
    chips: STORIES[0].chips,
    shopCat: STORIES[0].key as HeroStoryKey,
  }));
  const [productState, setProductState] = useState<HeroProductState>({ product: null, artIsPhoto: false });
  const [steps, setSteps] = useState<HeroStepRow[]>([]);
  const [copyOut, setCopyOut] = useState(false);
  const [stepsEnter, setStepsEnter] = useState(true);
  const layoutGen = useRef(0);
  const mounted = useRef(false);

  const clearStops = useCallback(() => {
    H.current.stops.forEach((f) => f());
    H.current.stops = [];
  }, []);

  const paint = useCallback(
    (force = false) => {
      const { stepsRef, lineRef, cardRef, tabsRef } = refs;
      const stepsEl = stepsRef.current;
      const line = lineRef.current;
      const card = cardRef.current;
      const t = H.current.t;
      let idx: number;
      let f = 0;
      if (t < STEP * 3) {
        idx = Math.floor(t / STEP);
        const l = t - idx * STEP;
        f = l < STEP - TRAVEL ? 0 : (l - (STEP - TRAVEL)) / TRAVEL;
      } else {
        idx = 3;
      }
      const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
      const len = Math.min(H.current.total, ((idx + e) / 3) * H.current.total);
      const pr = line?.querySelector('#hxProg') as SVGPathElement | null;
      const dp = line?.querySelector('#hxDrop') as SVGCircleElement | null;
      if (pr && H.current.total) {
        pr.style.strokeDashoffset = String(H.current.total - len);
        const pt = pr.getPointAtLength(len);
        dp?.setAttribute('cx', pt.x.toFixed(1));
        dp?.setAttribute('cy', pt.y.toFixed(1));
      }
      const ready = t >= STEP * 3 + LAST;
      if (idx !== H.current.idx || ready !== H.current.ready || force) {
        H.current.idx = idx;
        H.current.ready = ready;
        if (stepsEl) {
          [...stepsEl.children].forEach((s, k) => {
            s.classList.toggle('active', k === idx && !ready);
            s.classList.toggle('done', k < idx || ready);
            const vd = s.querySelector('video');
            if (vd) {
              if (k === idx) {
                const pl = vd.play();
                if (pl) pl.catch(() => {});
              } else {
                vd.pause();
              }
            }
          });
        }
        line?.querySelectorAll('.hx-node').forEach((n, k) => {
          n.classList.toggle('active', k === idx && !ready);
          n.classList.toggle('done', k < idx || ready);
        });
        card?.classList.toggle('ready', ready);
      }
      const tabBar = tabsRef.current?.children[H.current.i];
      const bar = tabBar?.querySelector('.bar') as HTMLElement | null;
      if (bar) bar.style.width = `${Math.min(100, (t / TT) * 100)}%`;
    },
    [refs],
  );

  const layout = useCallback(() => {
    const { stepsRef, lineRef } = refs;
    const stepsEl = stepsRef.current;
    const line = lineRef.current;
    const st = stepsEl ? [...stepsEl.children] : [];
    if (!st.length || !line) return;
    const m = mobile();
    const lift = m ? 12 : 24;
    const r = m ? 10 : 14;
    const pts = st.map((s) => [
      (s as HTMLElement).offsetLeft + (s as HTMLElement).offsetWidth / 2,
      (s as HTMLElement).offsetTop,
    ]);
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let k = 1; k < pts.length; k++) {
      const [x0, y0] = pts[k - 1];
      const [x1, y1] = pts[k];
      const dx = x1 - x0;
      d += ` C${x0 + dx * 0.4} ${y0 - lift} ${x1 - dx * 0.4} ${y1 - lift} ${x1} ${y1}`;
    }
    line.innerHTML =
      `<path class="hx-dash" d="${d}" fill="none" stroke="rgba(58,34,16,.25)" stroke-width="3" stroke-dasharray="5 7" stroke-linecap="round"/><path id="hxProg" d="${d}" fill="none" stroke="#F4A916" stroke-width="4" stroke-linecap="round"/>` +
      pts
        .map(
          (p, k) =>
            `<g class="hx-node"><circle cx="${p[0]}" cy="${p[1]}" r="${r}"/><text x="${p[0]}" y="${p[1] + (m ? 3.5 : 4.5)}" text-anchor="middle">${k + 1}</text></g>`,
        )
        .join('') +
      `<circle id="hxDrop" r="${m ? 5 : 7}" cx="${pts[0][0]}" cy="${pts[0][1]}"/>`;
    const pr = line.querySelector('#hxProg') as SVGPathElement;
    H.current.total = pr.getTotalLength();
    pr.style.strokeDasharray = String(H.current.total);
    pr.style.strokeDashoffset = String(H.current.total);
    H.current.idx = -1;
    paint(true);
  }, [paint, refs]);

  const applyStoryContent = useCallback(
    (i: number, first: boolean) => {
      i = (i + STORIES.length) % STORIES.length;
      H.current.i = i;
      H.current.t = 0;
      H.current.idx = -1;
      H.current.ready = false;
      setStoryIndex(i);

      const S = STORIES[i];
      const key = S.key as HeroStoryKey;
      const p = productForStory(products, key, S.v);

      const fill = () => {
        setCopy({
          eye: S.eye,
          titleHtml: S.title,
          subHtml: S.sub,
          cta: S.cta,
          chips: S.chips,
          shopCat: key,
        });
        if (p) {
          const photo = productPhotos?.[p.id] ?? p.image;
          setProductState({
            product: p,
            artIsPhoto: Boolean(photo),
          });
        } else {
          setProductState({ product: null, artIsPhoto: false });
        }
      };

      if (first) fill();
      else {
        setCopyOut(true);
        window.setTimeout(() => {
          fill();
          setCopyOut(false);
        }, 300);
      }

      const card = refs.cardRef.current;
      const hero = refs.heroRef.current;
      card?.classList.remove('ready', 'pop');
      if (card) void card.offsetWidth;
      card?.classList.add('pop');
      hero?.setAttribute('data-story', key);
      refs.tabsRef.current?.querySelectorAll('.hx-tab').forEach((b, k) => {
        b.classList.toggle('on', k === i);
        b.setAttribute('aria-selected', k === i ? 'true' : 'false');
        const bar = b.querySelector('.bar') as HTMLElement | null;
        if (bar) bar.style.width = '0';
      });
      refs.heroRef.current?.querySelectorAll('.hx-bg').forEach((b) => {
        b.classList.toggle('on', (b as HTMLElement).dataset.s === key);
      });

      clearStops();
      setStepsEnter(false);
      requestAnimationFrame(() => {
        const media = HERO_MEDIA[key] || [];
        const rows: HeroStepRow[] = S.steps.map((st, k) => {
          const svgKey = `hx${i}${k}`;
          const anim = st[3];
          return {
            title: st[0],
            sub: st[1],
            svgHtml: st[2](svgKey),
            mediaHtml: mediaHTML(media[k] || {}, st[0]),
            runAnim: anim
              ? (svg: SVGSVGElement) => anim(svg, svgKey)
              : undefined,
          };
        });
        setSteps(rows);
        setStepsEnter(true);
        layoutGen.current += 1;
      });

      if (reduce) {
        H.current.t = TT - 0.01;
        requestAnimationFrame(() => paint(true));
      }
    },
    [clearStops, paint, productPhotos, products, reduce, refs],
  );

  const setStory = useCallback(
    (i: number, first = false) => {
      applyStoryContent(i, first);
    },
    [applyStoryContent],
  );

  const jumpToStep = useCallback(
    (k: number) => {
      H.current.t = k * STEP;
      paint(true);
    },
    [paint],
  );

  useLayoutEffect(() => {
    if (!steps.length) return;
    const gen = layoutGen.current;
    const id = requestAnimationFrame(() => {
      if (gen !== layoutGen.current) return;
      layout();
      const { stepsRef } = refs;
      const stepsEl = stepsRef.current;
      if (!stepsEl) return;
      clearStops();
      [...stepsEl.children].forEach((el, k) => {
        const row = steps[k];
        if (row?.runAnim) {
          const svg = el.querySelector('svg');
          if (svg) H.current.stops.push(row.runAnim(svg));
        }
      });
      stepsEl.querySelectorAll('[data-lottie]').forEach((el) => {
        loadLottie()
          .then((L) => {
            const an = L.loadAnimation({
              container: el,
              renderer: 'svg',
              loop: true,
              autoplay: true,
              path: (el as HTMLElement).dataset.lottie,
            });
            an.addEventListener('data_failed', () => el.remove());
            H.current.stops.push(() => an.destroy());
          })
          .catch(() => el.remove());
      });
    });
    return () => cancelAnimationFrame(id);
  }, [clearStops, layout, refs, steps]);

  useEffect(() => {
    const { flowRef, heroRef } = refs;
    const flow = flowRef.current;
    const hero = heroRef.current;
    if (!flow || !hero) return;

    const onEnter = () => {
      if (window.matchMedia('(hover:hover)').matches) H.current.paused = true;
    };
    const onLeave = () => {
      H.current.paused = false;
    };
    flow.addEventListener('mouseenter', onEnter);
    flow.addEventListener('mouseleave', onLeave);

    const io = new IntersectionObserver(
      (es) => {
        H.current.inView = es[0]?.isIntersecting ?? true;
      },
      { threshold: 0.2 },
    );
    io.observe(hero);

    let rt: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(rt);
      rt = setTimeout(layout, 120);
    };
    window.addEventListener('resize', onResize);
    if (document.fonts?.ready) void document.fonts.ready.then(layout);

    let lt = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(100, now - lt) / 1000;
      lt = now;
      if (!reduce && !H.current.paused && H.current.inView && !document.hidden) {
        H.current.t += dt;
        if (H.current.t >= TT) {
          applyStoryContent(H.current.i + 1, false);
        } else {
          paint();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      flow.removeEventListener('mouseenter', onEnter);
      flow.removeEventListener('mouseleave', onLeave);
      io.disconnect();
      window.removeEventListener('resize', onResize);
      clearTimeout(rt);
      cancelAnimationFrame(raf);
      clearStops();
    };
  }, [applyStoryContent, clearStops, layout, paint, reduce, refs]);

  useEffect(() => {
    if (products.length === 0) return;
    if (!mounted.current) {
      mounted.current = true;
      setStory(0, true);
      return;
    }
    applyStoryContent(H.current.i, true);
  }, [products, applyStoryContent, setStory]);

  return {
    storyIndex,
    storyKey: STORIES[storyIndex]?.key as HeroStoryKey,
    copy,
    copyOut,
    productState,
    steps,
    stepsEnter,
    setStory,
    jumpToStep,
    formatPrice: (n: number) => formatInr(n),
  };
}
