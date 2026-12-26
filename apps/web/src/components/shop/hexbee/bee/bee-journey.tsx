'use client';

import { useEffect, useRef } from 'react';

/**
 * One bee for the whole page. It sits on the honeycomb in the hero, takes a drop of honey, follows
 * the scroll, and lands on every `[data-bee-stop="land"]` marker inside its parent. The pictures are rendered in Blender
 * (reference/hexbee-2026/render/bee.py). The canvas is small and only moves by transform.
 */

const BASE = '/hexbee/bee';
/** Width of a bee on the comb, as a share of the hero picture. */
export const COMB_BEE = 0.19;
/** Wing frames in every flying strip. */
const PHASES = 6;
/** Turning strips: side view, half turned, facing us. */
const VIEWS = ['fly_38', 'fly_66', 'fly_90'] as const;
/** Where the feet are in the landing picture, as a share of the picture size. */
const FEET = { x: 0.5, y: 0.735 };

/** The drop of honey it carries, held between the front legs in each view. */
const DROP: Record<string, [number, number]> = { fly_38: [0.69, 0.7], fly_66: [0.6, 0.71], fly_90: [0.5, 0.7] };
/** How it turns on the comb: head up, towards the cells. */
const COMB_TILT = 34;

type Stop = { x: number; y: number; land: boolean; comb: boolean; scale: number; face: 1 | -1; from: number; to: number };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * (3 - 2 * t);

function load(name: string): Promise<HTMLImageElement> {
  const im = new Image();
  im.src = `${BASE}/${name}.webp`;
  return im.decode().then(() => im);
}

export function BeeJourney() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const root = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !root || !ctx) return;
    // Reduced motion: the still bees placed at each stop stay as they are.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let alive = true;
    let raf = 0;
    let stops: Stop[] = [];
    let size = 200;
    let rootTop = 0;
    let vw = 0;
    let vh = 0;
    const strips: Partial<Record<string, HTMLImageElement>> = {};

    // position in page space, speed in screen space
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = 0;
    let heading = -1;
    let tilt = 0;
    let landed = 0; // 0 flying .. 1 sitting
    let lastScroll = 0;
    let last = 0;
    let frame = 0;
    let wingClock = 0;
    let drawn = '';
    let live = false;
    let seat: 'land' | 'walk' = 'walk'; // which sitting picture is in use
    let grow = 1; // small on the comb, full size in the air
    let honey = true; // picked up at the comb, left at the last stop

    const measure = () => {
      vw = document.documentElement.clientWidth;
      vh = window.innerHeight;
      rootTop = root.getBoundingClientRect().top + window.scrollY;
      size = clamp(vw * 0.2, 132, 270);
      const px = Math.round(size * Math.min(window.devicePixelRatio || 1, 2));
      if (canvas.width !== px) {
        canvas.width = canvas.height = px;
        drawn = '';
      }
      canvas.style.width = canvas.style.height = `${size}px`;
      stops = [...root.querySelectorAll<HTMLElement>('[data-bee-stop]')].map((el, i) => {
        const r = el.getBoundingClientRect();
        const sy = r.top + window.scrollY - rootTop;
        return {
          x: r.left,
          y: sy,
          land: el.dataset.beeStop !== 'hover',
          comb: el.dataset.beeStop === 'comb',
          scale: el.dataset.beeStop === 'comb' ? ((el.parentElement?.clientWidth ?? 0) * COMB_BEE) / size : 1,
          face: el.dataset.beeFace === 'left' ? -1 : 1,
          from: i === 0 ? -1e9 : sy - vh * 0.72,
          to: i === 0 ? Math.max(30, sy - vh * 0.42) : sy - vh * 0.3,
        };
      });
      for (let i = 1; i < stops.length; i++) {
        stops[i - 1]!.to = Math.min(stops[i - 1]!.to, stops[i]!.from - vh * 0.25);
      }
    };

    /** Where the bee should be for this scroll position. */
    const target = (s: number, now: number) => {
      let i = 0;
      while (i < stops.length - 1 && s > stops[i]!.to) i++;
      const b = stops[i]!;
      const lastStop = i === stops.length - 1;
      if (s >= b.from || i === 0) {
        if (s <= b.to || lastStop || i === 0) {
          return { x: b.x, y: b.y, stop: b, near: 1 };
        }
      }
      const a = stops[i - 1]!;
      const p = clamp((s - a.to) / (b.from - a.to), 0, 1);
      const e = ease(p);
      const ay = a.y - a.to;
      const by = b.y - b.from;
      const m = size * 0.55;
      const swing = Math.sin(p * Math.PI * 2) * Math.min(vw * 0.2, 240) * (b.x > a.x ? -1 : 1);
      const lift = Math.sin(p * Math.PI) * vh * 0.1;
      const wander = Math.sin(p * Math.PI);
      return {
        x: clamp(a.x + (b.x - a.x) * e + swing, m, vw - m) + Math.sin(now / 700) * 14 * wander,
        y: clamp(ay + (by - ay) * e - lift, vh * 0.2, vh * 0.78) + Math.cos(now / 530) * 10 * wander + s,
        stop: b,
        near: p < 0.04 || p > 0.985 ? 0.5 : 0,
      };
    };

    const draw = (view: string, phase: number, sit: number) => {
      const key = `${view}:${phase}:${sit.toFixed(2)}:${seat}:${honey}`;
      if (key === drawn) return;
      drawn = key;
      const n = canvas.width;
      ctx.clearRect(0, 0, n, n);
      const strip = strips[view] ?? strips.fly_38;
      if (strip && sit < 1) {
        const f = strip.naturalHeight;
        ctx.globalAlpha = 1 - sit;
        ctx.drawImage(strip, phase * f, 0, f, f, 0, 0, n, n);
        // a second wing position on top reads as the blur of a real wing beat
        ctx.globalAlpha = 0.45 * (1 - sit);
        ctx.drawImage(strip, ((phase + 3) % PHASES) * f, 0, f, f, 0, 0, n, n);
        if (honey) {
          const [hx, hy] = DROP[view] ?? DROP.fly_38!;
          const rad = n * 0.05;
          const g = ctx.createRadialGradient(n * hx - rad * 0.35, n * hy - rad * 0.4, 0, n * hx, n * hy, rad * 1.15);
          g.addColorStop(0, '#fff3c4');
          g.addColorStop(0.22, '#ffc53a');
          g.addColorStop(0.7, '#e88705');
          g.addColorStop(1, '#a34e00');
          ctx.globalAlpha = 1 - sit;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(n * hx, n * hy - rad * 1.45);
          ctx.bezierCurveTo(n * hx + rad * 0.5, n * hy - rad * 0.7, n * hx + rad, n * hy - rad * 0.3, n * hx + rad, n * hy + rad * 0.15);
          ctx.arc(n * hx, n * hy + rad * 0.15, rad, 0, Math.PI);
          ctx.bezierCurveTo(n * hx - rad, n * hy - rad * 0.3, n * hx - rad * 0.5, n * hy - rad * 0.7, n * hx, n * hy - rad * 1.45);
          ctx.fill();
        }
      }
      const walk = strips.walk;
      if (seat === 'walk' && walk && sit > 0) {
        const f = walk.naturalHeight;
        ctx.globalAlpha = sit;
        ctx.drawImage(walk, 0, 0, f, f, 0, 0, n, n);
      }
      const rest = seat === 'land' ? strips.land : undefined;
      if (rest && sit > 0) {
        ctx.globalAlpha = sit;
        // soft shadow where the feet touch
        ctx.save();
        ctx.translate(n * 0.5, n * FEET.y);
        ctx.scale(1, 0.26);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, n * 0.36);
        g.addColorStop(0, 'rgba(56, 18, 10, 0.42)');
        g.addColorStop(1, 'rgba(56, 18, 10, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(-n / 2, -n / 2, n, n);
        ctx.restore();
        ctx.drawImage(rest, 0, 0, n, n);
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = clamp((now - last) / 1000, 0.001, 0.05);
      last = now;
      const s = window.scrollY - rootTop;
      const t = target(s, now);
      const stop = t.stop;
      const wantSit = stop.land && t.near === 1;

      if (wantSit) seat = stop.comb ? 'walk' : 'land';

      // While flying the bee stays with the screen; once sitting it stays with the page.
      if (landed < 1) y += (s - lastScroll) * (wantSit ? 0 : 1);
      lastScroll = s;

      const hover = 1 - landed;
      const tx = t.x + (stop.land ? 0 : Math.sin(now / 900) * 9);
      const ty = t.y + (stop.land ? 0 : Math.sin(now / 620) * 8);
      const k = 20;
      const damp = 7.6;
      vx += ((tx - x) * k - vx * damp) * dt;
      vy += ((ty - y) * k - vy * damp) * dt;
      x += vx * dt;
      y += vy * dt;

      const dist = Math.hypot(tx - x, ty - y);
      const sitNow = wantSit && dist < 7 && Boolean(strips[seat]);
      landed = clamp(landed + (sitNow || (landed > 0 && wantSit && dist < 30) ? dt : -dt) * 6, 0, 1);
      if (landed === 1) honey = stop.comb || (honey && stop !== stops[stops.length - 1]);
      grow += ((wantSit ? stop.scale : 1) - grow) * Math.min(1, dt * 4);

      const face = Math.abs(vx) > 46 ? Math.sign(vx) : dist < 130 ? stop.face : Math.sign(heading) || 1;
      heading = clamp(heading + Math.sign(face - heading) * Math.min(Math.abs(face - heading), dt * 5.5), -1, 1);
      const lean = clamp(vy / 60, -9, 9) * Math.sign(heading) + clamp(vx / 45, -10, 10);
      const rest = seat === 'walk' ? (COMB_TILT + Math.sin(now / 700) * 4 + Math.sin(now / 170) * 1.2) * landed : 0;
      tilt += (lean * hover + rest - tilt) * Math.min(1, dt * 7);

      const onScreen = y - s > -size && y - s < vh + size;
      canvas.style.visibility = onScreen ? 'visible' : 'hidden';
      if (!onScreen) return;

      const turn = Math.abs(heading);
      const view = landed > 0 || turn > 0.72 ? VIEWS[0] : turn > 0.3 ? VIEWS[1] : VIEWS[2];
      wingClock += dt;
      if (wingClock > 0.032) {
        wingClock = 0;
        frame = (frame + 1) % PHASES;
      }
      draw(view, landed === 1 ? 0 : frame, ease(landed));

      // the anchor is the body centre in flight and the feet when sitting
      const feet = seat === 'land' ? landed : 0;
      const fx = 0.5 * (1 - feet) + FEET.x * feet;
      const fy = 0.5 + (FEET.y - 0.5) * feet;
      const breathe = landed === 1 ? Math.sin(now / 420) * 0.7 : 0;
      canvas.style.transform = `translate3d(${(x - size * fx).toFixed(2)}px,${(y - size * fy).toFixed(2)}px,0) rotate(${(tilt + breathe).toFixed(2)}deg) scale(${(heading < 0 ? -grow : grow).toFixed(3)},${grow.toFixed(3)})`;
      // swap out the still bee only once this one is on the page
      if (!live) {
        live = true;
        root.classList.add('bee-live');
      }
    };

    const start = () => {
      if (raf || !alive || !strips.fly_38) return;
      last = performance.now();
      lastScroll = window.scrollY - rootTop;
      raf = requestAnimationFrame(tick);
    };
    const pause = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    measure();
    const io = new IntersectionObserver((es) => (es.some((e) => e.isIntersecting) ? start() : pause()), { rootMargin: '200px' });
    const ro = new ResizeObserver(measure);
    const onVisible = () => (document.hidden ? pause() : start());

    void load('fly_38')
      .then(async (im) => {
        if (!alive) return;
        strips.fly_38 = im;
        measure();
        const s = window.scrollY - rootTop;
        const t = target(s, 0);
        x = t.x;
        y = t.y;
        heading = t.stop.face;
        const first = await load('walk').catch(() => null);
        if (!alive) return;
        if (first) strips.walk = first;
        if (first && t.near === 1 && t.stop.comb) {
          landed = 1;
          grow = t.stop.scale;
          tilt = COMB_TILT;
        }
        io.observe(root);
        ro.observe(root);
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('resize', measure);
        for (const name of ['land', 'fly_66', 'fly_90']) {
          const im2 = await load(name).catch(() => null);
          if (im2) strips[name] = im2;
        }
      })
      .catch(() => {
        /* the still bee stays in the hero */
      });

    return () => {
      alive = false;
      pause();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('resize', measure);
      root.classList.remove('bee-live');
    };
  }, []);

  return <canvas ref={ref} className="hb-bee" width={10} height={10} aria-hidden />;
}

/** Marks a stop, and shows a still bee there until (or instead of) the moving one. */
export function BeeStop({ mode, face, still }: { mode: 'hover' | 'land' | 'comb'; face: 'left' | 'right'; still?: 'always' | 'reduced' }) {
  return (
    <span className="hb-stop" data-bee-stop={mode} data-bee-face={face} aria-hidden>
      {mode === 'comb' ? <i className="hb-walker is-main" /> : null}
      {still && mode !== 'comb' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`${BASE}/${mode === 'land' ? 'land' : 'still'}.webp`}
          alt=""
          width={270}
          height={270}
          loading={still === 'always' ? 'eager' : 'lazy'}
          className={`hb-still is-${still} is-${mode} faces-${face}`}
        />
      ) : null}
    </span>
  );
}
