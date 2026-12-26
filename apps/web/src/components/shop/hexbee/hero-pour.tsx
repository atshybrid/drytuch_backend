'use client';

import { useEffect, useRef } from 'react';
import { BeeStop } from './bee/bee-journey';

/**
 * The hero picture: honey runs from the comb and fills the jar while bees walk on the comb.
 * Everything is placed in the 800 x 1000 frame of the Blender camera (packs.py, jar_* and frame_comb),
 * so `at()` below gives the exact spot of a point on the jar.
 */
const W = 800;
const H = 1000;
/** The part of the frame that the canvas covers. */
const BOX = { x: 230, y: 300, w: 340, h: 600 };
/** Where jar-full.webp sits in the frame. */
const FULL = { x: 230, y: 380, w: 340, h: 520 };
/** Half the width of the jar. */
const GLASS = 163;
/** Where the honey leaves the comb (behind the drop at its tip). */
const TIP = 312;
const JAR = { r: 0.745, floor: 0.085, top: 1.507 };
const CAM = { y: -11.2, z: 2.75, aim: 1.78, zoom: (84 / 36) * 1000 };
const START = 0.7;
const FALL = 0.6;
const FILL = 7;

/** World point to picture point. */
function at(x: number, y: number, z: number): [number, number] {
  const len = Math.hypot(CAM.y, CAM.aim - CAM.z);
  const fy = -CAM.y / len;
  const fz = (CAM.aim - CAM.z) / len;
  const dy = y - CAM.y;
  const dz = z - CAM.z;
  const k = CAM.zoom / (dy * fy + dz * fz);
  return [W / 2 + x * k, H / 2 - (dz * fy - dy * fz) * k];
}

type Walker = { x: number; y: number; a: number; tx: number; ty: number; rest: number; step: number };
/** x, y in the frame, and the way it faces in degrees. */
const WALKERS: [number, number, number][] = [
  [232, 128, 20],
  [330, 196, -60],
  [420, 118, 175],
  [586, 126, 120],
  [300, 252, 15],
];
const MAIN = { x: 508, y: 205 };

/** Stay on the comb. */
const onComb = (x: number, y: number) => y > 92 && y < 268 && Math.abs(x - 400) < 262 * Math.sqrt(1 - ((y - 75) / 250) ** 2) - 34;

export function HeroPour() {
  const box = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = box.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!root || !canvas || !ctx) return;
    // Reduced motion: the picture is already the full jar.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let alive = true;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let unit = 1; // css px per frame unit
    let scale = 1; // canvas px per frame unit
    let idle = false;
    const full = new Image();
    const empty = new Image();
    full.src = '/hexbee/hero/jar-full.webp';
    empty.src = '/hexbee/hero/jar-empty.webp';

    const els = [...root.querySelectorAll<HTMLElement>('.hb-walker:not(.is-main)')];
    const bees: Walker[] = WALKERS.map(([x, y, a], i) => ({ x, y, a: (a * Math.PI) / 180, tx: x, ty: y, rest: 0.4 + i * 0.7, step: i }));

    const measure = () => {
      unit = root.clientWidth / W;
      scale = unit * Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(BOX.w * scale);
      canvas.height = Math.round(BOX.h * scale);
      idle = false;
    };

    // ---- the jar ----
    const labelPath = () => {
      ctx.beginPath();
      for (const [z, dir] of [[1.09, 1], [0.415, -1]] as const) {
        for (let d = -57; d <= 57; d += 6) {
          const a = (d * dir * Math.PI) / 180;
          ctx.lineTo(...at(0.822 * Math.sin(a), -0.822 * Math.cos(a), z));
        }
      }
      ctx.closePath();
    };

    const thread = (y0: number, y1: number, thin: number) => {
      if (y1 - y0 < 1) return;
      const c = W / 2;
      const w = (y: number) => {
        const d = (y - TIP) / 60;
        return (5 + 4 * Math.exp(-d * 1.4)) * thin * (1 + 0.1 * Math.sin(y * 0.045 - clock * 8));
      };
      const sway = (y: number) => Math.sin(clock * 1.7 + y * 0.006) * Math.min(1, (y - TIP) / 200) * 1.8;
      ctx.beginPath();
      for (let y = y0; y < y1; y += 8) ctx.lineTo(c + sway(y) - w(y), y);
      const r = w(y1) * 1.15;
      ctx.lineTo(c + sway(y1) - r, y1 - r);
      ctx.quadraticCurveTo(c + sway(y1) - r, y1 + r * 0.6, c + sway(y1), y1 + r * 0.6);
      ctx.quadraticCurveTo(c + sway(y1) + r, y1 + r * 0.6, c + sway(y1) + r, y1 - r);
      for (let y = y1; y > y0; y -= 8) ctx.lineTo(c + sway(y) + w(y), y);
      ctx.closePath();
      const g = ctx.createLinearGradient(c - 9, 0, c + 9, 0);
      g.addColorStop(0, '#a85400');
      g.addColorStop(0.3, '#f59b12');
      g.addColorStop(0.42, '#ffe08a');
      g.addColorStop(0.55, '#f9a51a');
      g.addColorStop(1, '#9c4a00');
      ctx.fillStyle = g;
      ctx.fill();
    };

    const ripple = (cy: number, k: number, strength: number) => {
      const c = W / 2;
      for (const shift of [0, 0.5]) {
        const p = (k + shift) % 1;
        ctx.strokeStyle = `rgba(255, 226, 140, ${(0.55 * (1 - p) * strength).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(c, cy, 14 + 70 * p, (14 + 70 * p) * 0.13, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(250, 170, 40, ${strength})`;
      ctx.beginPath();
      ctx.ellipse(c, cy, 20 * strength, 5 * strength, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawJar = () => {
      const t = clock - START;
      const level = Math.min(1, Math.max(0, (t - FALL) / FILL));
      const after = t - FALL - FILL;
      const z = JAR.floor + (JAR.top - JAR.floor) * level;
      const [side, cy] = at(JAR.r, 0, z);
      const rx = side - W / 2;
      const front = at(0, -JAR.r, z)[1] - cy;
      const back = cy - at(0, JAR.r, z)[1];
      const c = W / 2;
      const base = 853;

      // once full: a slow drop now and then
      const drip = after > 1.6 ? (after - 1.6) % 4.2 : -1;
      const quiet = drip > 2.9;
      if (quiet && idle) return;
      idle = quiet;

      ctx.setTransform(scale, 0, 0, scale, -BOX.x * scale, -BOX.y * scale);
      ctx.clearRect(BOX.x, BOX.y, BOX.w, BOX.h);

      if (level > 0) {
        const done = Math.min(1, Math.max(0, after / 0.7));
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(c - GLASS, cy);
        ctx.lineTo(c - rx, cy);
        ctx.ellipse(c, cy, rx, front, 0, Math.PI, 0, true);
        ctx.lineTo(c + GLASS, cy);
        ctx.lineTo(c + GLASS, base);
        ctx.ellipse(c, base, GLASS, 36, 0, 0, Math.PI);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(full, FULL.x, FULL.y, FULL.w, FULL.h);
        ctx.restore();
        if (done < 1) {
          ctx.globalAlpha = 1 - done;
          ctx.beginPath();
          ctx.ellipse(c, cy, rx, back, 0, Math.PI, 0);
          ctx.ellipse(c, cy, rx, front, 0, 0, Math.PI);
          const g = ctx.createLinearGradient(0, cy - back, 0, cy + front);
          g.addColorStop(0, '#d98412');
          g.addColorStop(0.5, '#f7ab2c');
          g.addColorStop(1, '#ffd070');
          ctx.fillStyle = g;
          ctx.fill();
          ctx.strokeStyle = 'rgba(126, 58, 0, 0.5)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (done > 0) {
          ctx.save();
          ctx.globalAlpha = done;
          ctx.beginPath();
          ctx.rect(c - GLASS, FULL.y, GLASS * 2, base - FULL.y);
          ctx.ellipse(c, base, GLASS, 36, 0, 0, Math.PI);
          ctx.clip();
          ctx.drawImage(full, FULL.x, FULL.y, FULL.w, FULL.h);
          ctx.restore();
        }
      }

      if (t > 0 && after < 0.7) {
        const floor = at(0, 0, JAR.floor)[1];
        const end = t < FALL ? TIP + (floor - TIP) * (t / FALL) ** 2 : cy;
        const start = after > 0 ? TIP + (cy - TIP) * (after / 0.7) ** 2 : TIP;
        if (level > 0) ripple(cy, (clock * 0.9) % 1, after > 0 ? 1 - after / 0.7 : 1);
        thread(start, end, Math.min(1, 0.75 + t * 0.1) * (after > 0 ? 1 - after * 0.6 : 1));
      } else if (drip >= 0 && drip < 2.9) {
        const swell = Math.min(1, drip / 1.5);
        const f = Math.max(0, drip - 1.5) / 0.5;
        const y = f > 0 ? TIP + 16 + (cy - TIP - 16) * Math.min(1, f) ** 2 : TIP + 16 * swell;
        if (f < 1) thread(f > 0 ? Math.max(TIP, y - 60 * f) : TIP - 4, y, 0.8 * swell);
        else ripple(cy, Math.min(0.49, (f - 1) * 0.28), Math.max(0, 1 - (f - 1) / 1.8));
      }

      // the label and the front of the rim are nearer than the honey
      if (empty.complete && level < 1) {
        ctx.save();
        labelPath();
        ctx.clip();
        ctx.drawImage(empty, 0, 0, W, H);
        ctx.restore();
      }
      if (empty.complete) {
        ctx.save();
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.rect(c - 26, at(0, -0.7, 2.23)[1] - 3, 52, 17);
        ctx.clip();
        ctx.drawImage(empty, 0, 0, W, H);
        ctx.restore();
      }
    };

    // ---- the bees on the comb ----
    const place = (el: HTMLElement, b: Walker) => {
      const size = el.offsetWidth;
      el.style.transform = `translate3d(${(b.x * unit - size / 2).toFixed(2)}px,${(b.y * unit - size / 2).toFixed(2)}px,0) rotate(${b.a.toFixed(3)}rad)`;
      el.style.backgroundPositionX = `${((Math.floor(b.step) % 4) * 100) / 3}%`;
    };
    const walk = (dt: number) => {
      bees.forEach((b, i) => {
        const el = els[i];
        if (!el) return;
        if (b.rest > 0) {
          b.rest -= dt;
          if (b.rest <= 0) {
            for (let n = 0; n < 12; n++) {
              const x = 400 + (Math.random() - 0.5) * 500;
              const y = 92 + Math.random() * 176;
              const free = Math.hypot(x - MAIN.x, y - MAIN.y) > 85 && bees.every((o) => o === b || Math.hypot(x - o.x, y - o.y) > 85);
              if (onComb(x, y) && free) {
                b.tx = x;
                b.ty = y;
                break;
              }
            }
          }
        } else {
          let dx = b.tx - b.x;
          let dy = b.ty - b.y;
          const far = Math.hypot(dx, dy);
          if (far < 8) b.rest = 0.8 + Math.random() * 3;
          else {
            dx /= far;
            dy /= far;
            for (const o of [...bees, MAIN]) {
              const d = Math.hypot(b.x - o.x, b.y - o.y);
              if (o === b || d > 95 || d < 0.1) continue;
              const push = ((95 - d) / 95) * 2.2;
              dx += ((b.x - o.x) / d) * push;
              dy += ((b.y - o.y) / d) * push;
            }
            const turn = Math.atan2(Math.sin(Math.atan2(dy, dx) - b.a), Math.cos(Math.atan2(dy, dx) - b.a));
            b.a += Math.max(-2.4 * dt, Math.min(2.4 * dt, turn));
            const v = 34 * Math.max(0.12, Math.cos(turn)) * dt;
            const nx = b.x + Math.cos(b.a) * v;
            const ny = b.y + Math.sin(b.a) * v;
            if (onComb(nx, ny)) {
              b.x = nx;
              b.y = ny;
            } else b.rest = 0.3;
            b.step += (v + Math.abs(turn) * dt * 8) / 7;
          }
        }
        place(el, b);
      });
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      walk(dt);
      drawJar();
    };
    let visible = false;
    const run = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (!alive || !visible || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };

    const ro = new ResizeObserver(measure);
    const io = new IntersectionObserver((es) => {
      visible = es.some((e) => e.isIntersecting);
      run();
    });
    void Promise.all([full.decode(), empty.decode()])
      .then(() => {
        if (!alive) return;
        measure();
        for (const el of els) el.style.left = el.style.top = '0';
        ro.observe(root);
        io.observe(root);
        document.addEventListener('visibilitychange', run);
      })
      .catch(() => {
        /* the still picture stays */
      });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', run);
    };
  }, []);

  return (
    <div className="hb-pour" ref={box}>
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet="/hexbee/hero/jar-still.webp" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/hexbee/hero/jar-empty.webp" alt="Honey running from a honeycomb into a jar of HexBee Wild Forest Honey" width={W} height={H} fetchPriority="high" />
      </picture>
      <canvas ref={canvasRef} width={BOX.w} height={BOX.h} aria-hidden />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/hexbee/hero/comb.webp" alt="" width={W} height={350} fetchPriority="high" className="hb-pour-comb" />
      {WALKERS.map(([x, y, a]) => (
        <i key={x} className="hb-walker" style={{ left: `${x / 8}%`, top: `${y / 10}%`, transform: `translate(-50%, -50%) rotate(${a}deg)` }} aria-hidden />
      ))}
      <BeeStop mode="comb" face="left" />
    </div>
  );
}
