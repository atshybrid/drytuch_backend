/**
 * Draws a bouquet from photo-quality pictures of real chenille fibre (made in Blender).
 * Each picture has two files: `_s` is the light, `_m` says which wire takes which colour,
 * so one set of pictures covers every colour. Plain 2D canvas, so it stays quick on phones.
 */
import { COLOURS, FLOWERS, PAPERS, RIBBONS, type Design, type FlowerType, type Stem } from './design';

const BASE = '/bloom/sprites';
/** Pictures exist from the left (0), the front (2) and the right (4). Between them they are narrowed a little. */
const TURN = 28;
const FRONT = 2;
const TIE_Y = 0;
/** Flowers are drawn a little larger than their spacing so they nestle together. */
const SCALE = 1.16;
type Sheet = HTMLCanvasElement;

const images = new Map<string, Promise<HTMLImageElement>>();
function loadImage(name: string): Promise<HTMLImageElement> {
  let p = images.get(name);
  if (!p) {
    p = new Promise<HTMLImageElement>((ok, no) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => ok(im);
      im.onerror = () => {
        images.delete(name);
        no(new Error(`Could not load ${name}`));
      };
      im.src = `${BASE}/${name}.webp`;
    });
    images.set(name, p);
  }
  return p;
}

function sheet(w: number, h: number): [Sheet, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: false })!];
}

const LIN = new Float32Array(256).map((_, i) => (i / 255) ** 2.2);
/** Light to screen value. Bright parts ease off instead of burning out to flat white. */
const SRGB = new Uint8ClampedArray(9000).map((_, i) => {
  const v = i / 4096;
  const soft = v < 0.62 ? v : 0.62 + 0.38 * (1 - Math.exp(-(v - 0.62) / 0.38));
  return Math.round(255 * soft ** (1 / 2.2));
});
const lin = (hex: string) => [1, 3, 5].map((i) => LIN[parseInt(hex.slice(i, i + 2), 16)]!) as [number, number, number];

/** Colour the grey picture: shaded fibres get deeper and richer, as dyed fibre does. */
function tint(s: HTMLImageElement, m: HTMLImageElement | null, cols: [string, string, string], deep: number, gain: number): Sheet {
  // a phone shows them smaller, so it colours half as many pixels
  const fit = window.innerWidth < 640 ? 0.7 : 1;
  const w = Math.round(s.naturalWidth * fit);
  const h = Math.round(s.naturalHeight * fit);
  const [out, ctx] = sheet(w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(s, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h);
  const [tmp, tc] = sheet(w, h);
  if (m) tc.drawImage(m, 0, 0, w, h);
  const mk = tc.getImageData(0, 0, w, h).data;
  tmp.width = 0;
  // One small table per wire colour and channel, so each pixel is only a lookup.
  const table = cols.map(lin).map((rgb) =>
    rgb.map((v) =>
      new Float32Array(256).map((_, i) => {
        const shade = LIN[i]!;
        return shade * gain * v ** (1 + deep * Math.max(0, 0.75 - shade));
      }),
    ),
  );
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    let r = m ? mk[i]! / 255 : 1;
    let g = m ? mk[i + 1]! / 255 : 0;
    let b = m ? mk[i + 2]! / 255 : 0;
    const sum = r + g + b;
    if (sum > 1) {
      r /= sum;
      g /= sum;
      b /= sum;
    }
    const rest = Math.max(0, 1 - sum) * gain;
    for (let j = 0; j < 3; j++) {
      const s0 = d[i + j]!;
      let v = rest * LIN[s0]!;
      if (r) v += r * table[0]![j]![s0]!;
      if (g) v += g * table[1]![j]![s0]!;
      if (b) v += b * table[2]![j]![s0]!;
      d[i + j] = SRGB[Math.min(SRGB.length - 1, (v * 4096) | 0)]!;
    }
  }
  ctx.putImageData(px, 0, 0);
  return out;
}

/** Tiny flat copy of a picture: stretched back up it is a soft shadow or a glow. */
function flat(src: Sheet, colour: string, size = 40): Sheet {
  const [c, x] = sheet(size, size);
  const pad = size * 0.1;
  x.drawImage(src, pad, pad, size - pad * 2, size - pad * 2);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = colour;
  x.fillRect(0, 0, size, size);
  return c;
}

/** Small full-colour copy: stretched up it looks out of focus, for flowers flying close to the eye. */
function small(src: Sheet, size = 44): Sheet {
  const [mid, m] = sheet(size * 2, size * 2);
  m.imageSmoothingQuality = 'high';
  m.drawImage(src, 0, 0, size * 2, size * 2);
  const [c, x] = sheet(size, size);
  x.imageSmoothingQuality = 'high';
  x.drawImage(mid, 0, 0, size, size);
  return c;
}

type Tinted = { img: Sheet; shadow: Sheet; glow: Sheet; soft: Sheet };
const ready = new Map<string, Tinted | 'wait' | 'fail'>();
const listeners = new Set<() => void>();
const queue: Array<() => void> = [];
let pumping = false;
/** Colour one picture at a time so the page never freezes. */
function enqueue(job: () => void) {
  queue.push(job);
  if (pumping) return;
  pumping = true;
  const step = () => {
    queue.shift()?.();
    if (queue.length) setTimeout(step, 0);
    else pumping = false;
  };
  setTimeout(step, 0);
}

function get(key: string, name: string, cols: [string, string, string], masked = true, deep = 0.5, gain = 2.05): Tinted | null {
  const hit = ready.get(key);
  if (hit) return typeof hit === 'string' ? null : hit;
  ready.set(key, 'wait');
  Promise.all([loadImage(`${name}_s`), masked ? loadImage(`${name}_m`) : null])
    .then(([s, m]) =>
      enqueue(() => {
        const img = tint(s, m, cols, deep, gain);
        ready.set(key, { img, shadow: flat(img, '#2a0d1a'), glow: flat(img, '#ffffff'), soft: small(img) });
        listeners.forEach((f) => f());
      }),
    )
    .catch(() => {
      ready.set(key, 'fail');
      // let a later visit try again, for example when the phone is back online
      setTimeout(() => ready.delete(key), 4000);
    });
  return null;
}

const mixHex = (a: string, b: string, t: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`;

function flowerSheet(type: FlowerType, color: Stem['color'], view: number) {
  const f = FLOWERS[type];
  const c = COLOURS[color][1];
  return get(`${type}.${color}.${view}`, `${type}_${view}`, [c, f.edge?.(color) ?? mixHex(c, '#ffffff', 0.35), f.mid ?? '#f4b31c']);
}
function paperSheet(layer: 'back' | 'front', paper: Design['paper'], view: number) {
  const [, p, e, t] = PAPERS[paper];
  return get(`${layer}.${paper}.${view}`, `${layer}_${view}`, [p, e, t], true, 0.6, 1.08);
}
const bowSheet = (r: Design['ribbon'], view: number) => {
  const c = RIBBONS[r][1];
  return get(`bow.${r}.${view}`, `bow_${view}`, [c, c, c], true, 0.6, 1.3);
};
const netSheet = (view: number) => get(`net.${view}`, `net_${view}`, ['#ffffff', '#ffffff', '#ffffff'], false, 0, 1.6);
const plain = (name: string) => get(name, name, ['#ffffff', '#ffffff', '#ffffff'], false, 0, 1.75);

type Placed = {
  stem: Stem; x: number; z: number; tx: number; tz: number; grow: number; vel: number; wait: number;
  /** 0 = in the bouquet, 1 = far away. Only used when flowers fly. */
  away: number;
};
/** Where the bouquet stands inside the canvas, as parts of its width and height. */
export type Frame = { x: number; y: number; w: number; h: number };
/** A fixed random number from 0 to 1 for each flower. */
const chance = (id: number, salt: number) => {
  const v = Math.sin(id * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const FLY_IN = 1.5;
const FLY_OUT = 0.95;

/** Arrange flowers in a dome: big ones in the middle, tall ones at the back, no two on one spot. */
function arrange(stems: Stem[]): Map<number, [number, number]> {
  const order = [...stems].sort((a, b) => {
    const rank = (s: Stem) => (FLOWERS[s.type].tall ? 1 : 0) - FLOWERS[s.type].room;
    return rank(a) - rank(b) || a.id - b.id;
  });
  const area = order.reduce((s, q) => s + FLOWERS[q.type].room ** 2, 0);
  const R = Math.min(1.42, Math.sqrt(area) * 1.08);
  const p = order.map((s, i) => {
    const tall = FLOWERS[s.type].tall;
    const r = order.length === 1 ? 0 : R * Math.sqrt((i + 0.35) / order.length);
    const a = i * 2.39996 + 0.6;
    return { id: s.id, r: FLOWERS[s.type].room, tall, x: Math.sin(a) * r, z: Math.cos(a) * r * (tall ? 0.8 : 1) - (tall && order.length > 1 ? 0.35 : 0) };
  });
  for (let n = 0; n < 90; n++) {
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        const a = p[i]!;
        const b = p[j]!;
        const dx = b.x - a.x || 0.01;
        const dz = b.z - a.z || 0.01;
        const d = Math.hypot(dx, dz);
        const want = (a.r + b.r) * 0.94;
        if (d < want) {
          const k = ((want - d) / d) * 0.25;
          a.x -= dx * k;
          a.z -= dz * k;
          b.x += dx * k;
          b.z += dz * k;
        }
      }
    }
    for (const q of p) {
      q.x *= 0.992;
      q.z = q.z * 0.992 - (q.tall ? 0.004 : -0.002);
      const d = Math.hypot(q.x, q.z);
      if (d > 1.4) {
        q.x *= 1.4 / d;
        q.z *= 1.4 / d;
      }
    }
  }
  return new Map(p.map((q) => [q.id, [q.x, q.z]]));
}

export type Hit = { id: number; x: number; y: number; r: number };

export class BouquetPainter {
  private items: Placed[] = [];
  private raf = 0;
  private last = 0;
  private dirty = true;
  /** Nothing is loaded or drawn until the canvas is really on screen. */
  private visible = false;
  private alive = true;
  private design: Design | null = null;
  private hits: Hit[] = [];
  private listener = () => this.wake();
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  yaw = 0;
  yawTo = 0;
  selected: number | null = null;
  onFrame?: (hits: Hit[]) => void;
  frame: Frame = { x: 0, y: 0, w: 1, h: 1 };
  private leaving = false;
  private next: Design | null = null;
  /** How far the wrap has sunk out of sight: 0 = in place, 1 = gone. */
  private sunk = 0;
  private clock = 0;
  /** The gathered bouquet as one picture, so only the drifting blooms are drawn each frame. */
  private still: { img: Sheet; hits: Hit[] } | null = null;
  /** Set on a device that cannot keep up: fewer pixels, and no drifting once gathered. */
  private lite = false;
  private pace = 0;
  private frames = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private calm = false,
    /** Flowers fly in from all around and gather, and fly apart when the bouquet changes. */
    private flying = false,
  ) {
    listeners.add(this.listener);
    this.ro = new ResizeObserver(() => this.wake());
    this.ro.observe(canvas);
    this.io = new IntersectionObserver(([e]) => {
      this.visible = !!e?.isIntersecting;
      if (this.visible) this.wake();
    });
    this.io.observe(canvas);
    document.fonts?.load('20px "Young Serif"').then(this.listener, () => undefined);
  }

  destroy() {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    listeners.delete(this.listener);
    this.ro.disconnect();
    this.io.disconnect();
  }

  setDesign(d: Design) {
    this.design = d;
    const at = arrange(d.stems);
    const old = new Map(this.items.map((i) => [i.stem.id, i]));
    let fresh = 0;
    this.items = d.stems.map((stem) => {
      const [tx, tz] = at.get(stem.id)!;
      const was = old.get(stem.id);
      if (was) return { ...was, stem, tx, tz };
      const wait = this.calm ? 0 : fresh++ * 0.05;
      const fly = this.flying && !this.calm;
      return { stem, x: tx, z: tz, tx, tz, grow: this.calm || fly ? 1 : 0, vel: 0, wait, away: fly ? 1 : 0 };
    });
    this.wake();
  }

  /** Let the flowers fly apart, then gather as another bouquet. */
  change(d: Design) {
    if (!this.design || !this.flying || this.calm) {
      this.setDesign(d);
      return;
    }
    this.next = d;
    if (!this.leaving) {
      this.leaving = true;
      this.items.forEach((f, i) => {
        f.wait = (i % 7) * 0.035;
      });
    }
    this.wake();
  }

  /** Fetch and colour a bouquet's pictures before they are needed. */
  prepare(d: Design): boolean {
    return (
      [paperSheet('back', d.paper, FRONT), paperSheet('front', d.paper, FRONT), bowSheet(d.ribbon, FRONT), !d.net || netSheet(FRONT), plain('green_2'), plain('stem_2')].every(Boolean) &&
      d.stems.map((q) => flowerSheet(q.type, q.color, FRONT)).every(Boolean)
    );
  }

  select(id: number | null) {
    this.selected = id;
    this.wake();
  }

  turn(to: number) {
    this.yawTo = Math.max(-TURN, Math.min(TURN, to));
    if (this.calm) this.yaw = this.yawTo;
    this.wake();
  }

  /** Come to rest facing the front or one side, where the picture is sharpest. */
  settle() {
    this.turn(Math.round(this.yawTo / TURN) * TURN);
  }

  /** The flower under a point (canvas CSS pixels), front ones first. */
  hit(x: number, y: number): number | null {
    let best: number | null = null;
    let score = 1;
    this.hits.forEach((h, i) => {
      const d = Math.hypot(h.x - x, h.y - y) / h.r;
      const v = d - i * 0.004;
      if (d < 1 && v < score) {
        score = v;
        best = h.id;
      }
    });
    return best;
  }

  wake() {
    this.dirty = true;
    this.still = null;
    if (!this.raf && this.alive && this.visible) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.loop);
    }
  }

  /** Move the flying flowers on. They keep drifting, so this always asks for another frame. */
  private fly(dt: number): boolean {
    this.clock += dt;
    if (this.leaving) {
      this.sunk = Math.min(1, this.sunk + dt / FLY_OUT);
      for (const f of this.items) {
        if (f.wait > 0) f.wait -= dt;
        else f.away = Math.min(1, f.away + dt / FLY_OUT);
      }
      if (this.items.every((f) => f.away >= 1) && this.next && this.prepare(this.next)) {
        this.leaving = false;
        this.items = [];
        this.sunk = 1;
        const d = this.next;
        this.next = null;
        this.setDesign(d);
      }
      return true;
    }
    const d = this.design;
    if (!d) return false;
    // the wrap rises as soon as it is ready, then each flower flies in when its own picture is
    const wrap = [paperSheet('front', d.paper, FRONT), paperSheet('back', d.paper, FRONT), bowSheet(d.ribbon, FRONT), !d.net || netSheet(FRONT)].every(Boolean);
    if (!wrap) {
      this.sunk = 1;
      return false; // the pictures wake us when they arrive
    }
    this.sunk = Math.max(0, this.sunk - dt / 0.9);
    for (const f of this.items) if (f.wait <= 0 && f.away > 0 && flowerSheet(f.stem.type, f.stem.color, FRONT)) f.away = Math.max(0, f.away - dt / FLY_IN);
    return !this.lite || this.sunk > 0 || this.items.some((f) => f.away > 0 || f.wait > 0);
  }

  private loop = (now: number) => {
    this.raf = 0;
    if (!this.alive || !this.visible) return;
    const dt = this.last ? Math.min(0.25, (now - this.last) / 1000) : 0.016;
    if (this.flying && this.last && !this.lite && !pumping) {
      this.pace += (dt - this.pace) * 0.12;
      if (++this.frames > 14 && this.pace > 0.06) {
        this.lite = true;
        this.still = null;
      }
    }
    this.last = now;
    let moving = false;
    const dy = this.yawTo - this.yaw;
    if (Math.abs(dy) > 0.05) {
      this.yaw += dy * Math.min(1, dt * 7);
      moving = true;
    } else this.yaw = this.yawTo;
    if (this.flying && !this.calm) moving = this.fly(dt) || moving;
    // the wrap comes first, then each flower grows into it once its picture is here
    const paper = this.design?.paper ?? 'blush';
    const wrapped = [paperSheet('back', paper, FRONT), paperSheet('front', paper, FRONT)].every(Boolean);
    for (const f of this.items) {
      if (f.grow < 0.02 && !wrapped) continue;
      if (f.grow < 0.02 && !flowerSheet(f.stem.type, f.stem.color, FRONT)) continue;
      if (f.wait > 0) {
        f.wait -= dt;
        moving = true;
        continue;
      }
      const k = Math.min(1, dt * 9);
      if (Math.abs(f.tx - f.x) + Math.abs(f.tz - f.z) > 0.002) {
        f.x += (f.tx - f.x) * k;
        f.z += (f.tz - f.z) * k;
        moving = true;
      }
      if (Math.abs(1 - f.grow) > 0.002 || Math.abs(f.vel) > 0.01) {
        // small steps keep the spring steady when a slow phone drops frames
        for (let left = dt; left > 0; left -= 0.016) {
          const s = Math.min(0.016, left);
          f.vel += ((1 - f.grow) * 190 - f.vel * 19) * s;
          f.grow += f.vel * s;
        }
        moving = true;
      } else f.grow = 1;
    }
    const resting =
      this.flying && !this.leaving && !this.sunk && this.yaw === this.yawTo &&
      this.items.every((f) => !f.away && f.wait <= 0 && f.grow === 1 && Math.abs(f.tx - f.x) + Math.abs(f.tz - f.z) <= 0.002);
    if (!resting) this.still = null;
    this.dirty = false;
    this.paint(resting);
    if (moving || this.dirty) this.raf = requestAnimationFrame(this.loop);
  };

  private paint(resting = false) {
    const { canvas, design } = this;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || !design) return;
    const dpr = Math.min(this.lite ? 1 : 2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      this.still = null;
    }
    const ctx = canvas.getContext('2d')!;
    const W = canvas.width;
    const H = canvas.height;
    if (resting) {
      if (!this.still) {
        const [img, x] = sheet(W, H);
        this.still = { img, hits: this.render(x, W, H, dpr, true, false) };
      }
      const u = Math.min((W * this.frame.w) / 4.9, (H * this.frame.h) / 5.2);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      this.drift(ctx, W, H, u, false);
      ctx.drawImage(this.still.img, 0, 0);
      this.drift(ctx, W, H, u, true);
      this.hits = this.still.hits;
    } else this.hits = this.render(ctx, W, H, dpr, true);
    this.onFrame?.(this.hits);
  }

  /** A still picture of the bouquet from the front. */
  snapshot(size = 480): string {
    const [c, x] = sheet(size, Math.round((size * 5.2) / 4.9));
    const yaw = this.yaw;
    const sel = this.selected;
    this.yaw = 0;
    this.selected = null;
    this.render(x, c.width, c.height, 1, false);
    this.yaw = yaw;
    this.selected = sel;
    return c.toDataURL('image/webp', 0.85);
  }

  private render(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number, live: boolean, drift = this.flying && live): Hit[] {
    const d = this.design!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingQuality = 'high';
    // the bouquet fills 4.8 x 5.1 units, from y = -1.4 to 3.7
    const box = live ? this.frame : { x: 0, y: 0, w: 1, h: 1 };
    const u = Math.min((W * box.w) / 4.9, (H * box.h) / 5.2);
    const cx = W * (box.x + box.w / 2);
    const base = H * (box.y + box.h / 2) + u * 1.15;
    const sink = this.sunk ** 2 * (3 - 2 * this.sunk) * (H - base + 5 * u);
    if (drift) this.drift(ctx, W, H, u, false);
    const X = (x: number) => cx + x * u;
    const Y = (y: number) => base - y * u;
    const side = this.yaw < 0 ? 0 : 4;
    const blend = Math.min(1, Math.abs(this.yaw) / TURN);

    /** Draw a picture that turns: front and side melt into each other. */
    const turning = (pick: (view: number) => Tinted | null, put: (t: Tinted) => void) => {
      const a = pick(FRONT);
      const b = blend > 0.02 ? pick(side) : null;
      // change over quickly in the middle of the turn, so two bows are never seen at once for long
      const e = b ? Math.min(1, Math.max(0, (blend - 0.4) / 0.2)) : 0;
      const at = (t: Tinted, off: number) => {
        ctx.save();
        ctx.translate(cx, 0);
        ctx.scale(Math.cos((off * TURN * Math.PI) / 180), 1);
        ctx.translate(-cx, 0);
        put(t);
        ctx.restore();
      };
      if (a && e < 1) at(a, blend);
      if (b && e > 0) {
        ctx.globalAlpha = a ? e : 1;
        at(b, 1 - blend);
        ctx.globalAlpha = 1;
      }
    };
    const six = (t: Tinted) => ctx.drawImage(t.img, X(-3), Y(4.55) + sink, 6 * u, 6 * u);

    turning((i) => paperSheet('back', d.paper, i), six);

    const rad = (this.yaw * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const spread = this.items.reduce((m, f) => Math.max(m, Math.hypot(f.tx, f.tz)), 0.4);
    const placed = this.items
      .filter((f) => f.grow > 0.02)
      .map((f) => {
        const info = FLOWERS[f.stem.type];
        const x = f.x * cos + f.z * sin;
        const z = -f.x * sin + f.z * cos;
        const dome = 0.42 * (1 - ((f.x * f.x + f.z * f.z) / (spread * spread)) * 0.9);
        const e = this.leaving ? f.away ** 2.2 : f.away ** 3;
        return { f, info, e, x, z, y: 1.9 - z * 0.58 + dome + (info.tall ? 0.16 : 0) };
      })
      .sort((a, b) => a.z - b.z);

    // stems and low leaves stay inside the paper cone
    const cone = new Path2D();
    for (const [x, y] of [[-0.2, 0], [-1.3, 1.5], [-3, 1.75], [-3, 5], [3, 5], [3, 1.75], [1.3, 1.5], [0.2, 0]] as const) cone.lineTo(X(x), Y(y));
    ctx.save();
    ctx.translate(0, sink); // stems and leaves travel with the wrap
    ctx.clip(cone);

    // stems and leaves behind the blooms
    const leaf = plain('green_2');
    const wire = plain('stem_2');
    for (const p of placed) {
      if (wire && p.e < 0.4) {
        const len = Math.hypot(p.x * 0.92, p.y - TIE_Y);
        ctx.save();
        ctx.translate(X(p.x * 0.5), Y((p.y + TIE_Y) / 2));
        ctx.rotate(Math.atan2(p.x * 0.92, p.y - TIE_Y));
        const s = len * u * p.f.grow * (1 - p.e / 0.4) * (1 - this.sunk);
        ctx.drawImage(wire.img, (-s * 0.62) / 2, -s / 2, s * 0.62, s);
        ctx.restore();
      }
    }
    if (leaf && placed.length) {
      const n = Math.min(9, 3 + placed.length);
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + 0.4;
        const lx = Math.sin(a + rad) * spread * 0.95;
        const lz = Math.cos(a + rad) * spread * 0.8;
        const s = 1.25 * u * Math.min(1, placed[0]!.f.grow) * (1 - this.sunk);
        ctx.save();
        ctx.translate(X(lx), Y(2.0 - lz * 0.56));
        ctx.rotate(lx * 0.35);
        ctx.globalCompositeOperation = 'source-atop';
        ctx.globalAlpha = 0.3;
        ctx.drawImage(leaf.shadow, -s * 0.66, -s * 0.6, s * 1.32, s * 1.32);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(leaf.img, -s / 2, -s * 0.62, s, s);
        ctx.restore();
      }
    }

    ctx.restore();

    const hits: Hit[] = [];
    const bloom = (p: (typeof placed)[number]) => {
      const { f, info, e } = p;
      const half = info.half * info.size * SCALE * f.grow;
      const own = this.yaw * 0.9 + p.x * 14;
      const want = own < -15 ? 0 : own > 15 ? 4 : FRONT;
      const found = flowerSheet(f.stem.type, f.stem.color, want);
      const view = found ? want : FRONT;
      const squeeze = Math.cos(((own - (view === 0 ? -TURN : view === 4 ? TURN : 0)) * Math.PI) / 180);
      const t = found ?? flowerSheet(f.stem.type, f.stem.color, FRONT);
      if (!t) return;
      let px = X(p.x);
      let py = Y(p.y);
      let s = half * 2 * u;
      const near = chance(f.stem.id, 3);
      if (e > 0) {
        // a wide curve: out from the bouquet and round it, some towards the eye
        const a = chance(f.stem.id, 1) * Math.PI * 2 + e * (this.leaving ? 1.5 : -1.9);
        const far = e * Math.max(W, H) * (0.62 + chance(f.stem.id, 2) * 0.3);
        px += Math.cos(a) * far;
        py += Math.sin(a) * far * 0.8;
        s *= 1 + e * (near * 2.4 - 0.45);
      }
      ctx.save();
      if (info.tall && e < 0.02) ctx.clip(cone);
      ctx.translate(px, py);
      ctx.rotate(p.x * 0.2 + Math.sin(f.stem.id * 12.9) * 0.1 + e * (chance(f.stem.id, 4) - 0.5) * 9);
      ctx.scale(Math.max(0.8, squeeze), 1);
      const top = -s / 2 + (info.head / info.half) * (s / 2) * (1 - Math.min(1, e * 3));
      // soft shadow, only on what is already there (paper, leaves and flowers behind)
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.42 * (1 - Math.min(1, e * 4));
      const g = s * 1.3;
      ctx.drawImage(t.shadow, -g / 2 + u * 0.03, top - (g - s) / 2 + u * 0.09, g, g);
      ctx.globalCompositeOperation = 'source-over';
      if (live && this.selected === f.stem.id) {
        ctx.globalAlpha = 1;
        const q = s * 1.4;
        ctx.drawImage(t.glow, -q / 2, top - (q - s) / 2, q, q);
        ctx.drawImage(t.glow, -q / 2, top - (q - s) / 2, q, q);
      }
      ctx.globalAlpha = 1;
      // close ones go out of focus
      const blur = Math.min(1, Math.max(0, (e * near - 0.12) * 5));
      if (blur < 1) ctx.drawImage(t.img, -s / 2, top, s, s);
      if (blur > 0) {
        ctx.globalAlpha = blur;
        ctx.drawImage(t.soft, -s / 2, top, s, s);
      }
      ctx.restore();
      hits.push({ id: f.stem.id, x: px / dpr, y: py / dpr, r: Math.max(22, (info.room * 1.25 * u) / dpr) });
    };
    const inFront = (p: (typeof placed)[number]) => p.e > 0.03 && chance(p.f.stem.id, 3) > 0.35;
    placed.forEach((p) => !inFront(p) && bloom(p));

    // the front paper throws a shadow up onto the flowers
    turning((i) => paperSheet('front', d.paper, i), (t) => {
      const a = ctx.globalAlpha;
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.28 * a;
      ctx.drawImage(t.shadow, X(-3.75), Y(5.4) + sink, 7.5 * u, 7.5 * u);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a;
      six(t);
    });
    if (d.net) turning(netSheet, six);
    if (d.message.trim()) this.card(ctx, X(0.62 + this.yaw * 0.006), Y(0.98), u, d.message.trim());
    turning((i) => bowSheet(d.ribbon, i), (t) => {
      const a = ctx.globalAlpha;
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.25 * a;
      ctx.drawImage(t.shadow, X(-3.72), Y(5.2) + sink, 7.5 * u, 7.5 * u);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a;
      six(t);
    });

    placed.forEach((p) => inFront(p) && bloom(p));
    if (drift) this.drift(ctx, W, H, u, true);

    // the floor under the bouquet
    if (!paperSheet('front', d.paper, FRONT)) return hits;
    ctx.globalCompositeOperation = 'destination-over';
    ctx.globalAlpha = 1 - this.sunk;
    ctx.save();
    ctx.translate(X(0.05), Y(-1.3));
    ctx.scale(1, 0.09);
    const floor = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.5 * u);
    floor.addColorStop(0, 'rgba(60,18,38,.34)');
    floor.addColorStop(1, 'rgba(60,18,38,0)');
    ctx.fillStyle = floor;
    ctx.fillRect(-2 * u, -2 * u, 4 * u, 4 * u);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    return hits;
  }

  /** A few loose blooms floating slowly around the bouquet: small ones behind, soft big ones in front. */
  private drift(ctx: CanvasRenderingContext2D, W: number, H: number, u: number, front: boolean) {
    const kinds = [...new Map((this.design?.stems ?? []).filter((q) => !FLOWERS[q.type].tall).map((q) => [q.type + q.color, q])).values()];
    if (!kinds.length || this.calm || this.lite) return;
    const shown = 1 - this.sunk;
    const n = front ? 3 : 9;
    for (let i = 0; i < n; i++) {
      const k = i + (front ? 40 : 0);
      const q = kinds[i % kinds.length]!;
      const t = flowerSheet(q.type, q.color, FRONT);
      if (!t) continue;
      // fall slowly and sway, then come round again from the top
      const speed = (front ? 0.035 : 0.014) * (0.7 + chance(k, 1) * 0.7);
      const y = ((chance(k, 2) + this.clock * speed) % 1) * 1.3 - 0.15;
      const x = front ? [0.02, 0.97, 0.47][i]! : chance(k, 3);
      const sway = Math.sin(this.clock * (0.3 + chance(k, 4) * 0.3) + k) * 0.022;
      const s = u * (front ? 1.7 + chance(k, 5) * 0.8 : 0.34 + chance(k, 5) * 0.4) * FLOWERS[q.type].half * 1.4;
      ctx.save();
      ctx.globalAlpha = shown * (front ? 0.85 : 0.75);
      ctx.translate((x + sway) * W, y * H);
      ctx.rotate(k + this.clock * (chance(k, 6) - 0.5) * 0.5);
      ctx.drawImage(front || chance(k, 5) < 0.5 ? t.soft : t.img, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
  }

  private card(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, text: string) {
    const w = 1.36 * u;
    const h = 0.86 * u;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.09);
    ctx.shadowColor = 'rgba(42,13,26,.4)';
    ctx.shadowBlur = 0.12 * u;
    ctx.shadowOffsetY = 0.05 * u;
    ctx.fillStyle = '#fffdf9';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#e3c7a0';
    ctx.lineWidth = Math.max(1, 0.012 * u);
    ctx.strokeRect(-w / 2 + 0.06 * u, -h / 2 + 0.06 * u, w - 0.12 * u, h - 0.12 * u);
    ctx.fillStyle = '#4a2235';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let size = 0.2; size >= 0.09; size -= 0.01) {
      ctx.font = `${size * u}px "Young Serif", Georgia, serif`;
      const lines: string[] = [];
      for (const word of text.split(/\s+/)) {
        const cur = lines[lines.length - 1];
        if (cur && ctx.measureText(`${cur} ${word}`).width < w * 0.82) lines[lines.length - 1] = `${cur} ${word}`;
        else lines.push(word);
      }
      const fits = lines.length * size * 1.2 < 0.66 && lines.every((l) => ctx.measureText(l).width < w * 0.84);
      if (fits || size <= 0.1) {
        lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 1.2 * u, w * 0.86));
        break;
      }
    }
    ctx.restore();
  }
}
