/** Ultimates from the School of the Gale: threads, storms, waves, stars and feathers. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded, smooth } from '../math';
import { brush, disc, glow, speedLines, star4, swoosh, windLines, type Ctx, type V2 } from './draw';
import { INK, onTwos, step, type Stage } from './effect';
import { Finale } from './finale';
import { crane, crescent, crest, funnel, kite, needle, petalRing, reeds } from './shapes';

/** Needles race from edge to edge, each pulling a thread, until the picture is woven shut. */
export class SkyLoom extends Finale {
  protected life = 2.7;
  protected beats = [1.35];
  private static THREADS = 22;
  /** Pegs around the frame. Each thread joins two of them, like string art. */
  private peg(i: number, s: Stage): V2 {
    const a = (i / SkyLoom.THREADS) * TAU;
    return { x: s.w * (0.5 + Math.cos(a) * 0.6), y: s.h * (0.5 + Math.sin(a) * 0.66) };
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const n = SkyLoom.THREADS;
    const pull = smooth(1.05, 1.35, this.t);
    c.save();
    c.globalAlpha = this.a;
    for (let i = 0; i < n; i++) {
      const a = this.peg(i, s);
      const b = this.peg((i * 2 + 9) % n, s);
      const u = clamp((this.t - i * 0.038) / 0.24);
      if (!u) continue;
      const tip = { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) };
      // Pulling tight bends every thread onto the hand.
      const mid = { x: lerp((a.x + tip.x) / 2, p.x, pull), y: lerp((a.y + tip.y) / 2, p.y, pull) };
      for (const [w, color] of [[s.h * 0.009, INK], [s.h * 0.0045, i % 3 ? main : core]] as const) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(mid.x, mid.y);
        c.lineTo(tip.x, tip.y);
        c.stroke();
      }
      if (u < 1) needle(c, tip.x, tip.y, s.h * 0.16, s.h * 0.02, Math.atan2(b.y - a.y, b.x - a.x), this.o.palette);
    }
    const cut = this.since(0);
    if (cut > 0) {
      for (let i = 0; i < 3; i++) {
        const u = clamp(cut * 1.3 - i * 0.12);
        if (u > 0 && u < 1) petalRing(c, p.x, p.y, s.h * (0.1 + u), s.h * 0.04 * (1 - u), rgba(i % 2 ? accent : core, 1 - u), 22, i);
      }
      for (let i = 0; i < 12; i++) needle(c, p.x + Math.cos(i * 0.524) * s.h * (0.12 + cut * 1.2), p.y + Math.sin(i * 0.524) * s.h * (0.12 + cut * 1.2), s.h * 0.2, s.h * 0.028, i * 0.524, this.o.palette);
    }
    glow(c, p.x, p.y, p.s * (2 + pull * 4), core, 0.8);
    c.restore();
  }
}

/** Two funnels close in from both sides until they collide. */
export class TwinTyphoon extends Finale {
  protected life = 3.7;
  protected beats = [0.6, 1.1, 1.6, 2.2];
  private gap(side: number, s: Stage) {
    const p = this.o.anchor();
    return lerp(side < 0 ? -s.w * 0.05 : s.w * 1.05, p.x + side * s.h * 0.1, smooth(0.1, 2.2, this.t));
  }
  protected at(i: number, s: Stage) {
    return i === 3 ? this.o.anchor() : { x: this.gap(i % 2 ? 1 : -1, s), y: s.h * 0.75 };
  }
  front(c: Ctx, s: Stage) {
    const k = easeOut(this.t / 0.5);
    const { main, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    windLines(c, s.w, s.h, this.t * 1.6, this.o.dir, core, 0.55, 34);
    for (const side of [-1, 1]) {
      const x = this.gap(side, s);
      glow(c, x, s.h * 0.4, s.h * 0.8, main, 0.6);
      funnel(c, x, s.h * 0.98, lerp(s.h * 0.9, -s.h * 0.12, k), s.h * 0.42 * k * this.o.size, onTwos(this.t, 24) * 1.4 * side + 9, this.o.palette);
      for (let i = 0; i < 4; i++) {
        const a = this.t * 5 * side + i * 1.6;
        const u = 0.25 + i * 0.2;
        kite(c, x + Math.cos(a) * s.h * 0.42 * u, s.h * (0.85 - u * 0.9), s.h * 0.055, a + 1.5, this.t + i, this.o.palette);
      }
    }
    reeds(c, s.w, s.h, this.t * 2.2, INK, s.h * 0.17 * k);
    c.restore();
  }
}

/** A printed wave rises behind the caster, row over row, and breaks over the whole picture. */
export class BreakingWave extends Finale {
  protected life = 3.3;
  protected shade = 0.4;
  protected beats = [1.35, 1.75];
  protected at(i: number, s: Stage) {
    return { x: s.w * (0.5 + this.o.dir * (i ? 0.32 : 0.1)), y: s.h * 0.62 };
  }
  private row(c: Ctx, s: Stage, i: number) {
    const { main, accent, core } = this.o.palette;
    const dir = this.o.dir;
    const rise = easeOutBack((this.t - i * 0.12) / 0.85);
    const roll = smooth(1, 1.8, this.t) * s.w * 0.45;
    const R = s.h * (0.34 - i * 0.055) * this.o.size;
    const y = s.h * (1.25 - rise * (0.62 - i * 0.15));
    const tones = [main, accent, '#2F8FE6'];
    for (let k = -1; k < 4; k++) {
      const x0 = (k + (i % 2) * 0.5) * R * 2.05 + roll * (1 + i * 0.15);
      const x = dir > 0 ? x0 : s.w - x0;
      crest(c, x, y + Math.sin(this.t * 3 + k + i) * s.h * 0.012, R, dir, tones[(i + k + 3) % 3], core);
    }
    c.fillStyle = INK;
    c.fillRect(0, y + R * 0.72, s.w, s.h);
    c.fillStyle = tones[i % 3];
    c.fillRect(0, y + R * 0.78, s.w, s.h);
    for (let k = 0; k < 9; k++) {
      const x = ((k / 9 + this.t * 0.16 * dir * (1 + i * 0.4) + 9) % 1) * s.w * 1.2 - s.w * 0.1;
      swoosh(c, x, y + R * (0.95 + (k % 3) * 0.13), R * 0.4, Math.PI * 1.15, 2.2, R * 0.05, core, { flat: 0.3 });
    }
  }
  back(c: Ctx, s: Stage) {
    c.save();
    c.globalAlpha = this.a;
    this.row(c, s, 0);
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    c.save();
    c.globalAlpha = this.a * 0.95;
    this.row(c, s, 1);
    this.row(c, s, 2);
    const u = this.since(0);
    for (let i = 0; i < 30 && u > -0.4; i++) {
      const r = seeded(i + 5);
      const k = (u + 0.4) * (0.7 + r() * 0.7);
      disc(c, s.w * r() + this.o.dir * k * s.w * 0.1, s.h * (0.75 - r() * 0.3 - k * 0.65 + k * k * 0.8), s.h * (0.006 + r() * 0.014), i % 3 ? this.o.palette.core : this.o.palette.main);
    }
    for (let i = 0; i < 3; i++) crane(c, s.w * (0.3 + i * 0.2) + this.o.dir * this.t * s.w * 0.07, s.h * (0.16 + (i % 2) * 0.08), s.h * 0.075, this.o.dir > 0 ? -0.2 : Math.PI + 0.2, Math.sin(this.t * 14 + i), '#ffffff', this.o.palette.accent);
    c.restore();
  }
}

/** One comet on a thread. It crosses the picture before the sound does. */
export class CometThread extends Finale {
  protected life = 1.9;
  protected beats = [0.26];
  protected at(_i: number, s: Stage) {
    return { x: s.w * (0.5 + this.o.dir * 0.4), y: s.h * 0.34 };
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const to = this.at(0, s);
    const u = Math.pow(clamp(this.t / 0.26), 1.6);
    const x = lerp(p.x, to.x, u);
    const y = lerp(p.y, to.y, u);
    const a = Math.atan2(to.y - p.y, to.x - p.x);
    const fade = clamp(1.6 - this.t);
    c.save();
    c.globalAlpha = this.a * fade;
    speedLines(c, s.w, s.h, { x, y }, { count: 90, inner: s.h * 0.4, color: core, seed: step(this.t, 20), alpha: 0.6 });
    const back = { x: p.x - Math.cos(a) * s.w * 0.6, y: p.y - Math.sin(a) * s.w * 0.6 };
    for (const [w, fill] of [[0.2, INK], [0.16, accent], [0.1, main], [0.045, core]] as const) {
      brush(c, [back, { x: lerp(back.x, x, 0.6), y: lerp(back.y, y, 0.6) }, { x, y }], s.h * w * fade * this.o.size, fill, 0.92);
    }
    // Rings of ice left hanging along the way.
    for (let i = 0; i < 5; i++) {
      const v = (i + 1) / 6;
      const age = this.t - 0.26 * v;
      if (age <= 0) continue;
      swoosh(c, lerp(p.x, to.x, v), lerp(p.y, to.y, v), s.h * (0.07 + age * 0.3), age * 2, TAU * 0.96, s.h * 0.03 * clamp(1 - age), i % 2 ? core : main, { flat: 0.32, tilt: a + Math.PI / 2 });
    }
    star4(c, x, y, s.h * 0.2 * (1 + 0.15 * Math.sin(this.t * 40)), a);
    c.fillStyle = INK;
    c.fill();
    star4(c, x, y, s.h * 0.165, a);
    c.fillStyle = core;
    c.fill();
    glow(c, x, y, s.h * 0.5, main, 1);
    c.restore();
  }
}

/** Stars are pinned one by one, a line joins them into a heron, and the heron strikes. */
export class HeronConstellation extends Finale {
  protected life = 3.7;
  protected shade = 0.8;
  protected beats = [1.45, 2.05];
  // Beak, head, neck, breast, back, tail, wing tips and legs, drawn in a unit box facing right.
  private static STARS: [number, number][] = [
    [0.98, -0.42], [0.66, -0.5], [0.42, -0.34], [0.5, -0.08], [0.2, 0.06], [-0.3, 0.02], [-0.78, 0.16],
    [-0.1, -0.5], [-0.46, -0.92], [-0.02, -0.98], [0.3, -0.52], [-0.12, 0.42], [-0.3, 0.86], [0.04, 0.46], [-0.06, 0.92],
  ];
  private static LINES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [7, 8], [8, 9], [9, 10], [10, 4], [7, 10], [4, 11], [11, 12], [4, 13], [13, 14]];
  private place(s: Stage) {
    const p = this.o.anchor();
    const dive = Math.pow(clamp(this.since(0) / 0.6), 2);
    const R = s.h * 0.42 * this.o.size * (1 + dive * 0.7);
    const cx = lerp(s.w / 2, p.x, dive);
    const cy = lerp(s.h * 0.44, p.y, dive);
    return HeronConstellation.STARS.map(([x, y]) => ({ x: cx + x * R * this.o.dir, y: cy + y * R }));
  }
  back(c: Ctx, s: Stage) {
    c.save();
    c.globalAlpha = this.a;
    for (let i = 0; i < 90; i++) {
      const r = seeded(i + 400);
      const x = (r() + this.t * 0.012) % 1;
      c.fillStyle = i % 7 ? '#ffffff' : this.o.palette.main;
      star4(c, x * s.w, r() * s.h, s.h * (0.003 + r() * 0.008) * (0.6 + 0.4 * Math.sin(this.t * 7 + i)), 0);
      c.fill();
    }
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const pts = this.place(s);
    const { main, accent, core } = this.o.palette;
    const lit = this.t > this.beats[0];
    c.save();
    c.globalAlpha = this.a * clamp(1.6 - Math.max(0, this.since(1)));
    if (lit) {
      // Once complete, the bird fills with sky.
      const shape = (ids: number[], fill: string) => {
        c.fillStyle = fill;
        c.beginPath();
        ids.forEach((i) => c.lineTo(pts[i].x, pts[i].y));
        c.closePath();
        c.fill();
      };
      shape([0, 1, 2, 3, 4, 5, 6, 5, 7, 10, 2], rgba(accent, 0.75));
      shape([7, 8, 9, 10], rgba(main, 0.6));
      speedLines(c, s.w, s.h, pts[4], { count: 90, inner: s.h * 0.5, color: core, seed: step(this.t), alpha: 0.5 });
    }
    HeronConstellation.LINES.forEach(([i, j], n) => {
      const u = clamp((this.t - 0.35 - n * 0.06) / 0.14);
      if (!u) return;
      const b = { x: lerp(pts[i].x, pts[j].x, u), y: lerp(pts[i].y, pts[j].y, u) };
      for (const [w, col] of [[9, INK], [lit ? 5 : 2.5, lit ? core : main]] as const) {
        c.strokeStyle = col;
        c.lineWidth = (w * s.h) / 720;
        c.beginPath();
        c.moveTo(pts[i].x, pts[i].y);
        c.lineTo(b.x, b.y);
        c.stroke();
      }
    });
    pts.forEach((q, i) => {
      const k = easeOutBack((this.t - i * 0.045) / 0.22);
      if (this.t < i * 0.045) return;
      glow(c, q.x, q.y, s.h * 0.09 * k, main, 1);
      star4(c, q.x, q.y, s.h * 0.036 * k, this.t);
      c.fillStyle = INK;
      c.fill();
      star4(c, q.x, q.y, s.h * 0.027 * k, this.t);
      c.fillStyle = core;
      c.fill();
    });
    c.restore();
  }
  protected blow(i: number, at: V2, s: Stage) {
    if (i) s.fx.explode(at.x, at.y, 60, s.h * 1.6, ['#ffffff', this.o.palette.main], 'star', 17, 1.6);
  }
}

/** Two great wings open behind the caster, and every feather is a blade. */
export class FeatherWaltz extends Finale {
  protected life = 3.3;
  protected shade = 0.5;
  protected beats = [0.7, 0.95, 1.2, 1.45, 1.7, 2.05];
  private feather(c: Ctx, x: number, y: number, len: number, a: number, fill: string) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    for (const [g, f] of [[1, INK], [0.86, fill]] as const) {
      c.fillStyle = f;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(len * 0.3, -len * 0.2 * g, len * (0.94 + g * 0.06), 0);
      c.quadraticCurveTo(len * 0.45, len * 0.13 * g, 0, 0);
      c.fill();
    }
    c.strokeStyle = this.o.palette.core;
    c.lineWidth = Math.max(1, len * 0.018);
    c.beginPath();
    c.moveTo(len * 0.06, 0);
    c.lineTo(len * 0.92, 0);
    c.stroke();
    c.restore();
  }
  back(c: Ctx, s: Stage) {
    const { body } = this.o.anchor();
    const { main, accent } = this.o.palette;
    const y = body.top + body.head * 1.35;
    const open = easeOutBack(this.t / 0.55);
    const beat = Math.sin(this.t * 7) * 0.07;
    c.save();
    c.globalAlpha = this.a;
    glow(c, body.x, y, s.h, main, 0.8);
    for (const side of [-1, 1] as const) {
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 9; i++) {
          const a = -1.35 + (i / 8) * 1.75 * open + beat * (1 - i / 9);
          const len = s.h * (row ? 0.34 : 0.62) * (1 - i * 0.045) * open * this.o.size;
          this.feather(c, body.x + side * body.head * 0.42, y, len, side > 0 ? a : Math.PI - a, i % 2 ? main : row ? '#C9FFF0' : accent);
        }
      }
    }
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    this.beats.forEach((_, i) => {
      const u = this.since(i) + 0.1;
      if (u < 0 || u > 0.55) return;
      const a = (i % 2 ? 0.5 : -0.5) + i * 0.35;
      const w = clamp(1 - u / 0.55);
      const q = s.h * (0.5 + i * 0.04);
      swoosh(c, s.w / 2, s.h / 2, q, a + (i % 2 ? Math.PI : 0), 2.4 * easeOut(u / 0.2), s.h * 0.12 * w, INK, { flat: 0.7 });
      swoosh(c, s.w / 2, s.h / 2, q, a + (i % 2 ? Math.PI : 0), 2.4 * easeOut(u / 0.2), s.h * 0.085 * w, i % 2 ? main : core, { flat: 0.7 });
    });
    for (let i = 0; i < 24; i++) {
      const r = seeded(i + 210);
      const a = i * 0.8 + this.t * (2 + r() * 2);
      const q = s.h * (0.15 + r() * 0.62) * easeOut(this.t / 0.7);
      this.feather(c, p.x + Math.cos(a) * q * 1.3, p.y + Math.sin(a) * q * 0.8, s.h * (0.05 + r() * 0.05), a + 1.9, i % 3 ? main : core);
    }
    c.restore();
  }
}

/** The secret one: a whole flock crosses the sun, and the sun goes out. */
export class CraneMigration extends Finale {
  protected life = 4;
  protected shade = 0.7;
  protected beats = [1.7, 2.6];
  private sun(s: Stage) {
    return { x: s.w / 2, y: s.h * 0.42, R: s.h * 0.33 * this.o.size * easeOutBack(this.t / 0.5) };
  }
  protected at(_i: number, s: Stage) {
    return this.sun(s);
  }
  back(c: Ctx, s: Stage) {
    const m = this.sun(s);
    const { main, accent, core } = this.o.palette;
    const dark = smooth(0.8, 1.7, this.t);
    c.save();
    c.globalAlpha = this.a;
    glow(c, m.x, m.y, m.R * 4, main, 1);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU + this.t * 0.25;
      const len = m.R * (1.5 + 0.4 * Math.sin(i * 2.1 + onTwos(this.t) * 6)) * (1 + dark * 0.7);
      brush(c, [{ x: m.x + Math.cos(a) * m.R, y: m.y + Math.sin(a) * m.R }, { x: m.x + Math.cos(a) * len * 1.1, y: m.y + Math.sin(a) * len * 1.1 }, { x: m.x + Math.cos(a + 0.03) * len * 1.6, y: m.y + Math.sin(a + 0.03) * len * 1.6 }], m.R * 0.12, i % 2 ? main : accent, 0.2);
    }
    disc(c, m.x, m.y, m.R * 1.05, INK);
    crescent(c, m.x, m.y, m.R, dark, Math.PI, core, main, '#0B0620');
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const m = this.sun(s);
    const { main, accent } = this.o.palette;
    const lit = this.since(0) > 0;
    c.save();
    c.globalAlpha = this.a;
    // Seven skeins in V formation, flying across at different depths.
    for (let g = 0; g < 7; g++) {
      const r = seeded(g + 700);
      const size = s.h * (0.03 + r() * 0.055);
      const dir = this.o.dir;
      const lead = lerp(-0.35, 1.35, clamp((this.t * (0.42 + r() * 0.16) - r() * 0.22)));
      for (let i = 0; i < 9; i++) {
        const rank = Math.ceil(i / 2);
        const x = (dir > 0 ? lead : 1 - lead) * s.w - dir * rank * size * 1.7;
        const y = s.h * (0.12 + g * 0.115) + (i % 2 ? 1 : -1) * rank * size * 0.75 + Math.sin(this.t * 2 + g) * s.h * 0.02;
        crane(c, x, y, size, dir > 0 ? -0.06 : Math.PI + 0.06, Math.sin(this.t * 13 + i + g), lit ? (i % 2 ? accent : '#ffffff') : '#1A1030', lit ? main : INK);
      }
    }
    if (lit) speedLines(c, s.w, s.h, m, { count: 90, inner: s.h * 0.55, color: main, seed: step(this.t), alpha: 0.5 });
    c.restore();
  }
  protected blow(_i: number, at: V2, s: Stage) {
    for (let i = 0; i < 14; i++) s.fx.add({ x: at.x, y: at.y, vx: rand(-900, 900), vy: rand(-700, 300), color: i % 2 ? this.o.palette.accent : '#ffffff', shape: 'shard', size: 20, life: 1.4, drag: 1 });
  }
}
