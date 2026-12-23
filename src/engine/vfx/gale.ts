/** The Gale school: cranes, needle, river, spire and kites. Hayate's techniques. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded, smooth } from '../math';
import { brush, disc, glow, lick, speedLines, star4, swoosh, windLines, type Ctx, type V2 } from './draw';
import { Effect, INK, onTwos, step, strike, type Anchor, type Stage } from './effect';
import { crest, flock, funnel, kite, needle, spark } from './shapes';

/** Folded cranes wheel around the palm. Letting go sends them out over the frame. */
export class CraneSquall extends Effect {
  protected life = 2.5;

  protected enter(s: Stage) {
    const { x, y, s: palm } = this.o.anchor();
    strike(s, { x, y }, this.o.palette.main, 0.08);
    s.shake(14);
    s.pulse(x, y, this.o.palette.main, 3);
    s.fx.explode(x, y, 26, palm * 9, ['#ffffff', this.o.palette.main], 'shard', palm * 0.14);
  }
  protected tick(_dt: number, s: Stage) {
    const { x, y, s: palm } = this.o.anchor();
    if (Math.random() < 0.6) s.fx.add({ x: x + rand(-2, 2) * palm, y: y + rand(-2, 2) * palm, vx: rand(-200, 200), vy: rand(-160, 60), color: Math.random() < 0.6 ? '#ffffff' : this.o.palette.main, shape: 'shard', size: palm * 0.09, life: 0.7 });
  }
  private draw(c: Ctx, s: Stage, front: boolean) {
    const p = this.o.anchor();
    const r = Math.min(p.s * 2.5, s.h * 0.3) * this.o.size * easeOutBack(this.t / 0.4) * (1 + Math.pow(1 - this.a, 1.4) * 4);
    flock(c, p.x, p.y, r, this.t * 1.1, 13, p.s * 0.72 * this.o.size, front, this.o.palette);
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, core } = this.o.palette;
    const r = p.s * 1.5 * this.o.size * easeOut(this.t / 0.3);
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, p, { count: 54, inner: s.h * 0.5, color: core, seed: step(this.t, 14), alpha: 0.45 * clamp(1 - this.t * 0.7) });
    this.draw(c, s, false);
    glow(c, p.x, p.y, r * 2, main, 0.6);
    // The wind they ride on.
    for (let i = 0; i < 5; i++) {
      const k = (onTwos(this.t, 18) * 1.2 + i / 5) % 1;
      const q = r * (0.9 + k * 1.7);
      swoosh(c, p.x, p.y, q, k * 5 + i * 1.7, 2.2, r * 0.17 * (1 - k), rgba(INK, 1 - k), { flat: 0.42, tilt: -0.12, grow: 0.15 });
      swoosh(c, p.x, p.y, q, k * 5 + i * 1.7, 2.2, r * 0.1 * (1 - k), rgba(i % 2 ? core : main, 1 - k), { flat: 0.42, tilt: -0.12, grow: 0.15 });
    }
    this.draw(c, s, true);
    c.restore();
  }
}

/** Two fingers become the hilt of a blade as tall as the sky. */
export class SkyNeedle extends Effect {
  protected life = 2.1;
  protected out = 0.28;

  private aim() {
    const p = this.o.anchor();
    const tip = { x: (p.index.x + p.middle.x) / 2, y: (p.index.y + p.middle.y) / 2 };
    return { tip, angle: Math.atan2(tip.y - p.wrist.y, tip.x - p.wrist.x), s: p.s * this.o.size };
  }
  protected enter(s: Stage) {
    const { tip } = this.aim();
    strike(s, tip, this.o.palette.main);
    s.shake(20);
    s.pulse(tip.x, tip.y, this.o.palette.main, 2.4);
  }
  protected tick(_dt: number, s: Stage) {
    const { tip, angle, s: S } = this.aim();
    s.dim(0.45 * this.a);
    s.shake(2 * this.a);
    const u = rand(0, 1);
    s.fx.add({ x: tip.x + Math.cos(angle) * s.h * u, y: tip.y + Math.sin(angle) * s.h * u, vx: rand(-1, 1) * S * 5, vy: rand(-1, 1) * S * 5, color: Math.random() < 0.6 ? this.o.palette.core : this.o.palette.main, shape: 'shard', size: S * 0.1, life: 0.6 });
  }
  front(c: Ctx, s: Stage) {
    const { tip, angle, s: S } = this.aim();
    const { main, accent, core } = this.o.palette;
    const len = s.h * 1.05 * easeOut(this.t / 0.12) * this.o.size;
    const flick = 0.9 + seeded(step(this.t, 20))() * 0.2;
    // Letting go throws it.
    const fly = Math.pow(1 - this.a, 2) * s.h * 1.2;
    const at = { x: tip.x + Math.cos(angle) * fly, y: tip.y + Math.sin(angle) * fly };
    c.save();
    c.globalAlpha = Math.min(1, this.a * 2);
    glow(c, at.x, at.y, S * 5, main, 0.9);
    for (let i = 1; i < 5; i++) glow(c, at.x + Math.cos(angle) * len * i * 0.18, at.y + Math.sin(angle) * len * i * 0.18, S * (3 - i * 0.4), main, 0.6);
    // Two outriders, then the blade.
    for (const side of [-1, 1]) {
      const off = S * 0.95 * easeOutBack((this.t - 0.08) / 0.25);
      const bx = at.x + Math.cos(angle + (side * Math.PI) / 2) * off + Math.cos(angle) * S * 0.7;
      const by = at.y + Math.sin(angle + (side * Math.PI) / 2) * off + Math.sin(angle) * S * 0.7;
      needle(c, bx, by, len * 0.36 * (0.95 + 0.05 * Math.sin(this.t * 20 + side)), S * 0.17, angle + side * 0.03, { main: accent, accent: '#065F66', core });
    }
    needle(c, at.x, at.y, len, S * 0.36 * flick, angle, this.o.palette);
    // Collars of pressure climb the blade.
    for (let i = 0; i < 5; i++) {
      const u = (onTwos(this.t, 20) * 1.7 + i / 5) % 1;
      const q = S * (1.35 - u * 0.9);
      const x = at.x + Math.cos(angle) * len * u * 0.9;
      const y = at.y + Math.sin(angle) * len * u * 0.9;
      swoosh(c, x, y, q, 0.25, Math.PI - 0.5, q * 0.3, INK, { flat: 0.34, tilt: angle + Math.PI / 2, belly: 0.5 });
      swoosh(c, x, y, q, 0.25, Math.PI - 0.5, q * 0.17, i % 2 ? core : main, { flat: 0.34, tilt: angle + Math.PI / 2, belly: 0.5 });
    }
    spark(c, at.x, at.y, S * 0.95 * flick, step(this.t, 16) + 1, main, core);
    speedLines(c, s.w, s.h, tip, { count: 60, inner: s.h * 0.55, color: core, seed: step(this.t, 16), alpha: 0.4 * clamp(1 - this.t) });
    c.restore();
  }
}

/** Phase 1 of the river: water gathers in the cupped hands with stars in it. */
export class RiverCharge extends Effect {
  protected life = 0.4;
  protected maxHold = 6;
  protected out = 0.15;

  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.35 * smooth(0, 0.6, this.t));
    if (this.t > 0.6) s.shake(3);
    for (let i = 0; i < 2; i++) {
      s.fx.add({ x: p.x + rand(-6, 6) * p.s, y: p.y - rand(2, 6) * p.s, vy: rand(80, 300), color: Math.random() < 0.5 ? this.o.palette.main : this.o.palette.core, shape: i ? 'star' : 'dot', size: p.s * rand(0.06, 0.13), life: 0.6, to: () => this.o.anchor() });
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const r = p.s * lerp(0.7, 1.75, smooth(0, 1.6, this.t)) * this.o.size;
    const tt = onTwos(this.t, 18);
    c.save();
    c.globalAlpha = this.a;
    glow(c, p.x, p.y, r * 3, main, 0.85);
    // Streams pour in from both sides of the frame.
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const lift = (i - 2.5) * 0.24;
      const u = (tt * 1.5 + i / 6) % 1;
      const pts: V2[] = Array.from({ length: 12 }, (_, k) => {
        const v = Math.max(0, 1 - u - k * 0.035);
        return { x: p.x + side * v * r * 5.4, y: p.y - Math.sin(v * 3) * r * (1.4 + lift * 3) + lift * r };
      });
      brush(c, pts, r * 0.36, INK, 0.3);
      brush(c, pts, r * 0.23, i % 3 ? accent : core, 0.3);
    }
    // A bowl of water, its surface rocking.
    const tilt = Math.sin(tt * 7) * 0.14;
    c.translate(p.x, p.y);
    c.rotate(tilt);
    for (const [k, fill] of [[1.12, INK], [1, main]] as const) {
      c.fillStyle = fill;
      c.beginPath();
      c.arc(0, 0, r * k, 0, Math.PI);
      c.ellipse(0, 0, r * k, r * 0.32 * k, 0, Math.PI, TAU);
      c.fill();
    }
    c.fillStyle = accent;
    c.beginPath();
    c.ellipse(0, 0, r * 0.9, r * 0.25, 0, 0, TAU);
    c.fill();
    c.strokeStyle = core;
    c.lineWidth = r * 0.05;
    for (let i = 0; i < 3; i++) {
      const u = (tt * 1.3 + i / 3) % 1;
      c.globalAlpha = this.a * (1 - u);
      c.beginPath();
      c.ellipse(0, 0, r * 0.88 * u, r * 0.24 * u, 0, 0, TAU);
      c.stroke();
    }
    c.globalAlpha = this.a;
    for (let i = 0; i < 9; i++) {
      const rnd = seeded(i + 14);
      const a = rnd() * Math.PI;
      const q = r * (0.3 + rnd() * 0.55);
      c.fillStyle = core;
      star4(c, Math.cos(a) * q, Math.sin(a) * q + r * 0.05, r * (0.06 + rnd() * 0.1) * (0.6 + 0.4 * Math.sin(tt * 12 + i)), 0);
      c.fill();
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    speedLines(c, s.w, s.h, p, { count: 60, inner: s.h * 0.5, color: core, seed: step(this.t, 12), alpha: 0.3 * smooth(0.4, 1.6, this.t) });
    c.restore();
  }
}

/** Phase 2: the river leaves the hands, widening, with stars in the water and crests along the top. */
export class StarRiver extends Effect {
  protected life = 2;
  protected out = 0.35;
  protected maxHold = 2.6;
  protected radius = 1.35;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p, this.o.palette.main, 0.13);
    s.impact('chroma', 0.2);
    s.shake(34);
    s.pulse(p.x, p.y, this.o.palette.main, 3);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.shake(8 * this.a);
    s.dim(0.4 * this.a);
    for (let i = 0; i < 3; i++) {
      s.fx.add({ x: p.x + this.o.dir * rand(0, s.w * 0.6), y: p.y + rand(-2, 1) * p.s * 1.6, vx: this.o.dir * rand(500, 1300), vy: rand(-420, 60), gravity: 900, color: Math.random() < 0.6 ? this.o.palette.core : this.o.palette.accent, shape: i ? 'dot' : 'star', size: p.s * rand(0.06, 0.13), life: 0.6, drag: 0.4 });
    }
  }
  /** Centre line and half width of the water at a share of its length. */
  protected bed(p: Anchor, r: number, len: number, u: number, t: number) {
    return {
      x: p.x + this.o.dir * u * len,
      y: p.y + Math.sin(u * 8 - t * 9) * r * 0.55 * smooth(0, 0.25, u),
      w: r * (0.72 + u * 1.15) * (1 + Math.sin(u * 17 - t * 15) * 0.07),
    };
  }
  protected water(c: Ctx, p: Anchor, r: number, len: number, t: number, bands: readonly (readonly [string, number, number])[]) {
    const n = 34;
    for (const [fill, k, lift] of bands) {
      c.fillStyle = fill;
      c.beginPath();
      for (let i = 0; i <= n; i++) {
        const q = this.bed(p, r, len, i / n, t);
        c.lineTo(q.x, q.y - q.w * (k - lift) + Math.sin(i * 1.7 - t * 21) * q.w * 0.06);
      }
      for (let i = n; i >= 0; i--) {
        const q = this.bed(p, r, len, i / n, t);
        c.lineTo(q.x, q.y + q.w * (k + lift) + Math.sin(i * 1.3 - t * 18 + 2) * q.w * 0.06);
      }
      c.fill();
    }
  }
  /** Currents, stars and crests on top of the water. */
  protected surface(c: Ctx, p: Anchor, r: number, len: number, t: number, body: string, foam: string) {
    for (let i = 0; i < 12; i++) {
      const rnd = seeded(i + 33);
      const lane = (rnd() - 0.5) * 1.3;
      const u0 = (t * (0.9 + rnd() * 0.7) + rnd()) % 1.15;
      const pts = Array.from({ length: 12 }, (_, k) => {
        const q = this.bed(p, r, len, Math.max(0, u0 - k * 0.016), t);
        return { x: q.x, y: q.y + q.w * lane };
      });
      brush(c, pts, r * 0.2, i % 3 ? foam : body, 0.4);
    }
    for (let i = 0; i < 16; i++) {
      const rnd = seeded(i + 80);
      const u = (t * (0.7 + rnd() * 0.5) + rnd()) % 1;
      const q = this.bed(p, r, len, u, t);
      c.fillStyle = '#ffffff';
      star4(c, q.x, q.y + (rnd() - 0.5) * q.w * 1.3, r * (0.12 + rnd() * 0.22), 0);
      c.fill();
    }
    for (let i = 0; i < 7; i++) {
      const u = (t * 1.05 + i / 7) % 1;
      const q = this.bed(p, r, len, u, t);
      const size = q.w * 0.62 * smooth(0.02, 0.2, u);
      if (size > 2) crest(c, q.x, q.y - q.w * 0.98, size, this.o.dir, body, foam);
    }
  }
  protected source(c: Ctx, p: Anchor, r: number) {
    const { main, accent, core } = this.o.palette;
    // Spray blown back past the hands.
    for (let i = 0; i < 9; i++) {
      const rnd = seeded(step(this.t, 14) * 3 + i);
      const a = (this.o.dir > 0 ? Math.PI : 0) + (rnd() - 0.5) * 2.6;
      const l = r * (1.4 + rnd() * 2.2);
      lick(c, p.x, p.y, a, l * 1.08, r * 0.58, (rnd() - 0.5) * r, INK);
      lick(c, p.x, p.y, a, l, r * 0.42, (rnd() - 0.5) * r * 0.6, i % 2 ? accent : core);
      disc(c, p.x + Math.cos(a) * l * 1.2, p.y + Math.sin(a) * l * 1.2, r * 0.09, core);
    }
    disc(c, p.x, p.y, r * 1.2, INK);
    disc(c, p.x, p.y, r * 1.1, main);
    for (let i = 0; i < 5; i++) swoosh(c, p.x, p.y, r * (1 - i * 0.16), this.t * -this.o.dir * (9 + i) + i, 2.6, r * 0.2, i % 2 ? accent : core, { grow: -0.2 });
    disc(c, p.x, p.y, r * 0.36, core);
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const len = s.w * 1.25 * easeOut(this.t / 0.24);
    const r = p.s * this.radius * this.o.size * (0.4 + 0.6 * this.a) * easeOutBack(this.t / 0.2);
    c.save();
    c.globalAlpha = Math.min(1, this.a * 1.6);
    windLines(c, s.w, s.h, this.t, this.o.dir, core, 0.4);
    glow(c, p.x + this.o.dir * s.w * 0.3, p.y, s.h * 0.7, main, 0.5);
    this.water(c, p, r, len, this.t, [[INK, 1.14, 0], [main, 1, 0], ['#0B3FB0', 0.7, 0.26], [accent, 0.46, -0.2], [core, 0.16, -0.3]]);
    this.surface(c, p, r, len, this.t, main, core);
    this.source(c, p, r);
    c.restore();
  }
}

/** One raised finger stirs the air into a column. */
export class SpireOfWind extends Effect {
  protected life = 2.6;
  protected out = 0.45;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p.index, this.o.palette.main, 0.08);
    s.shake(16);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.32 * this.a);
    s.shake(4 * this.a);
    for (let i = 0; i < 2; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      s.fx.add({ x: p.index.x + side * rand(0.1, 0.5) * s.h, y: rand(0, p.index.y), vx: -side * rand(300, 900), vy: -rand(200, 700), color: Math.random() < 0.5 ? this.o.palette.core : this.o.palette.main, shape: 'streak', size: p.s * 0.1, life: 0.45 });
    }
  }
  front(c: Ctx, s: Stage) {
    const { index, s: palm } = this.o.anchor();
    const k = easeOut(this.t / 0.4);
    const wide = s.h * 0.4 * this.o.size * k * (1 + (1 - this.a) * 0.8);
    c.save();
    c.globalAlpha = this.a;
    glow(c, index.x, index.y * 0.5, s.h * 0.6, this.o.palette.main, 0.55);
    funnel(c, index.x, index.y - palm * 0.05, lerp(index.y, -s.h * 0.12, k), wide, onTwos(this.t, 24), this.o.palette);
    // Dust kicked up where it touches the finger.
    for (let i = 0; i < 5; i++) {
      const u = (this.t * 2 + i / 5) % 1;
      swoosh(c, index.x, index.y, palm * (0.4 + u * 1.7), i * 1.3 + u * 4, 1.6, palm * 0.22 * (1 - u), rgba(i % 2 ? this.o.palette.core : this.o.palette.accent, 1 - u), { flat: 0.34 });
    }
    spark(c, index.x, index.y, palm * 0.5, step(this.t, 16) + 1, this.o.palette.main, this.o.palette.core);
    c.restore();
  }
}

/** Three kites climb from the fingers, turn over and dive at the viewer. */
export class TripleKite extends Effect {
  protected life = 2.4;
  protected out = 0.35;
  private hits = 0;

  private path(i: number, s: Stage) {
    const p = this.o.anchor();
    const t = Math.max(0, this.t - i * 0.12);
    const climb = easeOut(t / 0.5);
    const lane = i - 1;
    const loop = t * 4.4 + i * 2.1;
    const dive = Math.pow(1 - this.a, 1.6);
    return {
      x: p.x + lane * s.h * 0.36 * climb + Math.cos(loop) * s.h * 0.09 * climb,
      y: p.y - p.s * 1.1 - s.h * (0.27 - Math.abs(lane) * 0.08) * climb + Math.sin(loop) * s.h * 0.07 * climb + dive * s.h * 0.35,
      angle: t < 0.35 ? -Math.PI / 2 + lane * 0.5 : loop + Math.PI / 2,
      size: Math.min(p.s * 1.25, s.h * 0.12) * this.o.size * (0.4 + 0.6 * climb) * (1 + dive * 2.4),
    };
  }
  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p.middle, this.o.palette.main, 0.08);
    s.shake(12);
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.25 * this.a);
    if (this.hits < 3 && this.t > 0.42 + this.hits * 0.12) {
      const q = this.path(this.hits, s);
      this.hits++;
      s.pulse(q.x, q.y, this.o.palette.main, 2.2);
      s.shake(16);
      s.fx.explode(q.x, q.y, 14, s.h * 0.9, [this.o.palette.core, this.o.palette.main, this.o.palette.accent], 'streak', s.h * 0.012, 0.5);
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, p, { count: 50, inner: s.h * 0.5, color: this.o.palette.core, seed: step(this.t, 14), alpha: 0.35 * clamp(1 - this.t * 0.6) });
    for (let i = 0; i < 3; i++) {
      const q = this.path(i, s);
      // The line back to the hand.
      const mid = { x: (p.middle.x + q.x) / 2 + Math.sin(this.t * 6 + i) * p.s * 0.4, y: (p.middle.y + q.y) / 2 + p.s * 0.6 };
      for (const [w, col] of [[0.09, INK], [0.035, '#ffffff']] as const) {
        c.strokeStyle = col;
        c.lineWidth = p.s * w;
        c.beginPath();
        c.moveTo(p.middle.x, p.middle.y);
        c.quadraticCurveTo(mid.x, mid.y, q.x, q.y);
        c.stroke();
      }
      glow(c, q.x, q.y, q.size * 2.6, this.o.palette.main, 0.6);
      swoosh(c, q.x, q.y, q.size * 1.9, q.angle + 2.4, 2, q.size * 0.18, rgba(this.o.palette.core, 0.8), {});
      kite(c, q.x, q.y, q.size, q.angle, this.t, [this.o.palette, { main: '#FFD600', accent: '#FF5A3C', core: '#ffffff' }, { main: '#FF5A3C', accent: '#B3261E', core: '#FFF3DC' }][i]);
    }
    c.restore();
  }
}
