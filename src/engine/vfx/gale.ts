/** The Gale school: spire and kites. Its other three signs are in anime.ts. */
import { clamp, easeOut, lerp, rand, rgba } from '../math';
import { glow, speedLines, swoosh, type Ctx } from './draw';
import { Effect, INK, onTwos, step, strike, type Stage } from './effect';
import { funnel, kite, spark } from './shapes';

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
