/** The Veil school: stag and lanterns. Its other three signs are in anime.ts. */
import { TAU, easeOut, easeOutBack, rand, rgba, seeded } from '../math';
import { glow, swoosh, type Ctx } from './draw';
import { Effect, INK, onTwos, strike, type Stage } from './effect';
import { antler, lantern, petalRing } from './shapes';

/** Antlers of night grow from the caster and burst into flower. */
export class NightStag extends Effect {
  protected life = 3;
  protected out = 0.5;
  private bloomed = false;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p, this.o.palette.main, 0.1);
    s.shake(20);
  }
  protected tick(_dt: number, s: Stage) {
    const { body } = this.o.anchor();
    s.dim(0.5 * this.a);
    if (!this.bloomed && this.t > 0.75) {
      this.bloomed = true;
      s.impact('chroma', 0.2);
      s.shake(26);
      s.pulse(body.x, body.top, this.o.palette.accent, 5);
      s.fx.explode(body.x, body.top - body.head * 0.4, 40, s.h * 1.1, [this.o.palette.accent, this.o.palette.core, this.o.palette.main], 'star', s.h * 0.016, 1.3);
    }
    if (Math.random() < 0.6) s.fx.add({ x: body.x + rand(-1.6, 1.6) * body.head, y: body.top - rand(0, 0.9) * body.head, vx: rand(-60, 60), vy: rand(30, 120), color: Math.random() < 0.5 ? this.o.palette.accent : this.o.palette.core, shape: 'star', size: rand(4, 10), life: 1.3 });
  }
  back(c: Ctx, s: Stage) {
    const { body } = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const k = easeOut(this.t / 0.75);
    const size = Math.min(body.head * 1.5, s.h * 0.5) * this.o.size;
    const y = body.top + body.head * 0.28;
    c.save();
    c.globalAlpha = this.a;
    glow(c, body.x, body.top, s.h * 0.8, main, 0.75);
    for (let i = 0; i < 12; i++) {
      const r = seeded(i + 5);
      swoosh(c, body.x, body.top, size * (0.9 + r() * 0.9), r() * TAU + onTwos(this.t) * 0.8, 0.8 + r(), size * 0.07, rgba(i % 2 ? main : '#1B0B45', 0.8), { grow: 0.1 });
    }
    for (const side of [-1, 1] as const) {
      antler(c, body.x + side * body.head * 0.16, y, size, side, k, core, '', 1.75);
      antler(c, body.x + side * body.head * 0.16, y, size, side, k, main, '', 1.45);
      antler(c, body.x + side * body.head * 0.16, y, size, side, k, '#140A30', accent);
    }
    c.restore();
  }
  front(c: Ctx) {
    const p = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    // Hoofbeats ring out from the hand.
    for (let i = 0; i < 3; i++) {
      const u = (this.t * 1.5 + i / 3) % 1;
      petalRing(c, p.x, p.y, p.s * (0.9 + u * 2.2), p.s * 0.16 * (1 - u), rgba(i % 2 ? this.o.palette.core : this.o.palette.accent, 1 - u), 8, i);
    }
    c.restore();
  }
}

/** Lanterns leave the hand, find their places and light up together. */
export class LanternParade extends Effect {
  protected life = 3;
  protected out = 0.45;
  private lit = false;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p, this.o.palette.main, 0.08);
    s.shake(14);
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.55 * this.a);
    if (!this.lit && this.t > 0.7) {
      this.lit = true;
      s.impact('white', 0.1);
      s.shake(22);
      const p = this.o.anchor();
      s.pulse(p.x, p.y, this.o.palette.main, 5);
    }
    if (Math.random() < 0.5) s.fx.add({ x: rand(0, s.w), y: s.h * rand(0.3, 1), vx: rand(-20, 20), vy: -rand(40, 140), color: this.o.palette.core, shape: 'dot', size: rand(2, 6), life: 1.4, drag: 0.2 });
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, core } = this.o.palette;
    const n = 9;
    c.save();
    c.globalAlpha = this.a;
    // A string of light joins them.
    const spots = Array.from({ length: n }, (_, i) => {
      const r = seeded(i + 90);
      const u = easeOut((this.t - i * 0.05) / 0.6);
      const a = -Math.PI * (0.02 + (i / (n - 1)) * 0.96);
      const far = s.h * (0.42 + (i % 2) * 0.14) * this.o.size;
      const leave = Math.pow(1 - this.a, 2) * s.h * 0.4;
      return { x: p.x + Math.cos(a) * far * 1.45 * u, y: p.y + Math.sin(a) * far * u + Math.sin(this.t * 2.4 + i) * s.h * 0.014 - leave, r: s.h * (0.044 + r() * 0.02) * u * this.o.size, sway: Math.sin(this.t * 2.8 + i * 1.4) * 0.16 };
    });
    c.strokeStyle = INK;
    c.lineWidth = Math.max(2, p.s * 0.07);
    c.beginPath();
    spots.forEach((q, i) => {
      if (!i) return c.moveTo(q.x, q.y - q.r * 1.2);
      const b = spots[i - 1];
      c.quadraticCurveTo((q.x + b.x) / 2, (q.y + b.y) / 2 + s.h * 0.05, q.x, q.y - q.r * 1.2);
    });
    c.stroke();
    for (const [i, q] of spots.entries()) {
      glow(c, q.x, q.y, q.r * (this.lit ? 4.6 : 2.2), i % 3 ? main : core, this.lit ? 0.9 : 0.4);
      lantern(c, q.x, q.y, q.r, q.sway, this.o.palette);
    }
    glow(c, p.x, p.y, p.s * 2.4, core, 0.6);
    lantern(c, p.x, p.y, p.s * 0.95 * easeOutBack(this.t / 0.3) * this.o.size, Math.sin(this.t * 5) * 0.14, this.o.palette);
    c.restore();
  }
}
