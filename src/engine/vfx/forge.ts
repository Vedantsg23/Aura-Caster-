/** The Forge school: rivets and guard. Its other signs are in anime.ts and rubber.ts. */
import { TAU, clamp, easeOut, lerp, rand, rgba, seeded } from '../math';
import { glow, lightning, speedLines, type Ctx } from './draw';
import { Effect, step, strike, type Stage } from './effect';
import { petalRing, plates, rivet, shield, spark } from './shapes';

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
