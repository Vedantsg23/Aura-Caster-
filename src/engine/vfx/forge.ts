/** The Forge school: koi, hammer, furnace, rivets and guard. Kaji's techniques. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded, smooth } from '../math';
import { disc, glow, lick, lightning, speedLines, swoosh, type Ctx, type V2 } from './draw';
import { Effect, INK, onTwos, step, strike, type Stage } from './effect';
import { hammer, koi, petalRing, plates, rivet, shield, spark } from './shapes';

/** A koi made of fire leaps from the hand and circles it. */
export class EmberKoi extends Effect {
  protected life = 2.8;
  protected out = 0.5;

  /** Where the fish is at a moment: out of the hand, round it, then away. */
  private swim(t: number, s: Stage): V2 {
    const p = this.o.anchor();
    const grow = easeOut(t / 0.55);
    const r = Math.min(s.h * 0.34, p.s * 3.4) * this.o.size * grow;
    const a = Math.PI * 0.5 - this.o.dir * t * 4.1;
    const away = Math.pow(1 - this.a, 1.5) * s.w * 0.8;
    return {
      x: p.x + Math.cos(a) * r * 1.35 + this.o.dir * (r * 0.45 + away),
      y: p.y - p.s * 0.6 + Math.sin(a) * r * 0.72 - grow * s.h * 0.06 + Math.sin(t * 9) * p.s * 0.12,
    };
  }
  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p, this.o.palette.main);
    s.shake(20);
    s.pulse(p.x, p.y, this.o.palette.main, 3);
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.4 * this.a);
    s.shake(3 * this.a);
    const q = this.swim(Math.max(0, this.t - rand(0.05, 0.4)), s);
    for (let i = 0; i < 3; i++) s.fx.add({ x: q.x + rand(-20, 20), y: q.y + rand(-20, 20), vx: rand(-110, 110), vy: -rand(80, 420), color: [this.o.palette.core, this.o.palette.main, this.o.palette.accent][i], shape: i === 2 ? 'puff' : 'dot', size: rand(4, 11), life: 0.8, drag: 0.6 });
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const size = Math.min(p.s * 0.62, s.h * 0.075) * this.o.size * easeOut(this.t / 0.35);
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, p, { count: 50, inner: s.h * 0.52, color: core, seed: step(this.t, 14), alpha: 0.3 });
    const tt = onTwos(this.t, 24);
    // A burning wake lies along the path it swam.
    for (let i = 13; i > 0; i--) {
      const at = tt - 0.1 - i * 0.05;
      if (at < 0) continue;
      const q = this.swim(at, s);
      const k = 1 - i / 14;
      const up = -Math.PI / 2 + Math.sin(i * 2 + tt * 8) * 0.4;
      const len = size * (3 + (i % 3)) * k;
      lick(c, q.x, q.y + size * 0.5, up, len * 1.14, size * 1.9 * k, Math.sin(tt * 11 + i) * size, INK);
      lick(c, q.x, q.y + size * 0.5, up, len, size * 1.5 * k, Math.sin(tt * 11 + i) * size, accent);
      lick(c, q.x, q.y + size * 0.5, up, len * 0.68, size * k, Math.sin(tt * 11 + i) * size * 0.6, main);
      lick(c, q.x, q.y + size * 0.5, up, len * 0.36, size * 0.6 * k, 0, core);
    }
    const head = this.swim(tt, s);
    glow(c, head.x, head.y, size * 7, main, 0.75);
    const spine = Array.from({ length: 19 }, (_, i) => this.swim(Math.max(0, tt - i * 0.0235), s));
    if (tt > 0.09) koi(c, spine, size, tt, this.o.palette);
    glow(c, p.x, p.y, p.s * 2, core, 0.45);
    c.restore();
  }
}

/** A hammer the size of a house heats up overhead, then comes down. */
export class StarHammer extends Effect {
  protected life = 3.6;
  protected out = 0.35;
  protected maxHold = 9;
  private dropAt = 0;
  private landed = false;

  private pose(s: Stage) {
    const p = this.o.anchor();
    const grow = smooth(0, 1.9, this.t);
    const size = s.h * lerp(0.1, 0.25, easeOutBack(this.t / 0.5) * 0.4 + grow * 0.6) * this.o.size;
    const d = this.dropAt ? clamp((this.t - this.dropAt) / 0.5) : 0;
    // A short wind-up, then the swing.
    const fall = d < 0.35 ? -Math.sin((d / 0.35) * Math.PI) * 0.12 : Math.pow((d - 0.35) / 0.65, 2);
    return {
      grow, size,
      x: p.x + this.o.dir * fall * s.h * 0.22,
      y: lerp(Math.max(size * 0.6, p.y - p.s * 0.9 - size), s.h * 0.66, fall),
      angle: this.o.dir * (0.16 + fall * 1.25 + Math.sin(this.t * 2.2) * 0.05),
      floor: { x: p.x + this.o.dir * s.h * 0.22, y: s.h * 0.72 },
    };
  }
  protected tick(_dt: number, s: Stage) {
    const h = this.pose(s);
    s.dim(0.4 * this.a);
    for (let i = 0; i < 2; i++) {
      s.fx.add({ x: rand(0, s.w), y: s.h * rand(0.5, 1.05), vy: -rand(60, 240), color: Math.random() < 0.6 ? this.o.palette.accent : this.o.palette.main, shape: Math.random() < 0.2 ? 'star' : 'dot', size: rand(3, 8), life: 1.1, to: () => ({ x: h.x, y: h.y }), drag: 0.6 });
    }
    if (h.grow > 0.4) s.shake(2 + h.grow * 2);
    // Letting go, or running out of time, brings it down.
    if (!this.dropAt && this.t > 1.5 && (!this.held || this.t > 6)) this.dropAt = this.t;
    if (this.dropAt && !this.landed && this.t - this.dropAt > 0.5) {
      this.landed = true;
      strike(s, h.floor, this.o.palette.main, 0.16);
      s.impact('white', 0.25);
      s.impact('chroma', 0.3);
      s.shake(52);
      s.pulse(h.floor.x, h.floor.y, this.o.palette.main, 7);
      s.fx.explode(h.floor.x, h.floor.y, 80, s.h * 2.1, [this.o.palette.main, '#ffffff', this.o.palette.accent], 'streak', 16, 1);
      s.fx.explode(h.floor.x, h.floor.y, 24, s.h, ['#4A4F63', INK], 'pebble', 16, 1.1);
      this.cut();
    }
  }
  front(c: Ctx, s: Stage) {
    const h = this.pose(s);
    const { main, accent, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    glow(c, h.x, h.y, h.size * 3.4, main, 0.35 + h.grow * 0.5);
    // Heat rises off the iron.
    const tt = onTwos(this.t, 14);
    for (const [fill, k] of [[INK, 1.12], [accent, 1], [main, 0.7], [core, 0.36]] as const) {
      for (let i = 0; i < 9; i++) {
        const u = i / 8 - 0.5;
        const len = h.size * (0.7 + 0.5 * Math.sin(tt * 9 + i * 2.3)) * h.grow * k * 1.25;
        lick(c, h.x + u * h.size * 2, h.y - h.size * 0.35, -Math.PI / 2 + u * 0.4, len, h.size * 0.4 * k, Math.sin(tt * 8 + i) * h.size * 0.2, fill);
      }
    }
    if (this.dropAt) {
      swoosh(c, h.x - this.o.dir * h.size * 0.5, h.y - h.size * 0.6, h.size * 1.8, this.o.dir > 0 ? -2.5 : -0.6, this.o.dir * 1.9, h.size * 0.7, rgba(accent, 0.8));
      speedLines(c, s.w, s.h, h.floor, { count: 90, inner: s.h * 0.3, color: core, seed: step(this.t, 14), alpha: 0.7, width: 0.02 });
    }
    hammer(c, h.x, h.y, h.size, h.angle, 0.15 + h.grow * 0.85, this.o.palette);
    c.restore();
  }
}

/** Armour plates close in around the caster while a furnace lights in their chest. */
export class FurnaceHeart extends Effect {
  protected life = 4.2;
  protected out = 0.45;
  protected maxHold = 14;

  private core() {
    const { body } = this.o.anchor();
    return { x: body.x, y: body.top + body.head * 1.62, r: body.head };
  }
  protected enter(s: Stage) {
    const q = this.core();
    strike(s, q, this.o.palette.main, 0.13);
    s.shake(28);
    s.pulse(q.x, q.y, this.o.palette.main, 5);
  }
  protected tick(_dt: number, s: Stage) {
    const { body } = this.o.anchor();
    s.shake(2 * this.a);
    s.dim(0.22 * this.a);
    s.fx.add({ x: body.x + rand(-1.8, 1.8) * body.head, y: s.h * rand(0.6, 1.02), vx: rand(-40, 40), vy: -rand(120, 460), color: Math.random() < 0.5 ? this.o.palette.main : this.o.palette.core, shape: 'dot', size: rand(3, 8), life: 1.1, drag: 0.3 });
    // Steam vents from both shoulders.
    for (const side of [-1, 1]) {
      if (Math.random() < 0.45) s.fx.add({ x: body.x + side * body.head * 1.05, y: body.top + body.head * 1.2, vx: side * rand(160, 420), vy: -rand(120, 330), color: rgba('#F4F2EE', 0.5), shape: 'puff', size: body.head * rand(0.08, 0.2), life: 0.8, drag: 1.4 });
    }
  }
  back(c: Ctx, s: Stage) {
    const { body } = this.o.anchor();
    const { main, accent } = this.o.palette;
    const k = easeOutBack(this.t / 0.45) * this.o.size;
    const y = body.top + body.head * 0.9;
    const beat = 0.5 + 0.5 * Math.sin(this.t * 8);
    c.save();
    c.globalAlpha = this.a;
    glow(c, body.x, y, s.h * 0.95, main, 0.6);
    speedLines(c, s.w, s.h, { x: body.x, y }, { count: 60, inner: s.h * 0.62, color: this.o.palette.core, seed: step(this.t, 14), alpha: 0.4 });
    disc(c, body.x, y, body.head * 1.62 * k, INK);
    disc(c, body.x, y, body.head * 1.56 * k, accent);
    disc(c, body.x, y, body.head * (1.32 + beat * 0.08) * k, main);
    plates(c, body.x, y, body.head * lerp(3.4, 2.06, easeOut(this.t / 0.5)) * this.o.size, 14, onTwos(this.t, 20) * 0.55, beat, this.o.palette);
    plates(c, body.x, y, body.head * lerp(2.8, 1.5, easeOut((this.t - 0.1) / 0.5)) * this.o.size, 10, -onTwos(this.t, 20) * 0.8, 1 - beat * 0.5, this.o.palette);
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const { main, accent, core } = this.o.palette;
    const q = this.core();
    const beat = 0.5 + 0.5 * Math.sin(this.t * 8);
    const y = Math.min(q.y, s.h * 0.94);
    c.save();
    c.globalAlpha = this.a;
    glow(c, q.x, y, q.r * (1.5 + beat * 0.6), main, 0.9);
    // The furnace door: six blades that open on each beat.
    const r = q.r * 0.34 * easeOutBack(this.t / 0.4);
    disc(c, q.x, y, r * 1.18, INK);
    disc(c, q.x, y, r, core);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + this.t * 0.6 + beat * 0.5;
      lick(c, q.x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05, a + Math.PI + 0.55, r * (1.25 - beat * 0.35), r * 0.75, 0, i % 2 ? '#4A4F63' : '#6D748F');
    }
    disc(c, q.x, y, r * (0.28 + beat * 0.18), core);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      disc(c, q.x + Math.cos(a) * r * 1.09, y + Math.sin(a) * r * 1.09, r * 0.06, accent);
    }
    c.restore();
  }
}

/** Hot rivets, fired one after another from the fingertip. */
export class RivetShot extends Effect {
  protected life = 1.9;
  protected out = 0.25;
  protected maxHold = 3.2;
  private shots: { t: number; a: number }[] = [];
  private next = 0;

  private aim() {
    const p = this.o.anchor();
    return { p, a: Math.atan2(p.index.y - p.y, p.index.x - p.x) };
  }
  protected enter(s: Stage) {
    const { p } = this.aim();
    strike(s, p.index, this.o.palette.main, 0.08);
  }
  protected tick(dt: number, s: Stage) {
    const { p, a } = this.aim();
    s.dim(0.25 * this.a);
    for (const q of this.shots) q.t += dt;
    this.shots = this.shots.filter((q) => q.t < 0.6);
    this.next -= dt;
    if (this.next <= 0 && this.a >= 1) {
      this.next = 0.1;
      this.shots.push({ t: 0, a: a + rand(-0.07, 0.07) });
      s.shake(13);
      s.fx.explode(p.index.x, p.index.y, 5, s.h * 0.7, [this.o.palette.core, this.o.palette.main], 'streak', p.s * 0.09, 0.3);
      // Spent casings.
      s.fx.add({ x: p.x, y: p.y, vx: rand(-240, 240), vy: -rand(200, 460), gravity: 1500, color: '#8089A8', shape: 'shard', size: p.s * 0.1, life: 0.8 });
    }
  }
  front(c: Ctx, s: Stage) {
    const { p } = this.aim();
    const { main, core } = this.o.palette;
    const S = p.s * this.o.size;
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, p.index, { count: 60, inner: s.h * 0.5, color: core, seed: step(this.t, 16), alpha: 0.4 });
    for (const q of this.shots) {
      const d = q.t * s.h * 3.2;
      rivet(c, p.index.x + Math.cos(q.a) * d, p.index.y + Math.sin(q.a) * d, S * 0.24 * (1 + q.t * 1.6), q.a, this.o.palette);
    }
    const flash = clamp(1 - (0.1 - this.next) / 0.07);
    glow(c, p.index.x, p.index.y, S * 3, main, 0.9);
    spark(c, p.index.x, p.index.y, S * (0.55 + flash * 0.75), step(this.t, 20) + 1, main, core);
    c.restore();
  }
}

/** A wall of iron between the caster and the next hit. */
export class IronGuard extends Effect {
  protected life = 3;
  protected out = 0.35;
  protected maxHold = 8;
  private shut = false;

  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.25 * this.a);
    if (!this.shut && this.t > 0.26) {
      this.shut = true;
      strike(s, p, this.o.palette.main, 0.09);
      s.shake(30);
      s.pulse(p.x, p.y, this.o.palette.core, 4.4);
      s.fx.explode(p.x, p.y, 34, s.h * 1.3, [this.o.palette.core, this.o.palette.main], 'streak', p.s * 0.1, 0.6);
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, core } = this.o.palette;
    const r = Math.min(p.s * 2.1, s.h * 0.29) * this.o.size;
    const k = easeOut(this.t / 0.26);
    const beat = 0.5 + 0.5 * Math.sin(this.t * 6);
    c.save();
    c.globalAlpha = this.a;
    glow(c, p.x, p.y, r * 2.3, main, 0.7);
    plates(c, p.x, p.y, r * lerp(3, 1.62, k), 9, lerp(1.4, 0, k) + this.t * 0.25, beat, this.o.palette);
    shield(c, p.x, p.y, r * lerp(1.9, 1, k), this.shut ? 0.5 + beat * 0.5 : 0, this.o.palette);
    for (let i = 0; i < 2; i++) {
      const u = (this.t * 0.9 + i / 2) % 1;
      petalRing(c, p.x, p.y, r * (1.5 + u), r * 0.07 * (1 - u), rgba(core, 0.8 * (1 - u)), 9, this.t * 0.25);
    }
    const seed = step(this.t, 9);
    const a = seeded(seed)() * TAU;
    lightning(c, { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }, { x: p.x + Math.cos(a + 0.7) * r * 1.6, y: p.y + Math.sin(a + 0.7) * r * 1.6 }, { spread: r * 0.12, width: 2.4, color: main, core, seed: seed + 1, branches: 1 });
    c.restore();
  }
}
