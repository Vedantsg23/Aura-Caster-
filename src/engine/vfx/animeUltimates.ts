/** The three anime ultimates: signs from one series chained into its biggest move. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded } from '../math';
import { Kamehameha, sphere } from './anime';
import { disc, glow, lightning, ring, speedLines, windLines, type Ctx, type V2 } from './draw';
import { Effect, step, type Anchor, type Stage } from './effect';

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

export class FinalBeam extends Kamehameha {
  protected life = 3.3;
  protected radius = 1.6;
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
