/** The signature techniques of the anime this project is a fan of, drawn from scratch in code. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded, smooth } from '../math';
import type { Palette } from '../types';
import { ArcLightning, BeamWave, BodyAura, Torch } from './custom';
import { boltPath, burst, disc, glow, lick, lightning, ring, seal, speedLines, swoosh, type Ctx } from './draw';
import { Effect, INK, onTwos, step, strike, type Anchor, type Stage } from './effect';

/* ----------------------------- Cursed energy ----------------------------- */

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

/* -------------------------------- Chakra --------------------------------- */

/** Cel-shaded chakra sphere with orbiting ribbons. */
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

/** A fistful of lightning. The current crawls from the forearm to the fingertips and screams there. */
export class Chidori extends ArcLightning {}

/** Breath of fire: a cone from the mouth, or from the fingertips when no face is tracked, that feeds a rolling fireball. */
export class Katon extends Torch {
  protected source() {
    const { body } = this.o.anchor();
    return body.hasFace ? { x: body.x + this.o.dir * body.head * 0.1, y: body.top + body.head * 0.86 } : super.source();
  }
}

/* ---------------------------------- Ki ----------------------------------- */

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

/** Phase 2: the wave leaves both palms, with the charged ball still turning between them. */
export class Kamehameha extends BeamWave {
  protected radius = 1.3;
  protected muzzle(c: Ctx, p: Anchor, r: number) {
    const { main, accent, core } = this.o.palette;
    const R = r * (1.32 + 0.05 * Math.sin(this.t * 34));
    sphere(c, p.x, p.y, R, this.t * 1.5, this.o.palette);
    // Long thin rays, under a ball that burns out to white.
    for (let i = 0; i < 7; i++) {
      const rnd = seeded(step(this.t, 9) * 7 + i);
      lick(c, p.x, p.y, rnd() * TAU, R * (1.7 + rnd() * 2), R * 0.1, 0, rgba(i % 2 ? core : accent, 0.85));
    }
    disc(c, p.x, p.y, R * 0.74, core);
    glow(c, p.x, p.y, R * 1.5, core, 1);
    // Two currents wind down the wave from the hands.
    for (let i = 0; i < 2; i++) swoosh(c, p.x, p.y, R * (1.35 + i * 0.3), onTwos(this.t, 18) * (9 - i * 4), 2.6, R * 0.16, i ? core : main, { flat: 0.4, tilt: -0.3 - i * 0.9 });
  }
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
    const { main, core } = this.o.palette;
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

/** Golden flames around the body, and the hair to go with them. */
export class SaiyanAura extends BodyAura {
  front(c: Ctx, s: Stage) {
    super.front(c, s);
    const { body } = this.o.anchor();
    if (!body.hasFace) return;
    c.save();
    c.globalAlpha = this.a;
    this.hair(c, body);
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
