/** What a finished chain of seals unleashes. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded, smooth } from '../math';
import { disc, glow, lick, lightning, speedLines, swoosh, windLines, type Ctx, type V2 } from './draw';
import { Effect, INK, onTwos, step, strike, type Stage } from './effect';
import { StarRiver } from './gale';
import { crescent, flock, funnel, hammer, kite, koi, lantern, petalRing, plates, rivet, stag, sumi } from './shapes';

/** Ink paints the frame black, two moons meet, and the dark breaks. */
export class Nightfall extends Effect {
  protected life = 3.9;
  protected out = 0.5;
  protected maxHold = 0;
  private static MEET = 1.45;
  private boom = false;
  private cracks: V2[][] = [];

  protected enter(s: Stage) {
    s.impact('mono', 0.07);
    s.impact('invert', 0.14);
    s.shake(30);
    // The breaks are worked out once: radial cracks joined by uneven rings.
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
    s.shake(this.t < Nightfall.MEET ? 5 : 10 * this.a);
    if (!this.boom && this.t > Nightfall.MEET) {
      this.boom = true;
      s.impact('invert', 0.1);
      s.impact('chroma', 0.35);
      s.impact('white', 0.12);
      s.shake(60);
      s.pulse(p.x, p.y, this.o.palette.main, 9);
      s.fx.explode(p.x, p.y, 80, s.h * 2.6, ['#ffffff', this.o.palette.main, this.o.palette.accent], 'streak', 20, 1.1);
      s.fx.explode(p.x, p.y, 60, s.h * 1.5, ['#ffffff', this.o.palette.main], 'star', 16, 1.6);
      s.fx.explode(p.x, p.y, 50, s.h * 1.4, [this.o.palette.main, INK], 'shard', 34, 1.4);
    }
  }
  back(c: Ctx, s: Stage) {
    const { main } = this.o.palette;
    const p = this.o.anchor();
    c.save();
    c.globalAlpha = this.a * 0.92;
    // Night comes in as wide strokes from alternate sides.
    for (let i = 0; i < 7; i++) {
      const y = ((i + 0.5) / 7) * s.h;
      const k = easeOut((this.t - i * 0.06) / 0.3);
      const [from, to] = i % 2 ? [s.w * 1.15, -s.w * 0.15] : [-s.w * 0.15, s.w * 1.15];
      sumi(c, { x: from, y }, { x: to, y: y + s.h * 0.03 }, s.h * 0.27, 0, i + 4, k * 1.08, i % 2 ? '#0E0524' : '#070212');
    }
    if (this.boom) glow(c, p.x, p.y, s.w * 0.8, main, 0.9);
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    const join = clamp((this.t - 0.2) / 1.25);
    const R = s.h * 0.19 * this.o.size;
    if (!this.boom) {
      const gap = s.w * 0.42 * (1 - join * join);
      for (const [side, tint, shade] of [[-1, core, main], [1, accent, '#7A0F4A']] as const) {
        const x = p.x + side * gap;
        glow(c, x, p.y, R * 2.4, side < 0 ? main : accent, 0.9);
        for (let i = 0; i < 5; i++) swoosh(c, x, p.y, R * (1.12 + i * 0.09), this.t * side * 5 + i * 1.3, 1.6, R * 0.09, i % 2 ? tint : shade);
        disc(c, x, p.y, R * 1.05, INK);
        crescent(c, x, p.y, R, 0.15 + join * 0.4, side < 0 ? 0 : Math.PI, tint, shade, '#12062B');
      }
    } else {
      const k = this.t - Nightfall.MEET;
      const reveal = easeOut(k / 0.35);
      c.lineJoin = 'bevel';
      for (const [w, color] of [[9, INK], [5, rgba(main, 0.9)], [1.8, core]] as const) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        this.cracks.forEach((path, i) => {
          if (i / this.cracks.length > reveal) return;
          path.forEach((q, j) => c[j ? 'lineTo' : 'moveTo'](q.x, q.y));
        });
        c.stroke();
      }
      for (let i = 0; i < 4; i++) {
        const u = (k * 0.9 + i / 4) % 1;
        const r = s.h * lerp(0.2, 1.1, u);
        petalRing(c, p.x, p.y, r, s.h * 0.035 * (1 - u), rgba(INK, 1 - u), 16, i + u);
        petalRing(c, p.x, p.y, r, s.h * 0.02 * (1 - u), rgba(i % 2 ? accent : core, 1 - u), 16, i + u);
      }
      const big = R * lerp(1, 1.75, easeOutBack(k / 0.4));
      glow(c, p.x, p.y, big * 2.6, main, 1);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + onTwos(this.t) * 0.5;
        const len = big * (0.9 + 0.35 * Math.sin(onTwos(this.t) * 11 + i * 2));
        lick(c, p.x + Math.cos(a) * big * 0.9, p.y + Math.sin(a) * big * 0.9, a + 0.25, len * 1.08, big * 0.4, big * 0.22, INK);
        lick(c, p.x + Math.cos(a) * big * 0.9, p.y + Math.sin(a) * big * 0.9, a + 0.25, len, big * 0.3, big * 0.18, i % 2 ? main : accent);
      }
      disc(c, p.x, p.y, big * 1.05, INK);
      crescent(c, p.x, p.y, big, 0.93, this.t * 1.3, core, accent, '#0B0620');
      speedLines(c, s.w, s.h, p, { count: 110, inner: s.h * 0.55, color: core, seed: step(this.t, 14), alpha: 0.6 * clamp(1.6 - k) });
    }
    c.restore();
  }
}

/** A storm with a thousand cranes in it. Kites join when the festival chain calls it. */
export class CraneCyclone extends Effect {
  protected life = 3.6;
  protected out = 0.4;
  protected maxHold = 6;
  protected kites = false;
  private beats = 0;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    s.impact('invert', 0.08);
    s.impact('chroma', 0.2);
    s.shake(36);
    s.pulse(p.x, p.y, this.o.palette.main, 7);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.45 * this.a);
    s.shake(5 * this.a);
    // Three gusts, one for each hit.
    if (this.beats < 3 && this.t > 0.5 + this.beats * 0.55) {
      this.beats++;
      s.shake(30);
      s.pulse(p.x, p.y, this.o.palette.core, 6);
      s.impact('chroma', 0.12);
      s.fx.explode(p.x, p.y, 26, s.h * 1.8, ['#ffffff', this.o.palette.main, this.o.palette.accent], 'shard', p.s * 0.2, 0.8);
    }
    for (let i = 0; i < 2; i++) {
      const a = rand(0, TAU);
      s.fx.add({ x: p.x + Math.cos(a) * s.h * 0.5, y: p.y + Math.sin(a) * s.h * 0.3, vx: -Math.sin(a) * 1100, vy: Math.cos(a) * 500 - 300, color: i ? this.o.palette.main : '#ffffff', shape: 'streak', size: p.s * 0.16, life: 0.5 });
    }
  }
  private bird(c: Ctx, s: Stage, front: boolean) {
    const p = this.o.anchor();
    const k = easeOut(this.t / 0.6);
    const spread = 1 + Math.pow(1 - this.a, 1.4) * 1.6;
    for (let i = 0; i < 4; i++) {
      const u = i / 3;
      const y = p.y + s.h * 0.18 - u * s.h * 0.72;
      flock(c, p.x + Math.sin(u * 4 - this.t * 5) * s.h * 0.05, y, s.h * (0.16 + u * 0.42) * k * spread * this.o.size, this.t * (2.6 - u) + i, 7 + i * 2, s.h * (0.045 + u * 0.022), front, this.o.palette, 0.28);
    }
  }
  back(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    glow(c, p.x, p.y - s.h * 0.2, s.h, this.o.palette.main, 0.6);
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, core } = this.o.palette;
    const k = easeOut(this.t / 0.5);
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, p, { count: 90, inner: s.h * 0.55, color: core, seed: step(this.t, 16), alpha: 0.4 });
    this.bird(c, s, false);
    c.globalAlpha = this.a * 0.86;
    funnel(c, p.x, p.y + s.h * 0.26, lerp(p.y, -s.h * 0.16, k), s.h * 0.56 * k * this.o.size, onTwos(this.t, 24) * 1.2, this.o.palette);
    c.globalAlpha = this.a;
    this.bird(c, s, true);
    if (this.kites) {
      for (let i = 0; i < 6; i++) {
        const a = this.t * 3.4 + (i / 6) * TAU;
        const u = i / 5;
        const r = s.h * (0.3 + u * 0.32) * k;
        kite(c, p.x + Math.cos(a) * r * 1.25, p.y - s.h * 0.2 + Math.sin(a) * r * 0.62, s.h * 0.085 * this.o.size, a + Math.PI / 2, this.t + i, i % 2 ? { main: '#FF5A3C', accent: '#B3261E', core: '#FFF3DC' } : { main, accent: '#0A5FBF', core });
      }
    }
    glow(c, p.x, p.y, p.s * 2.6, core, 0.8);
    c.restore();
  }
}
export class KiteFestival extends CraneCyclone {
  protected kites = true;
}

/** Forge metal and star water braided into one flood. */
export class MoltenRiver extends StarRiver {
  protected life = 3.3;
  protected radius = 1.7;
  protected maxHold = 0;
  private fired = false;
  private static WIND = 0.7;

  protected enter(s: Stage) {
    s.impact('mono', 0.08);
    s.shake(20);
  }
  protected tick(dt: number, s: Stage) {
    const p = this.o.anchor();
    if (this.t < MoltenRiver.WIND) {
      s.dim(0.7);
      s.shake(8);
      for (let i = 0; i < 4; i++) s.fx.add({ x: rand(0, s.w), y: i % 2 ? -10 : s.h + 10, color: i % 2 ? this.o.palette.accent : this.o.palette.main, shape: 'streak', size: 14, vy: i % 2 ? 500 : -500, life: 0.5, to: () => this.o.anchor() });
      return;
    }
    if (!this.fired) {
      this.fired = true;
      strike(s, p, this.o.palette.main, 0.14);
      s.impact('chroma', 0.4);
      s.impact('white', 0.1);
      s.shake(60);
      s.pulse(p.x, p.y, this.o.palette.main, 8);
    }
    super.tick(dt, s);
    s.shake(15 * this.a);
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    c.save();
    if (this.t < MoltenRiver.WIND) {
      // Water and metal turn about each other in the hands.
      const k = easeOut(this.t / MoltenRiver.WIND);
      const r = p.s * 1.5 * k;
      glow(c, p.x, p.y, r * 4, main, 0.9);
      for (const [off, fill, hi] of [[0, main, core], [Math.PI, accent, '#ffffff']] as const) {
        const a = this.t * 13 + off;
        for (const [q, col] of [[1.14, INK], [1, fill]] as const) {
          c.fillStyle = col;
          c.beginPath();
          c.arc(p.x, p.y, r * q, a, a + Math.PI);
          c.arc(p.x - Math.cos(a) * r * 0.5, p.y - Math.sin(a) * r * 0.5, r * 0.5 * q, a + Math.PI, a, true);
          c.arc(p.x + Math.cos(a) * r * 0.5, p.y + Math.sin(a) * r * 0.5, r * 0.5 * q, a + Math.PI, a, false);
          c.fill();
        }
        swoosh(c, p.x, p.y, r * 1.45, a, 2.2, r * 0.24, fill);
        swoosh(c, p.x, p.y, r * 1.45, a, 2.2, r * 0.1, hi);
      }
      speedLines(c, s.w, s.h, p, { count: 100, inner: s.h * 0.4, color: core, seed: step(this.t, 16), alpha: 0.55 });
      c.restore();
      return;
    }
    const t = this.t - MoltenRiver.WIND;
    const len = s.w * 1.25 * easeOut(t / 0.2);
    const r = p.s * this.radius * this.o.size * (0.4 + 0.6 * this.a) * easeOutBack(t / 0.2);
    c.globalAlpha = Math.min(1, this.a * 1.6);
    windLines(c, s.w, s.h, t * 1.4, this.o.dir, core, 0.7, 40);
    glow(c, p.x + this.o.dir * s.w * 0.35, p.y, s.h * 0.95, main, 0.7);
    this.water(c, p, r, len, t, [[INK, 1.2, 0], ['#B3261E', 1.08, 0], [main, 0.94, 0]]);
    // Two currents cross over and under each other.
    const n = 48;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const q = this.bed(p, r, len, u, t);
      const v = this.bed(p, r, len, u + 1.6 / n, t);
      for (const off of [0, Math.PI]) {
        const a = u * 15 - t * 13 + off;
        const y0 = q.y + Math.sin(a) * q.w * 0.62;
        const y1 = v.y + Math.sin(a + (15 * 1.6) / n) * v.w * 0.62;
        const over = Math.cos(a) > 0;
        c.strokeStyle = off ? (over ? '#FFE27A' : '#FFB340') : over ? accent : '#0B3FB0';
        c.lineCap = 'butt';
        c.lineWidth = q.w * (over ? 0.58 : 0.42);
        c.beginPath();
        c.moveTo(q.x, y0);
        c.lineTo(v.x, y1);
        c.stroke();
      }
    }
    this.surface(c, p, r, len, t, accent, core);
    this.source(c, p, r);
    c.restore();
  }
}

/** A herd of night stags charges across the whole frame. */
export class WildHunt extends Effect {
  protected life = 3.4;
  protected out = 0.45;
  protected maxHold = 0;
  private hoof = 0;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p, this.o.palette.main, 0.14);
    s.impact('invert', 0.08);
    s.shake(34);
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.72 * this.a);
    // The ground shakes on every stride.
    if (this.t > this.hoof) {
      this.hoof = this.t + 0.22;
      s.shake(17 * this.a);
      for (let i = 0; i < 6; i++) s.fx.add({ x: rand(0, s.w), y: s.h * rand(0.85, 1), vx: -this.o.dir * rand(200, 700), vy: -rand(60, 320), color: i % 2 ? '#2A1458' : this.o.palette.main, shape: i % 3 ? 'pebble' : 'puff', size: rand(8, 30), life: 0.7 });
    }
  }
  back(c: Ctx, s: Stage) {
    const { main } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    glow(c, s.w / 2, s.h * 0.6, s.w * 0.75, main, 0.8);
    this.herd(c, s, 0);
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    c.save();
    c.globalAlpha = this.a;
    windLines(c, s.w, s.h, this.t, this.o.dir, this.o.palette.core, 0.5, 34);
    this.herd(c, s, 1);
    c.restore();
  }
  private herd(c: Ctx, s: Stage, layer: 0 | 1) {
    const { main, accent, core } = this.o.palette;
    const n = layer ? 5 : 6;
    for (let i = 0; i < n; i++) {
      const rnd = seeded(i + layer * 20 + 7);
      const size = s.h * (layer ? 0.24 + rnd() * 0.12 : 0.13 + rnd() * 0.05) * this.o.size;
      const speed = 0.62 + rnd() * 0.2;
      const u = this.t * speed - i * 0.2 - rnd() * 0.12 - 0.1;
      const x = this.o.dir > 0 ? lerp(-0.25, 1.3, u) * s.w : lerp(1.25, -0.3, u) * s.w;
      if (u < 0 || u > 1.1) continue;
      const stride = this.t * 15 + i * 1.7;
      const y = s.h * (layer ? 0.72 : 0.58) + rnd() * s.h * 0.1 - Math.abs(Math.sin(stride * 0.5)) * size * 0.25;
      for (let k = 1; k < 4; k++) swoosh(c, x - this.o.dir * size * (0.8 + k * 0.5), y - size * 0.2 * k, size * 0.9, this.o.dir > 0 ? 2.4 : -0.7, 1.4, size * 0.1, rgba(k % 2 ? main : accent, 0.8 - k * 0.18), { flat: 0.3 });
      stag(c, x, y, size, this.o.dir, stride, layer ? '#140A30' : '#2A1458', layer ? (i % 2 ? accent : core) : main);
    }
  }
}

/** The koi climbs the river, and what leaves the top is much larger. */
export class KoiAscending extends Effect {
  protected life = 3.6;
  protected out = 0.45;
  protected maxHold = 0;
  private broke = false;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p, this.o.palette.main, 0.13);
    s.impact('chroma', 0.2);
    s.shake(30);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.55 * this.a);
    s.shake(6 * this.a);
    if (!this.broke && this.t > 1) {
      this.broke = true;
      s.impact('white', 0.12);
      s.impact('chroma', 0.3);
      s.shake(50);
      s.pulse(p.x, s.h * 0.3, this.o.palette.main, 8);
      s.fx.explode(p.x, s.h * 0.3, 70, s.h * 1.7, [this.o.palette.core, this.o.palette.main, '#7DF0E0'], 'dot', 12, 1.1);
    }
    for (let i = 0; i < 3; i++) s.fx.add({ x: p.x + rand(-0.3, 0.3) * s.h, y: s.h, vy: -rand(500, 1300), vx: rand(-120, 120), color: ['#7DF0E0', '#ffffff', this.o.palette.main][i], shape: i ? 'dot' : 'streak', size: rand(5, 12), life: 0.8, gravity: 700 });
  }
  private swim(t: number, s: Stage): V2 {
    const p = this.o.anchor();
    if (t < 1) {
      const u = Math.max(0, t);
      return { x: p.x + Math.sin(u * 9) * s.h * 0.08, y: lerp(s.h * 1.15, s.h * 0.26, u * u * 0.5 + u * 0.5) };
    }
    // Over the top it opens into a wide coil around the caster.
    const u = t - 1;
    const grow = smooth(0, 0.7, u);
    const a = -Math.PI / 2 + this.o.dir * u * 3.3;
    return { x: p.x + Math.sin(9) * s.h * 0.08 * (1 - grow) + Math.cos(a) * s.h * 0.66 * grow, y: lerp(s.h * 0.26, s.h * 0.46 + Math.sin(a) * s.h * 0.3, grow) + Math.sin(t * 8) * s.h * 0.02 };
  }
  back(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const k = easeOut(this.t / 0.5);
    c.save();
    c.globalAlpha = this.a;
    glow(c, p.x, s.h * 0.4, s.h * 0.9, this.o.palette.main, 0.7);
    // The waterfall stands behind the caster and runs upward.
    const tt = onTwos(this.t, 20);
    for (const [fill, w] of [[INK, 0.36], ['#0B3FB0', 0.34], ['#1E7BFF', 0.26]] as const) {
      c.fillStyle = fill;
      c.fillRect(p.x - s.h * w, s.h * (1 - k), s.h * w * 2, s.h * k);
    }
    for (let i = 0; i < 18; i++) {
      const r = seeded(i + 9);
      const x = p.x + (r() - 0.5) * s.h * 0.62;
      const u = (tt * (0.8 + r() * 0.7) + r()) % 1.2;
      lick(c, x, s.h * (1.2 - u), -Math.PI / 2, s.h * 0.3 * k, s.h * 0.028, Math.sin(tt * 9 + i) * 8, i % 3 ? '#7DF0E0' : '#ffffff');
    }
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const { main, core } = this.o.palette;
    const size = s.h * lerp(0.055, 0.105, smooth(0.9, 1.5, this.t)) * this.o.size;
    const tt = onTwos(this.t, 24);
    const spine = Array.from({ length: 23 }, (_, i) => this.swim(tt - i * 0.021, s));
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, spine[0], { count: 80, inner: s.h * 0.45, color: core, seed: step(this.t, 14), alpha: 0.45 });
    glow(c, spine[0].x, spine[0].y, size * 8, main, 0.9);
    for (let i = 20; i > 2; i -= 2) {
      const q = this.swim(tt - 0.3 - i * 0.022, s);
      const k = 1 - i / 24;
      lick(c, q.x, q.y, -Math.PI / 2 + Math.sin(i + tt * 8) * 0.5, size * 4.4 * k, size * 2 * k, size * Math.sin(tt * 9 + i), INK);
      lick(c, q.x, q.y, -Math.PI / 2 + Math.sin(i + tt * 8) * 0.5, size * 3.8 * k, size * 1.6 * k, size * Math.sin(tt * 9 + i), i % 4 ? main : core);
    }
    koi(c, spine, size, tt, this.o.palette);
    c.restore();
  }
}

/** The whole workshop falls on the target: rivets, plates and four hammers in turn. */
export class AnvilRain extends Effect {
  protected life = 3.5;
  protected out = 0.4;
  protected maxHold = 0;
  private landed = 0;

  protected enter(s: Stage) {
    const p = this.o.anchor();
    strike(s, p, this.o.palette.main, 0.13);
    s.impact('mono', 0.08);
    s.shake(30);
  }
  private blow(i: number, s: Stage) {
    const side = i % 2 ? -1 : 1;
    return { at: 0.55 + i * 0.42, x: s.w * (0.5 + side * (i === 3 ? 0 : 0.27 - i * 0.05)), size: s.h * (i === 3 ? 0.3 : 0.18), side };
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.55 * this.a);
    if (this.landed < 4 && this.t >= this.blow(this.landed, s).at) {
      const b = this.blow(this.landed, s);
      const last = this.landed === 3;
      this.landed++;
      s.shake(last ? 62 : 36);
      s.impact(last ? 'white' : 'chroma', last ? 0.2 : 0.14);
      s.hitstop(last ? 0.12 : 0.05);
      s.pulse(b.x, s.h * 0.8, this.o.palette.main, last ? 9 : 5);
      s.fx.explode(b.x, s.h * 0.8, last ? 80 : 34, s.h * (last ? 2.2 : 1.5), [this.o.palette.core, this.o.palette.main, '#ffffff'], 'streak', 14, 0.9);
      s.fx.explode(b.x, s.h * 0.86, 16, s.h * 0.9, ['#4A4F63', INK], 'pebble', 15, 1);
    }
  }
  back(c: Ctx, s: Stage) {
    const { body } = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    glow(c, s.w / 2, s.h, s.w * 0.8, this.o.palette.main, 0.8);
    plates(c, body.x, body.top + body.head * 0.8, body.head * 1.9 * easeOutBack(this.t / 0.5), 14, this.t * 0.9, 1, this.o.palette);
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const { main, accent, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, { x: s.w / 2, y: s.h * 1.1 }, { count: 80, inner: s.h * 0.75, color: core, seed: step(this.t, 14), alpha: 0.4 });
    for (let i = 0; i < 26; i++) {
      const r = seeded(i + 50);
      const u = (this.t * (1.6 + r()) + r()) % 1.3;
      rivet(c, r() * s.w + u * s.h * 0.12, u * s.h * 1.1 - s.h * 0.1, s.h * (0.008 + r() * 0.012), Math.PI * 0.46, this.o.palette);
    }
    for (let i = 0; i < 4; i++) {
      const b = this.blow(i, s);
      const u = (this.t - b.at + 0.42) / 0.42;
      if (u <= 0) continue;
      const after = this.t - b.at;
      const fade = i === 3 ? 1 : clamp(1 - (after - 0.35) / 0.3);
      if (fade <= 0) continue;
      const fall = Math.pow(clamp(u), 2.4);
      const bounce = after > 0 ? Math.sin(Math.min(1, after / 0.18) * Math.PI) * s.h * 0.04 : 0;
      c.globalAlpha = this.a * fade;
      if (after > 0) {
        // Cracks of heat run out from where it struck.
        for (let k = 0; k < 7; k++) {
          const a = -Math.PI * ((k + 0.5) / 7);
          lightning(c, { x: b.x, y: s.h * 0.86 }, { x: b.x + Math.cos(a) * b.size * 2.6, y: s.h * 0.86 + Math.sin(a) * b.size * 1.5 }, { spread: b.size * 0.3, width: 4, color: main, core, seed: i * 9 + k + step(this.t, 10), branches: 1, ink: rgba(INK, 0.7) });
        }
      } else swoosh(c, b.x, lerp(-s.h * 0.3, s.h * 0.8, fall) - b.size * 0.4, b.size * 1.5, -2.2, 1.3, b.size * 0.6, rgba(accent, 0.8));
      hammer(c, b.x, lerp(-s.h * 0.4, s.h * 0.8, fall) - bounce, b.size, -b.side * (1 - fall) * 0.8 + b.side * 0.06, 1, this.o.palette);
    }
    c.restore();
  }
}

/** Every lantern in the sky gathers into one paper moon. */
export class PaperMoon extends Effect {
  protected life = 3.5;
  protected out = 0.5;
  protected maxHold = 0;
  private full = false;

  protected enter(s: Stage) {
    strike(s, this.o.anchor(), this.o.palette.main, 0.12);
    s.shake(24);
  }
  private get join() {
    return smooth(0.35, 1.3, this.t);
  }
  protected tick(_dt: number, s: Stage) {
    const p = this.o.anchor();
    s.dim(0.68 * this.a);
    if (!this.full && this.t > 1.3) {
      this.full = true;
      s.impact('white', 0.16);
      s.impact('chroma', 0.3);
      s.shake(52);
      s.pulse(p.body.x, p.body.top, this.o.palette.main, 9);
      s.fx.explode(p.body.x, p.body.top + p.body.head * 0.4, 70, s.h * 1.7, [this.o.palette.core, this.o.palette.main, this.o.palette.accent], 'shard', 20, 1.4);
    }
  }
  private moon(s: Stage) {
    const { body } = this.o.anchor();
    return { x: body.x, y: body.top + body.head * 0.45, R: s.h * 0.44 * this.o.size };
  }
  back(c: Ctx, s: Stage) {
    const m = this.moon(s);
    const { main, accent, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    c.fillStyle = '#12062B';
    c.fillRect(0, 0, s.w, s.h);
    glow(c, m.x, m.y, m.R * 2.6, main, 0.5 + this.join * 0.5);
    if (this.full) {
      const k = easeOutBack((this.t - 1.3) / 0.35);
      for (let i = 0; i < 3; i++) {
        const u = ((this.t - 1.3) * 0.8 + i / 3) % 1;
        petalRing(c, m.x, m.y, m.R * (1 + u * 1.3), m.R * 0.09 * (1 - u), rgba(i % 2 ? accent : core, 1 - u), 18, i);
      }
      lantern(c, m.x, m.y, m.R * k, Math.sin(this.t * 2) * 0.05, this.o.palette);
    }
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const m = this.moon(s);
    const p = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    const n = 26;
    for (let i = 0; i < n && !this.full; i++) {
      const r = seeded(i + 120);
      const u = smooth(0, 1, clamp(this.join * 1.35 - r() * 0.35));
      const x = lerp(r() * s.w, m.x + Math.cos(i * 2.4) * m.R * 0.5, u);
      const y = lerp(r() * s.h * 1.1, m.y + Math.sin(i * 2.4) * m.R * 0.5, u);
      const size = s.h * (0.025 + r() * 0.035) * easeOutBack((this.t - r() * 0.2) / 0.25);
      glow(c, x, y, size * 3.6, this.o.palette.main, 0.7);
      lantern(c, x, y, size, Math.sin(this.t * 4 + i) * 0.2, this.o.palette);
    }
    if (this.full) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + this.t * 0.7;
        const q = m.R * (1.35 + 0.1 * Math.sin(this.t * 3 + i));
        lantern(c, m.x + Math.cos(a) * q * 1.15, m.y + Math.sin(a) * q, s.h * 0.038, Math.sin(this.t * 4 + i) * 0.2, this.o.palette);
      }
      speedLines(c, s.w, s.h, m, { count: 100, inner: s.h * 0.62, color: this.o.palette.core, seed: step(this.t, 14), alpha: 0.5 * clamp(2.4 - this.t) });
    }
    glow(c, p.x, p.y, p.s * 2.4, this.o.palette.core, 0.7);
    c.restore();
  }
}
