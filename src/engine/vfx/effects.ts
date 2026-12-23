/**
 * One class per technique. Effects are anchored to a live hand, so they follow it while the
 * sign is held. `back` draws behind the person, `front` draws over them.
 */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded, smooth } from '../math';
import type { Palette, VfxKind } from '../types';
import {
  beam, boltPath, burst, disc, glow, lightning, ring, seal, speedLines, star4, windLines, type Ctx, type V2,
} from './draw';
import type { Particles } from './particles';

/** Live position of a cast, in canvas pixels. */
export interface Anchor {
  x: number;
  y: number;
  /** Palm size in pixels. */
  s: number;
  wrist: V2;
  index: V2;
  middle: V2;
  /** Body box, estimated from the face when it is visible. */
  body: { x: number; top: number; head: number; hasFace: boolean };
}

export interface Stage {
  w: number;
  h: number;
  fx: Particles;
  shake(amount: number): void;
  impact(kind: ImpactKind, seconds: number): void;
  dim(amount: number): void;
  pulse(x: number, y: number, color: string, size: number): void;
}
export type ImpactKind = 'invert' | 'mono' | 'chroma' | 'white' | 'border';

export interface EffectOptions {
  anchor: () => Anchor;
  palette: Palette;
  /** Size multiplier, raised by a Chant Boost. */
  size: number;
  /** Beam direction: 1 fires right, -1 fires left. */
  dir: 1 | -1;
}

/** Frame index at animation speed. Drawing "on twos" gives the hand-drawn flicker. */
const step = (t: number, fps = 14) => Math.floor(t * fps);

export abstract class Effect {
  t = 0;
  dead = false;
  held = false;
  /** Seconds the effect lasts once the hand lets go. */
  protected abstract life: number;
  protected maxHold = 7;
  protected out = 0.35;
  private left = -1;

  constructor(public o: EffectOptions) {}

  protected enter(_s: Stage) {}
  protected tick(_dt: number, _s: Stage) {}
  back(_c: Ctx, _s: Stage) {}
  front(_c: Ctx, _s: Stage) {}

  update(dt: number, s: Stage) {
    if (this.left < 0) {
      this.left = this.life;
      this.enter(s);
    }
    this.t += dt;
    if (!(this.held && this.left <= this.out + 0.15 && this.t < this.maxHold)) this.left -= dt;
    if (this.left <= 0) this.dead = true;
    else this.tick(dt, s);
  }

  /** Overall opacity: quick in, eased out. */
  protected get a() {
    return clamp(this.left / this.out);
  }
  release() {
    this.held = false;
  }
  /** Ends the effect soon, for example when a newer cast replaces it. */
  cut() {
    this.held = false;
    this.left = Math.min(this.left < 0 ? this.out : this.left, this.out);
  }
}

/* ================================ JJK ================================ */

export class InfiniteVoid extends Effect {
  protected life = 3.4;
  protected out = 0.6;
  private dust = Array.from({ length: 130 }, (_, i) => {
    const r = seeded(i + 3);
    return { a: r() * TAU, d: 0.08 + r() * 0.95, v: 0.03 + r() * 0.1, s: 0.6 + r() * 1.8 };
  });

  protected enter(s: Stage) {
    s.impact('invert', 0.07);
    s.shake(14);
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.72 * this.a * smooth(0, 0.4, this.t));
  }
  back(c: Ctx, s: Stage) {
    const { x, y } = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const R = Math.min(s.w, s.h) * 0.8 * this.o.size * easeOut(this.t / 0.8);
    c.save();
    c.globalAlpha = this.a;
    const g = c.createRadialGradient(x, y, 0, x, y, Math.max(1, R * 1.5));
    g.addColorStop(0, rgba(main, 0.95));
    g.addColorStop(0.18, 'rgba(22,6,48,0.96)');
    g.addColorStop(0.6, 'rgba(8,4,24,0.9)');
    g.addColorStop(1, 'rgba(4,2,14,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s.w, s.h);
    // Barrier rings race outward and thin as they go.
    for (let i = 0; i < 6; i++) {
      const k = (i / 6 + this.t * 0.16) % 1;
      const r = R * (0.15 + k * 1.05);
      ring(c, x, y, r, lerp(R * 0.05, 2, k), rgba(i % 2 ? main : accent, 0.9 * (1 - k)));
      ring(c, x, y, r + R * 0.018, 1.5, rgba(core, 0.5 * (1 - k)));
    }
    seal(c, x, y, R * 0.46, this.t * 0.35, core, 0.75);
    seal(c, x, y, R * 0.8, -this.t * 0.22, accent, 0.6);
    seal(c, x, y, R * 1.12, this.t * 0.12, main, 0.5, false);
    // Starlight dust, drifting and slightly streaked away from the centre.
    c.fillStyle = core;
    for (const d of this.dust) {
      const a = d.a + this.t * d.v;
      const r = R * 1.25 * ((d.d + this.t * d.v * 0.5) % 1.05);
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      c.globalAlpha = this.a * (0.35 + 0.65 * Math.abs(Math.sin(this.t * 3 + d.a * 9)));
      if (d.s > 2.1) {
        star4(c, px, py, d.s * 4, 0);
        c.fill();
      } else c.fillRect(px, py, d.s * 1.4, d.s * 1.4);
    }
    c.restore();
  }
  front(c: Ctx) {
    const { x, y, s } = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    glow(c, x, y, s * 1.6, this.o.palette.accent, 0.5 + 0.15 * Math.sin(this.t * 9));
    ring(c, x, y, s * (1.05 + 0.05 * Math.sin(this.t * 6)), 2, rgba(this.o.palette.core, 0.8));
    c.restore();
  }
}

export class HollowPurple extends Effect {
  protected life = 2.9;
  protected out = 0.4;
  private hit = false;
  private static JOIN = 0.75;

  protected tick(_dt: number, s: Stage) {
    const { x, y } = this.o.anchor();
    s.dim(0.4 * this.a);
    if (!this.hit && this.t >= HollowPurple.JOIN) {
      this.hit = true;
      s.impact('invert', 0.05);
      s.impact('chroma', 0.16);
      s.shake(26);
      s.pulse(x, y, this.o.palette.main, 3.4);
      s.fx.explode(x, y, 46, s.h * 1.7, [this.o.palette.main, '#ffffff', '#0A0A0C'], 'streak', s.h * 0.012, 0.8);
    }
    if (this.hit && Math.random() < 0.7) {
      const a = rand(0, TAU);
      const r = s.h * rand(0.25, 0.42);
      s.fx.add({
        x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, color: this.o.palette.main, shape: 'streak', size: 9,
        vx: -Math.sin(a) * 300, vy: Math.cos(a) * 300, life: 0.45, to: () => this.o.anchor(),
      });
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const y = p.y - p.s * 0.7;
    c.save();
    c.globalAlpha = this.a;
    if (this.t < HollowPurple.JOIN) {
      const k = this.t / HollowPurple.JOIN;
      const r = p.s * 3 * (1 - k * k) * this.o.size;
      const a = Math.PI + k * k * TAU * 1.4;
      const orb = p.s * 0.62 * this.o.size * easeOutBack(this.t / 0.25);
      this.celOrb(c, p.x + Math.cos(a) * r, y + Math.sin(a) * r * 0.5, orb, accent, '#FF9DB0');
      this.celOrb(c, p.x - Math.cos(a) * r, y - Math.sin(a) * r * 0.5, orb, '#00E5FF', '#D6FBFF');
      lightning(c, { x: p.x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.5 }, { x: p.x - Math.cos(a) * r, y: y - Math.sin(a) * r * 0.5 },
        { spread: r * 0.25, width: 2.5, color: main, seed: step(this.t, 18) + 1 });
    } else {
      const k = this.t - HollowPurple.JOIN;
      const r = p.s * (1.75 + 0.12 * Math.sin(this.t * 16)) * this.o.size * easeOutBack(k / 0.3);
      glow(c, p.x, y, r * 2.6, main, 0.95);
      const seed = step(this.t, 16);
      // Black bolts sit under violet ones, so they stay visible against any background.
      for (let i = 0; i < 7; i++) {
        const rnd = seeded(seed * 7 + i);
        const a = (i / 7) * TAU + rnd();
        const len = r * (1.35 + rnd() * 0.9);
        const from = { x: p.x + Math.cos(a) * r * 0.8, y: y + Math.sin(a) * r * 0.8 };
        const to = { x: p.x + Math.cos(a + 0.35) * len, y: y + Math.sin(a + 0.35) * len };
        lightning(c, from, to, { spread: r * 0.24, width: 3.4, color: i % 2 ? '#0A0A0C' : main, core: i % 2 ? '#0A0A0C' : core, seed: seed * 7 + i, additive: i % 2 === 0, branches: 1 });
      }
      disc(c, p.x, y, r * 1.05, '#1B0638');
      disc(c, p.x, y, r * 0.98, '#6D1FC4');
      disc(c, p.x - r * 0.05, y - r * 0.05, r * 0.82, main);
      disc(c, p.x - r * 0.12, y - r * 0.12, r * 0.56, '#D8B4FE');
      disc(c, p.x - r * 0.15, y - r * 0.15, r * 0.32, core);
      c.strokeStyle = rgba(core, 0.85);
      c.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        c.lineWidth = r * 0.05;
        c.beginPath();
        c.ellipse(p.x, y, r * 1.02, r * (0.25 + i * 0.13), this.t * 3 + i * 0.8, this.t * 8 + i, this.t * 8 + i + 1.5);
        c.stroke();
      }
      speedLines(c, s.w, s.h, { x: p.x, y }, { count: 70, inner: s.h * 0.5, color: core, seed: seed + 3, alpha: 0.35 * clamp(1.2 - k) });
    }
    c.restore();
  }
  private celOrb(c: Ctx, x: number, y: number, r: number, color: string, hi: string) {
    glow(c, x, y, r * 3, color, 0.9);
    disc(c, x, y, r, color);
    disc(c, x - r * 0.15, y - r * 0.15, r * 0.68, hi);
    disc(c, x - r * 0.2, y - r * 0.2, r * 0.36, '#ffffff');
  }
}

export class BlackFlash extends Effect {
  protected life = 1.15;
  protected out = 0.25;
  protected maxHold = 1.1;

  protected enter(s: Stage) {
    const { x, y, s: palm } = this.o.anchor();
    s.impact('border', 0.22);
    s.impact('chroma', 0.12);
    s.impact('mono', 0.09);
    s.shake(34);
    s.pulse(x, y, this.o.palette.main, 3);
    s.fx.explode(x, y, 50, s.h * 2, [this.o.palette.main, '#0A0A0C', '#ffffff'], 'streak', palm * 0.16, 0.6);
    s.fx.explode(x, y, 16, s.h * 0.9, ['#0A0A0C', this.o.palette.main], 'shard', palm * 0.22, 0.8);
  }
  front(c: Ctx, s: Stage) {
    const { x, y, s: palm } = this.o.anchor();
    const { main } = this.o.palette;
    const seed = step(this.t, 15);
    const reach = s.h * 0.62 * this.o.size * easeOut(this.t / 0.14);
    c.save();
    c.globalAlpha = this.a;
    glow(c, x, y, palm * 4, main, 0.9);
    for (let i = 0; i < 9; i++) {
      const rnd = seeded(seed * 11 + i + 1);
      const a = (i / 9) * TAU + rnd() * 0.6;
      const len = reach * (0.5 + rnd() * 0.75);
      const pts = boltPath({ x, y }, { x: x + Math.cos(a) * len, y: y + Math.sin(a) * len }, len * 0.16, seed * 11 + i + 1);
      // A tapered crack: thick at the knuckles, a needle at the tip.
      const crack = (w: number, fill: string) => {
        c.fillStyle = fill;
        c.beginPath();
        pts.forEach((p, j) => c.lineTo(p.x - Math.sin(a) * w * (1 - j / pts.length), p.y + Math.cos(a) * w * (1 - j / pts.length)));
        for (let j = pts.length - 1; j >= 0; j--) {
          c.lineTo(pts[j].x + Math.sin(a) * w * (1 - j / pts.length), pts[j].y - Math.cos(a) * w * (1 - j / pts.length));
        }
        c.fill();
      };
      crack(palm * 0.27, main);
      crack(palm * 0.17, '#0A0A0C');
      if (i % 3 === 0) crack(palm * 0.05, '#ffffff');
    }
    burst(c, x, y, palm * 1.25, 11, seed + 1, 0.5);
    c.fillStyle = main;
    c.fill();
    burst(c, x, y, palm * 0.95, 11, seed + 1, 0.5);
    c.fillStyle = '#0A0A0C';
    c.fill();
    burst(c, x, y, palm * 0.45, 9, seed + 4, 0.5);
    c.fillStyle = '#ffffff';
    c.fill();
    speedLines(c, s.w, s.h, { x, y }, { count: 90, inner: s.h * 0.42, color: '#0A0A0C', seed: seed + 9, alpha: 0.8 * clamp(1 - this.t * 1.4), width: 0.03 });
    c.restore();
  }
}

/* =============================== Naruto =============================== */

/** Cel-shaded chakra sphere with orbiting ribbons. Also used for custom Orb techniques. */
export class Rasengan extends Effect {
  protected life = 2.4;

  protected enter(s: Stage) {
    const { x, y, s: palm } = this.o.anchor();
    s.impact('white', 0.05);
    s.shake(9);
    s.pulse(x, y, this.o.palette.main, 2);
    s.fx.explode(x, y, 26, palm * 9, [this.o.palette.main, this.o.palette.core], 'streak', palm * 0.12);
  }
  protected tick(_dt: number, s: Stage) {
    const { x, y, s: palm } = this.o.anchor();
    if (Math.random() < 0.8) {
      const a = rand(0, TAU);
      const r = palm * 1.7 * this.o.size;
      s.fx.add({
        x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.sin(a) * palm * 6, vy: Math.cos(a) * palm * 6,
        color: Math.random() < 0.5 ? this.o.palette.main : this.o.palette.core, shape: 'streak', size: palm * 0.1, life: 0.4,
      });
    }
  }
  front(c: Ctx) {
    const p = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    sphere(c, p.x, p.y, p.s * 1.25 * this.o.size * easeOutBack(this.t / 0.35), this.t, this.o.palette);
    c.restore();
  }
}

export function sphere(c: Ctx, x: number, y: number, r: number, t: number, pal: Palette) {
  if (r <= 1) return;
  const { main, accent, core } = pal;
  glow(c, x, y, r * 2.9, main, 0.8);
  // Hard colour steps instead of a smooth gradient.
  disc(c, x, y, r, rgba(accent, 0.55));
  disc(c, x, y, r * 0.9, rgba(main, 0.7));
  disc(c, x - r * 0.04, y - r * 0.04, r * 0.66, rgba(core, 0.45));
  c.save();
  c.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const rot = i * 1.05 + t * (i % 2 ? 2.4 : -2);
    const start = t * (9 + i) + i * 2;
    const flat = 0.22 + (i % 3) * 0.2;
    // Taper each ribbon with three overlapping strokes.
    for (let k = 0; k < 3; k++) {
      c.strokeStyle = k === 2 ? core : i % 2 ? main : accent;
      c.globalAlpha *= k === 2 ? 1 : 0.85;
      c.lineWidth = r * [0.15, 0.1, 0.045][k];
      c.beginPath();
      c.ellipse(x, y, r * 0.92, r * flat, rot, start + k * 0.35, start + 2.3 - k * 0.25);
      c.stroke();
    }
  }
  c.restore();
  c.save();
  c.strokeStyle = core;
  c.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = t * (7 + i * 0.5) + i * 0.9;
    c.lineWidth = Math.max(1, r * 0.03);
    c.globalAlpha *= 0.9;
    c.beginPath();
    c.arc(x, y, r * (1.08 + (i % 4) * 0.12), a, a + 0.75);
    c.stroke();
  }
  c.restore();
  glow(c, x, y, r * 0.95, core, 0.9);
  disc(c, x, y, r * (0.27 + 0.03 * Math.sin(t * 30)), core);
  ring(c, x, y, r, Math.max(1.5, r * 0.035), rgba(core, 0.9));
}

/** Fractal arcs between wrist and fingertips. Also used for custom Lightning techniques. */
export class Chidori extends Effect {
  protected life = 2.1;
  protected out = 0.25;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    s.impact('invert', 0.05);
    s.shake(16);
    s.pulse(p.index.x, p.index.y, this.o.palette.main, 2.2);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    if (Math.random() < 0.85) {
      const a = rand(0, TAU);
      s.fx.add({
        x: p.middle.x, y: p.middle.y, vx: Math.cos(a) * p.s * rand(5, 13), vy: Math.sin(a) * p.s * rand(5, 13), gravity: p.s * 14,
        color: Math.random() < 0.6 ? this.o.palette.core : this.o.palette.main, shape: 'streak', size: p.s * 0.1, life: 0.45,
      });
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const seed = step(this.t, 20) + 1;
    const tip = { x: (p.index.x + p.middle.x) / 2, y: (p.index.y + p.middle.y) / 2 };
    const flick = seeded(seed)() * 0.35 + 0.65;
    const S = p.s * this.o.size;
    c.save();
    c.globalAlpha = this.a;
    glow(c, tip.x, tip.y, S * 4.2, main, flick);
    glow(c, tip.x, tip.y, S * 1.7, core, flick);
    const w = Math.max(2, S * 0.045);
    lightning(c, p.wrist, p.index, { spread: S * 0.5, width: w, color: main, core, seed, branches: 2 });
    lightning(c, p.wrist, p.middle, { spread: S * 0.5, width: w, color: accent, core, seed: seed + 40, branches: 2 });
    lightning(c, p.index, p.middle, { spread: S * 0.35, width: w, color: main, core, seed: seed + 80, branches: 3 });
    for (let i = 0; i < 8; i++) {
      const rnd = seeded(seed * 5 + i);
      const a = rnd() * TAU;
      const len = S * (1.6 + rnd() * 3.4);
      lightning(c, tip, { x: tip.x + Math.cos(a) * len, y: tip.y + Math.sin(a) * len }, {
        spread: len * 0.2, width: w * (0.6 + rnd() * 0.8), color: i % 2 ? main : accent, core, seed: seed * 5 + i, branches: 2,
      });
    }
    // Hand-drawn flash star at the fingertips.
    c.fillStyle = core;
    burst(c, tip.x, tip.y, S * 0.75 * flick, 8, seed, 0.28);
    c.fill();
    speedLines(c, s.w, s.h, tip, { count: 60, inner: s.h * 0.55, color: core, seed, alpha: 0.4 * clamp(1 - this.t) });
    c.restore();
  }
}

interface Blob { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number }

/** Stepped-band flames: one blob list painted three times, each pass smaller and hotter. */
export class Katon extends Effect {
  protected life = 2.4;
  protected out = 0.3;
  private blobs: Blob[] = [];
  private emit = 0;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    s.impact('white', 0.05);
    s.shake(14);
    s.pulse(p.x, p.y, this.o.palette.main, 2.4);
  }
  protected tick(dt: number, s: Stage) {
    const p = this.o.anchor();
    const S = p.s * this.o.size;
    if (this.a >= 1) this.emit += dt * 85;
    const lean = this.o.dir * 0.55;
    while (this.emit > 1) {
      this.emit--;
      const life = rand(0.45, 0.95);
      this.blobs.push({
        x: p.x + rand(-0.45, 0.45) * S, y: p.y - S * 0.5 + rand(-0.2, 0.2) * S,
        vx: (rand(-1.6, 1.6) + lean * 5) * S, vy: -rand(4, 9.5) * S, r: rand(0.5, 1) * S, life, max: life,
      });
    }
    for (const b of this.blobs) {
      b.life -= dt;
      b.x += (b.vx + Math.sin(b.life * 16 + b.r) * S * 1.6) * dt;
      b.y += b.vy * dt;
      b.vy *= 1 - dt * 0.7;
    }
    this.blobs = this.blobs.filter((b) => b.life > 0);
    if (Math.random() < 0.5) {
      s.fx.add({ x: p.x + rand(-1, 1) * S + lean * S * 2, y: p.y - S * rand(2, 4), vx: rand(-60, 60), vy: -rand(120, 420), color: this.o.palette.core, size: rand(2, 5), life: 0.9, shape: 'dot' });
    }
    if (Math.random() < 0.16) {
      s.fx.add({ x: p.x + rand(-1, 1) * S + lean * S * 3, y: p.y - S * 4.6, vx: rand(-40, 40), vy: -rand(60, 150), color: '#3B3038', size: S * rand(0.3, 0.6), life: 1, shape: 'puff' });
    }
  }
  front(c: Ctx) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const S = p.s * this.o.size;
    c.save();
    c.globalAlpha = this.a;
    glow(c, p.x, p.y - S * 1.8, S * 6, main, 0.7);
    flameBands(c, this.blobs, [
      ['#0A0A0C', 1.1, 0], [accent, 1, 0], [main, 0.78, 0.08], [core, 0.5, 0.3], ['#FFFBE0', 0.26, 0.5],
    ]);
    c.restore();
  }
}

function flameBands(c: Ctx, blobs: Blob[], bands: [string, number, number][]) {
  for (const [color, scale, minLife] of bands) {
    c.fillStyle = color;
    c.beginPath();
    for (const b of blobs) {
      const k = b.life / b.max;
      if (k < minLife) continue;
      const r = b.r * scale * Math.min(1, (1 - k) * 6 + 0.35) * Math.pow(k, 0.7);
      if (r < 1) continue;
      // Teardrop pointing along the direction of travel.
      const a = Math.atan2(b.vy, b.vx);
      const tx = b.x + Math.cos(a) * r * 2.1;
      const ty = b.y + Math.sin(a) * r * 2.1;
      c.moveTo(tx, ty);
      c.arc(b.x, b.y, r, a + 1.05, a - 1.05 + TAU);
      c.closePath();
    }
    c.fill();
  }
}

/* ================================= DBZ ================================= */

/** Phase 1 of the beam: the ki orb between the palms. Lives until it is fired or cancelled. */
export class KiCharge extends Effect {
  protected life = 0.4;
  protected maxHold = 6;
  protected out = 0.15;

  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.35 * smooth(0, 0.6, this.t));
    if (this.t > 0.6) s.shake(3);
    for (let i = 0; i < 2; i++) {
      const a = rand(0, TAU);
      const r = p.s * rand(3.5, 6);
      s.fx.add({
        x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, vx: -Math.sin(a) * p.s * 8, vy: Math.cos(a) * p.s * 8,
        color: Math.random() < 0.5 ? this.o.palette.main : this.o.palette.core, shape: 'streak', size: p.s * 0.12, life: 0.5, drag: 0.5,
        to: () => this.o.anchor(),
      });
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const r = p.s * lerp(0.45, 1.15, smooth(0, 1.6, this.t)) * (1 + 0.08 * Math.sin(this.t * 26)) * this.o.size;
    c.save();
    c.globalAlpha = this.a;
    glow(c, p.x, p.y, r * 5, main, 0.9);
    // Curved absorption lines.
    c.strokeStyle = rgba(accent, 0.8);
    c.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const k = 1 - ((this.t * 1.6 + i / 10) % 1);
      const a = i * 0.63 + k * 1.9;
      const q = r * (1.1 + k * 3.4);
      c.lineWidth = r * 0.06 * (1.2 - k);
      c.beginPath();
      c.arc(p.x, p.y, q, a, a + 0.5);
      c.stroke();
    }
    disc(c, p.x, p.y, r * 1.12, main);
    disc(c, p.x, p.y, r * 0.88, accent);
    disc(c, p.x, p.y, r * 0.66, core);
    c.fillStyle = core;
    star4(c, p.x, p.y, r * 2.7, this.t * 1.4);
    c.fill();
    speedLines(c, s.w, s.h, p, { count: 60, inner: s.h * 0.5, color: core, seed: step(this.t, 12), alpha: 0.3 * smooth(0.4, 1.6, this.t) });
    c.restore();
  }
}

/** Phase 2: the wave itself. Also used for custom Beam techniques. */
export class BeamWave extends Effect {
  protected life = 1.9;
  protected out = 0.35;
  protected maxHold = 2.6;
  protected radius = 1.35;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    s.impact('white', 0.06);
    s.impact('chroma', 0.14);
    s.shake(28);
    s.pulse(p.x, p.y, this.o.palette.main, 3);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.shake(9 * this.a);
    s.dim(0.4 * this.a);
    for (let i = 0; i < 3; i++) {
      s.fx.add({
        x: p.x + this.o.dir * rand(0, s.w * 0.5), y: p.y + rand(-1, 1) * p.s * 2.1, vx: this.o.dir * rand(900, 1900), vy: rand(-140, 140),
        color: Math.random() < 0.5 ? this.o.palette.core : this.o.palette.main, shape: 'streak', size: p.s * 0.12, life: 0.4, drag: 0.4,
      });
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const len = s.w * 1.3 * easeOut(this.t / 0.22);
    const r = p.s * this.radius * this.o.size * (0.4 + 0.6 * this.a) * easeOutBack(this.t / 0.2);
    c.save();
    c.globalAlpha = Math.min(1, this.a * 1.6);
    windLines(c, s.w, s.h, this.t, this.o.dir, core, 0.5);
    beam(c, p.x, p.y, this.o.dir > 0 ? 0 : Math.PI, len, r, this.t, { outer: main, mid: accent, core });
    this.wrap(c, p, r, len, s);
    glow(c, p.x, p.y, r * 4, main, 0.8);
    disc(c, p.x, p.y, r * 1.35, main);
    disc(c, p.x, p.y, r * 1.1, accent);
    disc(c, p.x, p.y, r * 0.85, core);
    c.fillStyle = core;
    burst(c, p.x, p.y, r * 2.2, 10, step(this.t, 14) + 1, 0.42);
    c.fill();
    c.restore();
  }
  protected wrap(_c: Ctx, _p: Anchor, _r: number, _len: number, _s: Stage) {}
}

export class SpiritBomb extends Effect {
  protected life = 3.6;
  protected out = 0.3;
  protected maxHold = 9;
  private dropAt = 0;
  private landed = false;

  private get grow() {
    return smooth(0, 2.4, this.t);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    const c = this.center(s);
    s.dim(0.35 * this.a);
    for (let i = 0; i < 2; i++) {
      s.fx.add({
        x: rand(0, s.w), y: s.h * rand(0.6, 1.05), vy: -rand(60, 200), color: Math.random() < 0.6 ? this.o.palette.accent : '#ffffff',
        shape: Math.random() < 0.3 ? 'star' : 'dot', size: rand(3, 8), life: 1.3, to: () => ({ x: c.x, y: c.y }), drag: 0.6,
      });
    }
    // Letting go, or running out of time, throws it down into the frame.
    if (!this.dropAt && this.t > 1.6 && (!this.held || this.t > 6)) this.dropAt = this.t;
    if (this.dropAt && !this.landed && this.t - this.dropAt > 0.55) {
      this.landed = true;
      s.impact('white', 0.12);
      s.impact('chroma', 0.2);
      s.shake(40);
      s.pulse(p.x, s.h * 0.62, this.o.palette.main, 6);
      s.fx.explode(p.x, s.h * 0.62, 70, s.h * 2, [this.o.palette.main, '#ffffff', this.o.palette.accent], 'streak', 16, 0.9);
      this.cut();
    }
  }
  private center(s: Stage) {
    const p = this.o.anchor();
    const R = this.radius(s);
    const drop = this.dropAt ? Math.pow(clamp((this.t - this.dropAt) / 0.55), 2) : 0;
    return { x: p.x, y: lerp(Math.min(R * 0.55, p.y - p.s), s.h * 0.62, drop), R };
  }
  private radius(s: Stage) {
    return s.h * lerp(0.06, 0.3, this.grow) * this.o.size;
  }
  front(c: Ctx, s: Stage) {
    const { x, y, R } = this.center(s);
    const { main, accent, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    glow(c, x, y, R * 2.4, main, 0.9);
    disc(c, x, y, R, rgba(main, 0.5));
    disc(c, x, y, R * 0.93, rgba('#BFF3FF', 0.4));
    disc(c, x - R * 0.1, y - R * 0.1, R * 0.7, rgba(core, 0.4));
    glow(c, x, y, R * 1.1, core, 0.8);
    ring(c, x, y, R, Math.max(2, R * 0.03), core);
    ring(c, x, y, R * (1.12 + 0.05 * Math.sin(this.t * 5)), 2, rgba(accent, 0.9));
    c.strokeStyle = rgba(core, 0.8);
    c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      c.lineWidth = R * 0.03;
      c.beginPath();
      c.ellipse(x, y, R * 0.85, R * (0.2 + i * 0.1), i * 0.6 + this.t * 0.5, this.t * 2 + i, this.t * 2 + i + 1.4);
      c.stroke();
    }
    const seed = step(this.t, 10);
    for (let i = 0; i < 4; i++) {
      const a = seeded(seed + i * 9)() * TAU;
      lightning(c, { x: x + Math.cos(a) * R, y: y + Math.sin(a) * R }, { x: x + Math.cos(a + 0.6) * R * 1.25, y: y + Math.sin(a + 0.6) * R * 1.25 },
        { spread: R * 0.1, width: 2.2, color: main, seed: seed + i, branches: 1 });
    }
    c.restore();
  }
}

/** Jagged flames around the body outline. Also used for custom Aura techniques. */
export class SaiyanAura extends Effect {
  protected life = 4.2;
  protected out = 0.45;
  protected maxHold = 14;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    s.impact('white', 0.07);
    s.shake(24);
    s.pulse(p.body.x, p.body.top + s.h * 0.2, this.o.palette.main, 5);
  }
  protected tick(_dt: number, s: Stage) {
    const { body } = this.o.anchor();
    const W = body.head * 2.1;
    s.shake(2.5 * this.a);
    if (Math.random() < 0.5) {
      s.fx.add({ x: body.x + rand(-1.3, 1.3) * W, y: s.h * rand(0.75, 1.02), vy: -rand(120, 420), color: '#8B7E6A', shape: 'pebble', size: rand(4, 11), life: 1.4, drag: 0.4 });
    }
    s.fx.add({ x: body.x + rand(-1, 1) * W, y: s.h * rand(0.4, 1), vy: -rand(500, 1200), color: Math.random() < 0.5 ? this.o.palette.main : '#ffffff', shape: 'streak', size: rand(6, 12), life: 0.5, drag: 0.2 });
  }
  back(c: Ctx, s: Stage) {
    const { body } = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const k = easeOutBack(this.t / 0.4) * this.o.size;
    c.save();
    c.globalAlpha = this.a;
    glow(c, body.x, body.top + body.head, s.h * 0.95, main, 0.55);
    const frame = step(this.t, 13);
    this.flames(c, s, body, 1.32 * k, frame, rgba(accent, 0.6));
    this.flames(c, s, body, 1.12 * k, frame + 50, main);
    this.flames(c, s, body, 0.92 * k, frame + 90, core);
    c.restore();
  }
  private flames(c: Ctx, s: Stage, body: Anchor['body'], k: number, seed: number, fill: string) {
    const rnd = seeded(seed + 1);
    const W = body.head * 1.75 * k;
    const bottom = s.h * 1.05;
    const top = body.top - body.head * 0.35 * k;
    const n = 26;
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(body.x - W * 1.2, bottom);
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1;
      const side = Math.abs(u);
      // Body-shaped contour: a dome over the head that opens into the shoulders.
      const x = body.x + Math.sign(u) * W * Math.pow(side, 0.62) * (0.82 + 0.3 * side);
      const y = lerp(top, bottom, Math.pow(side, 2.1));
      const spike = body.head * k * (0.35 + rnd() * 0.95) * (1.1 - side * 0.45);
      c.lineTo(x - W * 0.03, y);
      c.lineTo(x + u * spike * 0.45, y - spike);
    }
    c.lineTo(body.x + W * 1.2, bottom);
    c.closePath();
    c.fill();
  }
  front(c: Ctx, s: Stage) {
    const { body } = this.o.anchor();
    const { main, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    if (body.hasFace && this.o.palette.main === '#FFD600') this.hair(c, body);
    const seed = step(this.t, 12);
    for (let i = 0; i < 4; i++) {
      const rnd = seeded(seed * 3 + i);
      const x = body.x + (rnd() - 0.5) * body.head * 3.4;
      const y = body.top + rnd() * s.h * 0.6;
      if (rnd() < 0.6) lightning(c, { x, y }, { x: x + (rnd() - 0.5) * 120, y: y + 60 + rnd() * 90 }, { spread: 26, width: 2.4, color: main, core, seed: seed * 3 + i, branches: 1 });
    }
    c.restore();
  }
  /** Spiked golden hair, drawn over the head when the face is tracked. */
  private hair(c: Ctx, body: Anchor['body']) {
    const H = body.head;
    const w = H * 0.8;
    const base = body.top + H * 0.2;
    const sway = Math.sin(this.t * 14) * H * 0.02;
    const grow = easeOutBack((this.t - 0.1) / 0.35);
    if (grow <= 0) return;
    const spikes: [number, number, number, number][] = [
      // base-left, tip-x, tip-y, base-right, as shares of head size
      [-0.62, -0.98, 0.32, -0.42], [-0.6, -0.86, 0.78, -0.25], [-0.45, -0.5, 1.12, -0.05],
      [0.1, 0.62, 1.05, 0.48], [0.28, 0.92, 0.7, 0.6], [0.45, 0.98, 0.26, 0.62], [-0.3, 0.06, 1.42, 0.34],
    ];
    // Roots follow the curve of the skull and end in points, so the hair sits on the head like a fringe.
    const rootY = (x: number) => base + x * x * H * 0.62;
    const path = (sp: (typeof spikes)[number]) => {
      const [l, tx, ty, r] = sp;
      const mid = (l + r) / 2;
      c.beginPath();
      c.moveTo(body.x + l * w, rootY(l));
      c.quadraticCurveTo(body.x + lerp(l, tx, 0.35) * w, base - ty * H * 0.55 * grow, body.x + tx * w + sway, base - ty * H * grow);
      c.quadraticCurveTo(body.x + lerp(r, tx, 0.45) * w, base - ty * H * 0.4 * grow, body.x + r * w, rootY(r));
      c.lineTo(body.x + lerp(mid, r, 0.45) * w, rootY(mid) + H * 0.04);
      c.lineTo(body.x + lerp(mid, l, 0.1) * w, rootY(mid) + H * 0.2);
      c.closePath();
    };
    c.lineJoin = 'round';
    for (const sp of spikes) {
      path(sp);
      c.strokeStyle = '#3A2300';
      c.lineWidth = Math.max(3, H * 0.035);
      c.stroke();
      c.fillStyle = '#FFD600';
      c.fill();
      c.save();
      c.clip();
      c.fillStyle = '#FF9100';
      c.beginPath();
      c.moveTo(body.x + sp[3] * w, base + H * 0.3);
      c.lineTo(body.x + sp[1] * w + sway, base - sp[2] * H * grow);
      c.lineTo(body.x + lerp(sp[0], sp[3], 0.62) * w, base + H * 0.3);
      c.fill();
      c.fillStyle = '#FFF7B0';
      c.beginPath();
      c.moveTo(body.x + lerp(sp[0], sp[3], 0.18) * w, base + H * 0.3);
      c.lineTo(body.x + sp[1] * w + sway, base - sp[2] * H * grow);
      c.lineTo(body.x + lerp(sp[0], sp[3], 0.34) * w, base + H * 0.3);
      c.fill();
      c.restore();
    }
  }
}

/** Custom Void Ring: seals and shockwaves without the full domain blackout. */
export class VoidRing extends Effect {
  protected life = 2.5;
  protected enter(s: Stage) {
    s.impact('invert', 0.05);
    s.shake(12);
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.45 * this.a);
  }
  back(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const R = s.h * 0.5 * this.o.size * easeOut(this.t / 0.6);
    c.save();
    c.globalAlpha = this.a;
    glow(c, p.x, p.y, R * 1.5, main, 0.6);
    for (let i = 0; i < 4; i++) {
      const k = (i / 4 + this.t * 0.4) % 1;
      ring(c, p.x, p.y, R * (0.2 + k), lerp(12, 1, k), rgba(i % 2 ? main : accent, 1 - k));
    }
    seal(c, p.x, p.y, R * 0.62, this.t * 0.8, core, 0.9);
    seal(c, p.x, p.y, R, -this.t * 0.4, main, 0.8);
    c.restore();
  }
  front(c: Ctx) {
    const p = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    seal(c, p.x, p.y, p.s * 1.3, -this.t * 2, this.o.palette.core, 0.8, false);
    c.restore();
  }
}

/* ============================== Ultimates ============================== */

export class Overdrive extends Effect {
  protected life = 3.9;
  protected out = 0.5;
  protected maxHold = 0;
  private boom = false;
  private cracks: V2[][] = [];

  protected enter(s: Stage) {
    s.impact('mono', 0.07);
    s.impact('invert', 0.14);
    s.shake(30);
    // Pre-compute the shattered grid once: radial cracks joined by jittered rings.
    const rnd = seeded(91);
    const p = this.o.anchor();
    const rays = 15;
    const rings = [0.12, 0.26, 0.44, 0.68, 1];
    const far = Math.hypot(s.w, s.h) * 0.75;
    const node = rings.map((r) => Array.from({ length: rays }, (_, i) => {
      const a = ((i + rnd() * 0.6) / rays) * TAU;
      const q = far * r * (0.85 + rnd() * 0.3);
      return { x: p.x + Math.cos(a) * q, y: p.y + Math.sin(a) * q };
    }));
    for (let i = 0; i < rays; i++) {
      this.cracks.push([{ x: p.x, y: p.y }, node[0][i], node[1][i], node[2][i]], [node[2][i], node[3][i], node[4][i]]);
      for (let k = 0; k < rings.length; k++) if (rnd() < 0.75) this.cracks.push([node[k][i], node[k][(i + 1) % rays]]);
    }
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.85 * this.a);
    s.shake(this.t < 1.5 ? 6 : 10 * this.a);
    if (!this.boom && this.t > 1.45) {
      this.boom = true;
      s.impact('invert', 0.1);
      s.impact('chroma', 0.35);
      s.impact('white', 0.12);
      s.shake(60);
      s.pulse(p.x, p.y, this.o.palette.main, 9);
      s.fx.explode(p.x, p.y, 90, s.h * 2.6, ['#ffffff', this.o.palette.main, this.o.palette.accent], 'streak', 20, 1.1);
      s.fx.explode(p.x, p.y, 60, s.h * 1.5, ['#ffffff', this.o.palette.main], 'star', 16, 1.6);
      s.fx.explode(p.x, p.y, 40, s.h * 1.4, [this.o.palette.main, '#1B0638'], 'shard', 34, 1.4);
    }
  }
  back(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main } = this.o.palette;
    c.save();
    c.globalAlpha = this.a * 0.9;
    const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, s.w * 0.8);
    g.addColorStop(0, rgba(main, 0.9));
    g.addColorStop(0.35, '#1B0638');
    g.addColorStop(1, '#05020E');
    c.fillStyle = g;
    c.fillRect(0, 0, s.w, s.h);
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const seed = step(this.t, 14);
    c.save();
    c.globalAlpha = this.a;
    // Shattered dimension grid.
    const reveal = easeOut(this.t / 0.5);
    c.lineJoin = 'bevel';
    for (const [w, color] of [[7, rgba(main, 0.5)], [2.2, core]] as const) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.beginPath();
      this.cracks.forEach((path, i) => {
        if (i / this.cracks.length > reveal) return;
        path.forEach((q, j) => c[j ? 'lineTo' : 'moveTo'](q.x, q.y));
      });
      c.stroke();
    }
    const join = clamp((this.t - 0.25) / 1.2);
    if (this.t < 1.45) {
      const gap = s.w * 0.4 * (1 - join * join);
      this.vortex(c, p.x - gap, p.y, s.h * (0.16 + join * 0.14), this.t, accent);
      this.vortex(c, p.x + gap, p.y, s.h * (0.16 + join * 0.14), -this.t, '#00E5FF');
      lightning(c, { x: p.x - gap, y: p.y }, { x: p.x + gap, y: p.y }, { spread: s.h * 0.12, width: 5, color: main, seed: seed + 1, branches: 5 });
    } else {
      const k = this.t - 1.45;
      const R = s.h * lerp(0.2, 0.62, easeOut(k / 0.9)) * this.o.size;
      this.vortex(c, p.x, p.y, R * 1.3, this.t * 1.6, main);
      glow(c, p.x, p.y, R * 2, main, 1);
      for (let i = 0; i < 12; i++) {
        const rnd = seeded(seed * 13 + i);
        const a = (i / 12) * TAU + rnd() * 0.5;
        const len = s.h * (0.6 + rnd() * 0.7);
        lightning(c, { x: p.x + Math.cos(a) * R * 0.5, y: p.y + Math.sin(a) * R * 0.5 }, { x: p.x + Math.cos(a) * len, y: p.y + Math.sin(a) * len },
          { spread: len * 0.16, width: 6, color: i % 2 ? '#0A0A0C' : main, core: i % 2 ? '#0A0A0C' : core, additive: i % 2 === 0, seed: seed * 13 + i });
      }
      disc(c, p.x, p.y, R * 0.52, '#1B0638');
      disc(c, p.x, p.y, R * 0.46, main);
      disc(c, p.x, p.y, R * 0.3, core);
      ring(c, p.x, p.y, R * 0.52, 4, core);
      speedLines(c, s.w, s.h, p, { count: 110, inner: s.h * 0.55, color: core, seed, alpha: 0.6 * clamp(1.6 - k) });
    }
    c.restore();
  }
  private vortex(c: Ctx, x: number, y: number, r: number, t: number, color: string) {
    glow(c, x, y, r * 1.9, color, 0.8);
    c.save();
    c.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      for (const [w, col] of [[0.1, color], [0.035, '#ffffff']] as const) {
        c.strokeStyle = col;
        c.lineWidth = r * w;
        c.beginPath();
        for (let k = 0; k <= 22; k++) {
          const u = k / 22;
          const a = i * (TAU / 5) + t * 7 + u * 3.6 * Math.sign(t || 1);
          c[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * u, y + Math.sin(a) * r * u);
        }
        c.stroke();
      }
    }
    disc(c, x, y, r * 0.2, '#ffffff');
    c.restore();
  }
}

export class Rasenshuriken extends Effect {
  protected life = 3.6;
  protected out = 0.35;
  protected maxHold = 6;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    s.impact('invert', 0.08);
    s.impact('chroma', 0.2);
    s.shake(36);
    s.pulse(p.x, p.y, this.o.palette.main, 7);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.5 * this.a);
    s.shake(5 * this.a);
    for (let i = 0; i < 3; i++) {
      const a = rand(0, TAU);
      const r = p.s * 3 * this.o.size;
      s.fx.add({
        x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, vx: -Math.sin(a) * 1100 + Math.cos(a) * 300, vy: Math.cos(a) * 1100 + Math.sin(a) * 300,
        color: i ? this.o.palette.main : '#ffffff', shape: 'streak', size: p.s * 0.2, life: 0.5, drag: 1,
      });
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const R = Math.min(p.s * 4.4, s.h * 0.44) * this.o.size * easeOutBack(this.t / 0.45);
    const spin = this.t * 15;
    const seed = step(this.t, 16);
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, p, { count: 90, inner: Math.max(R * 1.25, s.h * 0.45), color: core, seed, alpha: 0.5 });
    glow(c, p.x, p.y, R * 2.1, main, 0.9);
    for (let i = 0; i < 4; i++) {
      const k = (this.t * 1.7 + i / 4) % 1;
      ring(c, p.x, p.y, R * (0.8 + k * 1.1), lerp(9, 1, k), rgba(core, 0.8 * (1 - k)));
    }
    // Four curved blades, each with a ghosted afterimage.
    for (let ghost = 2; ghost >= 0; ghost--) {
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(spin + (i / 4) * TAU - ghost * 0.17);
        c.globalAlpha *= ghost ? 0.3 / ghost : 1;
        this.blade(c, R, ghost ? main : accent);
        if (!ghost) {
          c.scale(0.86, 0.72);
          this.blade(c, R, core);
        }
        c.restore();
      }
    }
    for (let i = 0; i < 7; i++) {
      const rnd = seeded(seed * 9 + i);
      const a = rnd() * TAU;
      lightning(c, { x: p.x + Math.cos(a) * R * 0.4, y: p.y + Math.sin(a) * R * 0.4 }, { x: p.x + Math.cos(a + 0.5) * R * 1.35, y: p.y + Math.sin(a + 0.5) * R * 1.35 },
        { spread: R * 0.16, width: 3, color: accent, seed: seed * 9 + i });
    }
    sphere(c, p.x, p.y, R * 0.36, this.t * 1.5, this.o.palette);
    c.restore();
  }
  private blade(c: Ctx, R: number, fill: string) {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(0, -R * 0.2);
    c.quadraticCurveTo(R * 0.6, -R * 0.46, R * 1.12, R * 0.1);
    c.quadraticCurveTo(R * 0.6, -R * 0.1, R * 0.12, R * 0.2);
    c.closePath();
    c.fill();
  }
}

export class FinalBeam extends BeamWave {
  protected life = 3.3;
  protected radius = 1.9;
  protected maxHold = 0;
  private fired = false;
  private static WIND = 0.7;

  protected enter(s: Stage) {
    s.impact('mono', 0.08);
    s.shake(20);
  }
  protected tick(dt: number, s: Stage) {
    const p = this.o.anchor();
    if (this.t < FinalBeam.WIND) {
      s.dim(0.7);
      s.shake(8);
      for (let i = 0; i < 4; i++) {
        const a = rand(0, TAU);
        s.fx.add({ x: p.x + Math.cos(a) * s.h * 0.6, y: p.y + Math.sin(a) * s.h * 0.6, color: i % 2 ? this.o.palette.main : this.o.palette.accent, shape: 'streak', size: 14, vx: -Math.sin(a) * 700, vy: Math.cos(a) * 700, life: 0.45, to: () => this.o.anchor() });
      }
      return;
    }
    if (!this.fired) {
      this.fired = true;
      s.impact('invert', 0.08);
      s.impact('chroma', 0.4);
      s.impact('white', 0.1);
      s.shake(60);
      s.pulse(p.x, p.y, this.o.palette.main, 8);
    }
    super.tick(dt, s);
    s.shake(16 * this.a);
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    if (this.t < FinalBeam.WIND) {
      const r = p.s * 1.4 * easeOut(this.t / FinalBeam.WIND) * (1 + 0.1 * Math.sin(this.t * 40));
      c.save();
      glow(c, p.x, p.y, r * 6, main, 1);
      glow(c, p.x, p.y, r * 3.4, accent, 1);
      disc(c, p.x, p.y, r * 1.15, main);
      disc(c, p.x, p.y, r * 0.9, accent);
      disc(c, p.x, p.y, r * 0.62, core);
      speedLines(c, s.w, s.h, p, { count: 100, inner: s.h * 0.4, color: core, seed: step(this.t, 16), alpha: 0.55 });
      c.restore();
      return;
    }
    const t = this.t;
    this.t = t - FinalBeam.WIND;
    super.front(c, s);
    windLines(c, s.w, s.h, this.t * 1.4, this.o.dir, main, 0.7 * this.a, 40);
    this.t = t;
  }
  /** Two strands, gold and azure, coil around the shared core. */
  protected wrap(c: Ctx, p: Anchor, r: number, len: number, s: Stage) {
    const { main, accent, core } = this.o.palette;
    c.lineCap = 'round';
    for (const [phase, color] of [[0, main], [Math.PI, accent]] as const) {
      for (const [w, col] of [[0.42, color], [0.13, core]] as const) {
        c.strokeStyle = col;
        c.lineWidth = r * w;
        c.beginPath();
        for (let k = 0; k <= 60; k++) {
          const u = k / 60;
          const x = p.x + this.o.dir * u * len;
          c[k ? 'lineTo' : 'moveTo'](x, p.y + Math.sin(u * 20 - this.t * 26 + phase) * r * 1.15);
        }
        c.stroke();
      }
    }
    const seed = step(this.t, 16);
    for (let i = 0; i < 5; i++) {
      const rnd = seeded(seed * 3 + i);
      const x = p.x + this.o.dir * rnd() * s.w * 0.7;
      lightning(c, { x, y: p.y + (rnd() - 0.5) * r }, { x: x + this.o.dir * s.w * 0.2, y: p.y + (rnd() - 0.5) * r * 5 }, { spread: r * 0.6, width: 4, color: main, seed: seed * 3 + i });
    }
  }
}

const REGISTRY: Record<VfxKind, new (o: EffectOptions) => Effect> = {
  void: InfiniteVoid,
  purple: HollowPurple,
  blackflash: BlackFlash,
  rasengan: Rasengan,
  chidori: Chidori,
  katon: Katon,
  kamehameha: BeamWave,
  spiritbomb: SpiritBomb,
  saiyan: SaiyanAura,
  orb: Rasengan,
  lightning: Chidori,
  fire: Katon,
  ring: VoidRing,
  beam: BeamWave,
  aura: SaiyanAura,
  overdrive: Overdrive,
  shuriken: Rasenshuriken,
  finalbeam: FinalBeam,
};

export const createEffect = (kind: VfxKind, o: EffectOptions): Effect => new REGISTRY[kind](o);
