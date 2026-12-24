/** The six effects a player can give to a sign trained in the Dojo. They take any palette. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded } from '../math';
import { beam, burst, disc, glow, lick, lightning, ring, seal, speedLines, swoosh, windLines, type Ctx } from './draw';
import { Effect, INK, onTwos, step, strike, type Anchor, type Stage } from './effect';
import { gem } from './shapes';

/** A cut gem that turns in the palm with slivers of itself in orbit. */
export class GemOrb extends Effect {
  protected life = 2.4;

  protected enter(s: Stage) {
    const { x, y, s: palm } = this.o.anchor();
    strike(s, { x, y }, this.o.palette.main, 0.08);
    s.shake(14);
    s.pulse(x, y, this.o.palette.main, 3);
    s.fx.explode(x, y, 26, palm * 9, [this.o.palette.main, this.o.palette.core], 'shard', palm * 0.16);
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    // Letting go makes it swell and break.
    const r = p.s * this.o.size * 1.25 * easeOutBack(this.t / 0.35) * (1 + (1 - this.a) * 1.6);
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, p, { count: 54, inner: s.h * 0.5, color: this.o.palette.core, seed: step(this.t, 14), alpha: 0.45 * clamp(1 - this.t * 0.7) });
    gem(c, p.x, p.y, r, this.t, this.o.palette);
    c.restore();
  }
}

/** Fractal arcs between wrist and fingertips. */
export class ArcLightning extends Effect {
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

/** A torch: flame leaves the hand and feeds a rolling fireball. */
export class Torch extends Effect {
  protected life = 2.6;
  protected out = 0.45;

  protected source() {
    const p = this.o.anchor();
    return { x: p.x, y: p.y - p.s * 0.7 };
  }
  private ball(s: Stage) {
    const from = this.source();
    const grow = easeOut((this.t - 0.12) / 0.8);
    // Once the torch goes out, the ball rolls on out of the frame.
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
      // The torch: overlapping licks that widen toward the ball.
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

/** A straight beam from the hands. */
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
    this.muzzle(c, p, r);
    c.restore();
  }
  /** The light at the hands, where the beam leaves them. */
  protected muzzle(c: Ctx, p: Anchor, r: number) {
    const { main, accent, core } = this.o.palette;
    disc(c, p.x, p.y, r * 1.42, INK);
    disc(c, p.x, p.y, r * 1.34, main);
    disc(c, p.x, p.y, r * 1.12, accent);
    c.fillStyle = core;
    burst(c, p.x, p.y, r * 1.5, 12, step(this.t, 14) + 1, 0.62);
    c.fill();
  }
  /** Anything that coils around the beam. */
  protected wrap(_c: Ctx, _p: Anchor, _r: number, _len: number, _s: Stage) {}
}

/** Seals and shockwaves. */
export class SealRing extends Effect {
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

/** Jagged flames around the body outline. */
export class BodyAura extends Effect {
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
    const seed = step(this.t, 12);
    for (let i = 0; i < 4; i++) {
      const rnd = seeded(seed * 3 + i);
      const x = body.x + (rnd() - 0.5) * body.head * 3.4;
      const y = body.top + rnd() * s.h * 0.6;
      if (rnd() < 0.6) lightning(c, { x, y }, { x: x + (rnd() - 0.5) * 120, y: y + 60 + rnd() * 90 }, { spread: 26, width: 2.4, color: main, core, seed: seed * 3 + i, branches: 1 });
    }
    c.restore();
  }
}
