/**
 * One class per technique. Effects are anchored to a live hand, so they follow it while the
 * sign is held. `back` draws behind the person, `front` draws over them.
 */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded, smooth } from '../math';
import type { Palette, VfxKind } from '../types';
import {
  beam, boltPath, burst, disc, glow, lick, lightning, ring, seal, speedLines, swoosh, windLines, type Ctx, type V2,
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
  /** Only known when a face is tracked. */
  mouth?: V2;
  /** Body box, estimated from the face when it is visible. */
  body: { x: number; top: number; head: number; hasFace: boolean };
}

export interface Stage {
  w: number;
  h: number;
  fx: Particles;
  shake(amount: number): void;
  /** `at` centres drawn impact frames on the hand. */
  impact(kind: ImpactKind, seconds: number, at?: { x: number; y: number; color: string }): void;
  hitstop(seconds: number): void;
  dim(amount: number): void;
  pulse(x: number, y: number, color: string, size: number): void;
}
export type ImpactKind = 'invert' | 'mono' | 'chroma' | 'white' | 'border' | 'ink';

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
/** Time rounded to animation frames, so whole shapes move on twos. */
const onTwos = (t: number, fps = 14) => Math.floor(t * fps) / fps;

const INK = '#0A0A0C';
/** The hit itself: a drawn ink frame on the hand, held for a beat. */
function strike(s: Stage, at: V2, color: string, seconds = 0.1) {
  s.impact('ink', seconds, { x: at.x, y: at.y, color });
  s.hitstop(seconds);
}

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
    const { x, y } = this.o.anchor();
    strike(s, { x, y }, this.o.palette.main, 0.12);
    s.shake(18);
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.72 * this.a * smooth(0, 0.4, this.t));
  }
  back(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    // The domain opens behind the caster's head, with the hand sign in front of it.
    const x = p.body.x;
    const y = p.body.hasFace ? p.body.top + p.body.head * 0.5 : p.y;
    const open = easeOut(this.t / 0.7);
    const R = s.h * 0.34 * this.o.size * open;
    const far = Math.hypot(s.w, s.h);
    const tt = onTwos(this.t, 16);
    c.save();
    c.globalAlpha = this.a;
    c.beginPath();
    c.arc(x, y, far * open, 0, TAU);
    c.clip();
    const g = c.createRadialGradient(x, y, R * 0.8, x, y, far * 0.75);
    g.addColorStop(0, '#2B0B63');
    g.addColorStop(0.3, '#12052E');
    g.addColorStop(1, '#030108');
    c.fillStyle = g;
    c.fillRect(0, 0, s.w, s.h);
    glow(c, x - s.w * 0.28, y - s.h * 0.1, s.h * 0.75, main, 0.5);
    glow(c, x + s.w * 0.3, y + s.h * 0.24, s.h * 0.62, '#2F6BFF', 0.42);
    // Stars fall outward and stretch into streaks with speed.
    for (const d of this.dust) {
      const u = (d.d + this.t * (0.12 + d.v * 2.4)) % 1;
      const r = R * 1.1 + u * u * far * 0.75;
      const ca = Math.cos(d.a);
      const sa = Math.sin(d.a);
      const len = (6 + u * u * s.h * 0.2) * (this.t < 0.9 ? 2.4 : 1);
      const w = d.s * (0.5 + u * 1.7);
      c.fillStyle = d.s > 1.9 ? accent : core;
      c.globalAlpha = this.a * clamp(u * 5);
      c.beginPath();
      c.moveTo(x + ca * r, y + sa * r);
      c.lineTo(x + ca * (r + len) - sa * w, y + sa * (r + len) + ca * w);
      c.lineTo(x + ca * (r + len) + sa * w, y + sa * (r + len) - ca * w);
      c.fill();
    }
    c.globalAlpha = this.a;
    // Brushed light circling a hole with nothing in it.
    glow(c, x, y, R * 2.7, main, 0.95);
    for (let i = 0; i < 16; i++) {
      const rnd = seeded(i + 11);
      const r = R * (1.02 + rnd() * 0.42);
      const from = rnd() * TAU + tt * (1.5 + rnd() * 1.6);
      swoosh(c, x, y, r, from, 1.2 + rnd() * 1.9, R * (0.05 + rnd() * 0.13), [core, accent, main][i % 3], { grow: 0.1 });
    }
    disc(c, x, y, R * 1.02, '#020005');
    ring(c, x, y, R * 1.02, R * 0.035, core);
    seal(c, x, y, R * 1.85, this.t * 0.22, accent, 0.4 * open);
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
      strike(s, { x, y }, this.o.palette.main, 0.13);
      s.impact('chroma', 0.24);
      s.shake(34);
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
      // Letting go fires it: it rushes the camera and is gone.
      const r = p.s * (1.75 + 0.12 * Math.sin(this.t * 16)) * this.o.size * easeOutBack(k / 0.3) * (1 + Math.pow(1 - this.a, 2) * 7);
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
      const tt = onTwos(this.t, 16);
      // Space folds in around it.
      for (let i = 0; i < 8; i++) {
        const u = (tt * 1.4 + i / 8) % 1;
        swoosh(c, p.x, y, r * lerp(2.5, 1.05, u), i * 0.8 + u * 3, 1.5, r * 0.16 * u, i % 2 ? INK : rgba(main, u), { grow: -0.2 });
      }
      // The edge boils, so it never looks like a clean circle.
      const edge = (k: number, fill: string, wob: number, sd: number) => {
        const rnd = seeded(sd);
        const n = 22;
        const pts = Array.from({ length: n }, (_, i) => {
          const a = (i / n) * TAU;
          const q = r * k * (1 + (rnd() - 0.4) * wob);
          return { x: p.x + Math.cos(a) * q, y: y + Math.sin(a) * q };
        });
        c.fillStyle = fill;
        c.beginPath();
        pts.forEach((q, i) => {
          const m = pts[(i + 1) % n];
          c[i ? 'quadraticCurveTo' : 'moveTo'](q.x, q.y, (q.x + m.x) / 2, (q.y + m.y) / 2);
        });
        c.closePath();
        c.fill();
      };
      edge(1.1, INK, 0.16, seed + 1);
      edge(1.02, '#5B13B8', 0.12, seed + 2);
      edge(0.86, main, 0.08, seed + 3);
      for (let i = 0; i < 9; i++) {
        const rnd = seeded(i + 60);
        swoosh(c, p.x, y, r * (0.94 - i * 0.07), rnd() * TAU + tt * (7 + i), 1.6 + rnd(), r * 0.13, [core, '#5B13B8', '#D8B4FE'][i % 3], { flat: 0.5 + rnd() * 0.5, tilt: rnd() * 3, grow: -0.2 });
      }
      glow(c, p.x, y, r * 0.95, core, 1);
      c.fillStyle = core;
      burst(c, p.x, y, r * 0.46, 10, seed + 4, 0.55);
      c.fill();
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
    s.impact('border', 0.24);
    s.impact('chroma', 0.16);
    strike(s, { x, y }, this.o.palette.main, 0.14);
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
    strike(s, { x, y }, this.o.palette.main, 0.08);
    s.shake(14);
    s.pulse(x, y, this.o.palette.main, 3);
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
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const S = p.s * this.o.size;
    // Letting go makes it swell and tear open.
    const r = S * 1.3 * easeOutBack(this.t / 0.35) * (1 + (1 - this.a) * 1.6);
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, p, { count: 54, inner: s.h * 0.5, color: this.o.palette.core, seed: step(this.t, 14), alpha: 0.45 * clamp(1 - this.t * 0.7) });
    // Wide rings of wind sweep around the forearm.
    for (let i = 0; i < 4; i++) {
      const k = (onTwos(this.t, 18) * 1.3 + i / 4) % 1;
      swoosh(c, p.x, p.y, r * (1.3 + k * 1.5), k * 5 + i * 1.7, 2.4, r * 0.13 * (1 - k), rgba(i % 2 ? this.o.palette.core : this.o.palette.main, 0.9 * (1 - k)), { flat: 0.36, tilt: -0.25, grow: 0.15 });
    }
    sphere(c, p.x, p.y, r, this.t, this.o.palette);
    c.restore();
  }
}

export function sphere(c: Ctx, x: number, y: number, r: number, t: number, pal: Palette) {
  if (r <= 1) return;
  const { main, accent, core } = pal;
  const tt = onTwos(t, 18);
  glow(c, x, y, r * 3, main, 0.85);
  // Wind torn loose from the ball: ink first, colour on top.
  for (let i = 0; i < 7; i++) {
    const rnd = seeded(i + 21);
    const from = rnd() * TAU + tt * (6 + rnd() * 5);
    const q = r * (1.1 + rnd() * 0.42);
    const w = r * (0.07 + rnd() * 0.09);
    swoosh(c, x, y, q, from, 1.1 + rnd(), w * 1.7, INK, { grow: 0.12 });
    swoosh(c, x, y, q, from, 1.1 + rnd(), w, i % 3 ? main : core, { grow: 0.12 });
  }
  disc(c, x, y, r * 1.045, INK);
  disc(c, x, y, r, accent);
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.clip();
  // A shade that stays on one side makes it read as a ball.
  disc(c, x - r * 0.1, y - r * 0.12, r * 0.93, main);
  // Currents wrap the ball in tilted bands and collapse toward the core.
  for (let i = 0; i < 13; i++) {
    const rnd = seeded(i + 5);
    const q = r * (0.98 - i * 0.055);
    const dir = i % 4 === 3 ? -1 : 1;
    swoosh(c, x, y, q, rnd() * TAU + tt * dir * (8 + i * 1.3), dir * (1.7 + rnd() * 1.4), r * (0.2 - i * 0.008), i % 3 === 0 ? core : i % 3 === 1 ? rgba(accent, 0.9) : rgba(core, 0.6),
      { flat: 0.42 + rnd() * 0.55, tilt: rnd() * Math.PI, grow: -0.24 });
  }
  c.restore();
  glow(c, x, y, r * 1.1, core, 0.95);
  c.fillStyle = core;
  burst(c, x, y, r * 0.52, 9, step(t, 16) + 1, 0.5);
  c.fill();
  swoosh(c, x, y, r * 0.86, 3.5, 1.2, r * 0.09, '#ffffff', { belly: 0.5 });
}

/** Fractal arcs between wrist and fingertips. Also used for custom Lightning techniques. */
export class Chidori extends Effect {
  protected life = 2.1;
  protected out = 0.25;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p.index, this.o.palette.main);
    s.shake(20);
    s.pulse(p.index.x, p.index.y, this.o.palette.main, 2.2);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.5 * this.a);
    s.shake(3 * this.a);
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
    const flick = seeded(seed)() * 0.3 + 0.75;
    const S = p.s * this.o.size;
    c.save();
    c.globalAlpha = this.a;
    glow(c, tip.x, tip.y, S * 6, main, flick);
    glow(c, tip.x, tip.y, S * 2.2, core, flick);
    const w = Math.max(2, S * 0.05);
    // Current crawls up the forearm and round the hand.
    const arm = { x: p.wrist.x + (p.wrist.x - p.middle.x) * 0.9, y: p.wrist.y + (p.wrist.y - p.middle.y) * 0.9 };
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * S * 0.35;
      lightning(c, { x: arm.x + off, y: arm.y }, { x: tip.x + off * 0.5, y: tip.y }, { spread: S * 0.55, width: w * (i === 1 ? 1 : 0.7), color: i === 1 ? main : accent, core, seed: seed + i * 40, branches: 3, ink: rgba(INK, 0.55) });
    }
    // Long arcs jump out, hold for a couple of frames, then jump somewhere else.
    for (let i = 0; i < 10; i++) {
      const rnd = seeded(step(this.t + i * 0.031, 10) * 5 + i);
      const a = (i / 10) * TAU + rnd();
      const len = S * (1.8 + rnd() * rnd() * 7);
      lightning(c, tip, { x: tip.x + Math.cos(a) * len, y: tip.y + Math.sin(a) * len }, {
        spread: len * 0.2, width: w * (0.6 + rnd()), color: i % 2 ? main : accent, core, seed: seed * 5 + i, branches: 3, ink: rgba(INK, 0.6),
      });
    }
    // A jagged ball of light at the fingertips: ink, colour, white.
    for (const [k, fill, n] of [[1.5, INK, 0], [1.38, main, 0], [1.02, accent, 1], [0.78, core, 2]] as const) {
      c.fillStyle = fill;
      burst(c, tip.x, tip.y, S * k * flick, 11, seed + n, 0.46);
      c.fill();
    }
    speedLines(c, s.w, s.h, tip, { count: 60, inner: s.h * 0.55, color: core, seed, alpha: 0.4 * clamp(1 - this.t) });
    c.restore();
  }
}

/** Breath of fire: a cone from the mouth, or from the fingertips when no face is tracked, that feeds a rolling fireball. */
export class Katon extends Effect {
  protected life = 2.6;
  protected out = 0.45;

  private source() {
    const p = this.o.anchor();
    return p.mouth ?? { x: p.x, y: p.y - p.s * 0.7 };
  }
  private ball(s: Stage) {
    const from = this.source();
    const grow = easeOut((this.t - 0.12) / 0.8);
    // Once the breath stops, the ball rolls on out of the frame.
    const away = (1 - this.a) * s.w * 0.4;
    const R = s.h * 0.25 * this.o.size * grow;
    return { x: from.x + this.o.dir * (s.h * 0.62 * grow + away), y: from.y + s.h * 0.04 * grow, R, from, grow };
  }
  protected enter(s: Stage) {
    const at = this.source();
    strike(s, at, this.o.palette.main);
    s.shake(20);
    s.pulse(at.x, at.y, this.o.palette.main, 3);
  }
  protected tick(_dt: number, s: Stage) {
    const { x, y, R } = this.ball(s);
    s.dim(0.45 * this.a);
    s.shake(5 * this.a);
    for (let i = 0; i < 2; i++) {
      const a = rand(0, TAU);
      s.fx.add({
        x: x + Math.cos(a) * R, y: y + Math.sin(a) * R, vx: Math.cos(a) * 260 + this.o.dir * 120, vy: -rand(160, 620),
        color: Math.random() < 0.6 ? this.o.palette.core : this.o.palette.main, size: rand(6, 13), life: 0.8, shape: 'streak', drag: 0.6,
      });
    }
    if (Math.random() < 0.3) {
      s.fx.add({ x: x + rand(-0.7, 0.7) * R, y: y - R * 1.1, vx: rand(-60, 60) - this.o.dir * 60, vy: -rand(90, 220), color: '#3B2A2E', size: R * rand(0.12, 0.26), life: 1.1, shape: 'puff' });
    }
  }
  front(c: Ctx, s: Stage) {
    const { main, accent, core } = this.o.palette;
    const { x, y, R, from, grow } = this.ball(s);
    if (R < 2) return;
    const tt = onTwos(this.t, 14);
    const dir = this.o.dir;
    c.save();
    c.globalAlpha = this.a;
    glow(c, x, y, R * 3.6, main, 0.85);
    glow(c, from.x, from.y, R * 1.2, core, 0.6 * grow);
    speedLines(c, s.w, s.h, { x, y }, { count: 50, inner: s.h * 0.52, color: core, seed: step(this.t, 14), alpha: 0.35 });
    const bands = [[INK, 1.09], [accent, 1], [main, 0.8], [core, 0.56], ['#FFFBE0', 0.3]] as const;
    const heading = Math.atan2(y - from.y, x - from.x);
    for (const [fill, k] of bands) {
      // The breath: overlapping licks that widen toward the ball.
      for (let i = 0; i < 7; i++) {
        const u = (tt * 2.6 + i / 7) % 1;
        const d = Math.hypot(x - from.x, y - from.y);
        const w = lerp(R * 0.12, R * 0.95, u) * k;
        lick(c, from.x + Math.cos(heading) * d * u * 0.75, from.y + Math.sin(heading) * d * u * 0.75, heading + Math.sin(i * 2.4 + tt * 9) * 0.16, d * 0.42, w, Math.sin(i + tt * 12) * w * 0.4, fill);
      }
      // Flames peel off the ball and whip up and back.
      const n = 17;
      for (let i = 0; i < n; i++) {
        const rnd = seeded(i * 3 + 9);
        const a = (i / n) * TAU + tt * dir * 1.5;
        const up = Math.max(0, -Math.sin(a));
        const pulse = 0.5 + 0.5 * Math.sin(tt * (9 + rnd() * 6) + i * 2.1);
        const len = R * (0.34 + up * 0.75 + pulse * 0.42) * k;
        const lean = a + (up > 0 ? -dir * 0.35 : dir * 0.5);
        lick(c, x + Math.cos(a) * R * 0.72 * k, y + Math.sin(a) * R * 0.72 * k, lean, len, R * 0.52 * k, -dir * len * 0.3, fill);
      }
      disc(c, x, y, R * 0.88 * k, fill);
    }
    // Rolling currents inside the ball.
    for (let i = 0; i < 10; i++) {
      const rnd = seeded(i + 31);
      swoosh(c, x, y, R * (0.92 - i * 0.06), rnd() * TAU + tt * dir * (5 + i * 0.6), dir * (1 + rnd()), R * 0.12, i % 3 === 0 ? accent : i % 3 === 1 ? main : '#FFFBE0', { flat: 0.7 + rnd() * 0.3, tilt: rnd() * 3, grow: -0.15 });
    }
    c.restore();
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
    for (let i = 0; i < 12; i++) {
      const k = 1 - ((onTwos(this.t, 20) * 1.6 + i / 12) % 1);
      swoosh(c, p.x, p.y, r * (1.2 + k * 3.6), i * 0.63 + k * 1.9, 0.9, r * 0.2 * (1.1 - k), i % 3 ? accent : core, { grow: -0.25 });
    }
    sphere(c, p.x, p.y, r * 1.1, this.t, this.o.palette);
    // Rays leak between the fingers.
    for (let i = 0; i < 8; i++) {
      const rnd = seeded(step(this.t, 9) * 5 + i);
      lick(c, p.x, p.y, rnd() * TAU, r * (2 + rnd() * 3.6), r * 0.3, 0, rgba(i % 2 ? core : accent, 0.75));
    }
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
    strike(s, p, this.o.palette.main, 0.13);
    s.impact('chroma', 0.24);
    s.shake(36);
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
    // Rings of pressure slide down the beam, squeezed by perspective.
    for (let i = 0; i < 6; i++) {
      const u = (onTwos(this.t, 20) * 1.9 + i / 6) % 1;
      const rx = p.x + this.o.dir * len * u;
      const q = r * (1.5 + u * 0.9);
      for (const [w, fill] of [[0.34, INK], [0.2, i % 2 ? core : accent]] as const) {
        swoosh(c, rx, p.y, q, -1.9, 3.8, r * w, fill, { flat: 1, tilt: this.o.dir > 0 ? 0 : Math.PI, belly: 0.5 });
      }
    }
    // Force blown back past the hands.
    for (let i = 0; i < 9; i++) {
      const rnd = seeded(step(this.t, 14) * 3 + i);
      const a = (this.o.dir > 0 ? Math.PI : 0) + (rnd() - 0.5) * 2.4;
      const l = r * (1.6 + rnd() * 2.6);
      lick(c, p.x, p.y, a, l * 1.08, r * 0.62, (rnd() - 0.5) * r, INK);
      lick(c, p.x, p.y, a, l, r * 0.46, (rnd() - 0.5) * r * 0.6, i % 2 ? main : core);
    }
    disc(c, p.x, p.y, r * 1.42, INK);
    disc(c, p.x, p.y, r * 1.34, main);
    disc(c, p.x, p.y, r * 1.12, accent);
    c.fillStyle = core;
    burst(c, p.x, p.y, r * 1.5, 12, step(this.t, 14) + 1, 0.62);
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
      strike(s, { x: p.x, y: s.h * 0.62 }, this.o.palette.main, 0.16);
      s.impact('white', 0.3);
      s.impact('chroma', 0.3);
      s.shake(48);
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
    // Clouds of light drift around it before they are drawn in.
    const tt = onTwos(this.t, 14);
    for (let i = 0; i < 10; i++) {
      const rnd = seeded(i + 40);
      const from = rnd() * TAU + tt * (0.8 + rnd());
      const q = R * (1.08 + rnd() * 0.3);
      swoosh(c, x, y, q, from, 1.4 + rnd(), R * 0.1, rgba(INK, 0.8), { grow: -0.08 });
      swoosh(c, x, y, q, from, 1.4 + rnd(), R * 0.055, i % 2 ? main : core, { grow: -0.08 });
    }
    disc(c, x, y, R * 1.025, INK);
    disc(c, x, y, R, '#0B6FD6');
    c.save();
    c.beginPath();
    c.arc(x, y, R, 0, TAU);
    c.clip();
    disc(c, x - R * 0.08, y - R * 0.1, R * 0.95, main);
    disc(c, x - R * 0.12, y - R * 0.14, R * 0.74, '#BFF3FF');
    for (let i = 0; i < 12; i++) {
      const rnd = seeded(i + 80);
      swoosh(c, x, y, R * (0.98 - i * 0.05), rnd() * TAU + tt * (1.6 + rnd()), 1.4 + rnd() * 1.4, R * 0.13, i % 3 ? rgba(core, 0.85) : rgba(main, 0.8), { flat: 0.4 + rnd() * 0.6, tilt: rnd() * 3, grow: -0.2 });
    }
    c.restore();
    glow(c, x, y, R * 1.15, core, 0.9);
    if (this.dropAt) speedLines(c, s.w, s.h, { x, y }, { count: 80, inner: R * 1.3, color: core, seed: step(this.t, 14), alpha: 0.7, width: 0.02 });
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
    strike(s, { x: p.body.x, y: p.body.top + p.body.head * 0.6 }, this.o.palette.main, 0.13);
    s.shake(30);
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
    speedLines(c, s.w, s.h, { x: body.x, y: body.top + body.head }, { count: 70, inner: s.h * 0.55, color: core, seed: step(this.t, 14), alpha: 0.5 });
    for (const [fill, grow] of [[INK, 1.36], [accent, 1.3], [main, 1.1], [core, 0.84]] as const) this.flames(c, s, body, grow * k, fill);
    c.restore();
  }
  /** Rising tongues along the body outline. Each keeps its own rhythm, so the fire flows instead of flickering. */
  private flames(c: Ctx, s: Stage, body: Anchor['body'], k: number, fill: string) {
    if (k <= 0) return;
    const tt = onTwos(this.t, 15);
    const W = body.head * 1.5 * k;
    const bottom = s.h * 1.05;
    const top = body.top + body.head * 0.1;
    const outline = (u: number) => {
      const side = Math.abs(u);
      return { x: body.x + Math.sign(u) * W * Math.pow(side, 0.6), y: lerp(top, bottom, Math.pow(side, 2)) };
    };
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(body.x - W, bottom);
    for (let i = 0; i <= 24; i++) {
      const q = outline((i / 24) * 2 - 1);
      c.lineTo(q.x, q.y);
    }
    c.lineTo(body.x + W, bottom);
    c.fill();
    const n = 30;
    for (let i = 0; i < n; i++) {
      const rnd = seeded(i * 5 + 2);
      const rise = (tt * (1.5 + rnd() * 0.9) + rnd()) % 1;
      const u0 = (i / (n - 1)) * 2 - 1;
      // Tongues travel up the outline toward the crown, swell, then thin out.
      const u = u0 * (1 - rise * 0.28);
      const q = outline(u);
      const len = body.head * k * (0.75 + rnd() * 0.9) * (0.45 + Math.sin(rise * Math.PI) * 0.8) * (1.25 - Math.abs(u) * 0.35);
      lick(c, q.x - Math.sign(u) * W * 0.06, q.y + len * 0.2, -Math.PI / 2 + u * 0.5, len, body.head * 0.42 * k, Math.sin(tt * 10 + i) * len * 0.12 - u * len * 0.22, fill);
    }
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
