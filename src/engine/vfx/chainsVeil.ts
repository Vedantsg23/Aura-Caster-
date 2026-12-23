/** Ultimates from the School of the Veil: lanterns, bells, ink, moons and shadow plays. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rgba, seeded, smooth } from '../math';
import { brush, burst, disc, glow, lightning, ring, speedLines, swoosh, type Ctx, type V2 } from './draw';
import { INK, onTwos, step, type Stage } from './effect';
import { Finale } from './finale';
import { antler, bell, crane, crescent, lantern, petalRing, splat, stag, sumi } from './shapes';

/** Hundreds of lanterns float up from below and drift home to the caster. */
export class LanternTide extends Finale {
  protected life = 3.6;
  protected beats = [0.7, 1.9];
  private spot(i: number, s: Stage) {
    const r = seeded(i + 900);
    const p = this.o.anchor();
    const x0 = r() * s.w;
    const speed = 0.36 + r() * 0.3;
    const rise = s.h * 1.15 - (this.t * speed + r() * 0.3) * s.h * 0.9;
    const home = smooth(1.3, 2.1, this.t - r() * 0.35);
    const a = i * 2.4 + this.t * 1.7;
    const q = p.s * (2 + (i % 4) * 0.9);
    return { x: lerp(x0 + Math.sin(this.t * 2 + i) * s.h * 0.03, p.x + Math.cos(a) * q * 1.3, home), y: lerp(rise, p.y + Math.sin(a) * q, home), size: s.h * (0.022 + r() * 0.032), home };
  }
  back(c: Ctx, s: Stage) {
    c.save();
    c.globalAlpha = this.a;
    glow(c, s.w / 2, s.h, s.w * 0.75, this.o.palette.accent, 0.9);
    for (let i = 1; i < 34; i += 2) {
      const l = this.spot(i, s);
      glow(c, l.x, l.y, l.size * 4, this.o.palette.main, 0.6);
      lantern(c, l.x, l.y, l.size, Math.sin(this.t * 3 + i) * 0.2, this.o.palette);
    }
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    // Water with the lights running through it.
    for (let row = 0; row < 4; row++) {
      const y = s.h * (0.84 + row * 0.055) + (1 - easeOut(this.t / 0.5)) * s.h * 0.4;
      const pts = Array.from({ length: 15 }, (_, i) => ({ x: (i / 14) * s.w * 1.1 - s.w * 0.05, y: y + Math.sin(i * 1.3 + this.t * 3 + row * 2) * s.h * 0.012 }));
      brush(c, pts, s.h * 0.07, row % 2 ? rgba(this.o.palette.accent, 0.75) : '#1B0A2E');
      brush(c, pts.map((q) => ({ x: q.x, y: q.y - s.h * 0.012 })), s.h * 0.012, this.o.palette.main);
    }
    for (let i = 0; i < 34; i += 2) {
      const l = this.spot(i, s);
      glow(c, l.x, l.y, l.size * 4, this.o.palette.main, 0.7);
      lantern(c, l.x, l.y, l.size, Math.sin(this.t * 3 + i) * 0.2, this.o.palette);
      if (l.home > 0.1 && l.home < 0.95) swoosh(c, p.x, p.y, Math.hypot(l.x - p.x, l.y - p.y), Math.atan2(l.y - p.y, l.x - p.x) - 0.7, 0.7, l.size * 0.5, this.o.palette.core);
    }
    glow(c, p.x, p.y, p.s * 4 * smooth(1.4, 2.1, this.t), this.o.palette.core, 0.9);
    c.restore();
  }
}

/** A clock with bells for hours. The hand sweeps once, and every bell answers. */
export class MidnightToll extends Finale {
  protected life = 3.8;
  protected shade = 0.75;
  protected beats = [0.6, 1.1, 1.6, 2.3];
  private get mid() {
    return { x: 0.5, y: 0.47 };
  }
  protected at(_i: number, s: Stage) {
    return { x: s.w * this.mid.x, y: s.h * this.mid.y };
  }
  private get sweep() {
    return clamp((this.t - 0.35) / 1.95) * TAU;
  }
  back(c: Ctx, s: Stage) {
    const { x, y } = this.at(0, s);
    const { main, accent, core } = this.o.palette;
    const R = s.h * 0.43 * easeOutBack(this.t / 0.4) * this.o.size;
    c.save();
    c.globalAlpha = this.a;
    glow(c, x, y, R * 2.3, accent, 1);
    disc(c, x, y, R * 1.13, INK);
    disc(c, x, y, R * 1.08, '#1D0B3A');
    ring(c, x, y, R * 1.08, R * 0.025, main);
    ring(c, x, y, R * 0.62, R * 0.012, main);
    // What the hand has already passed stays lit.
    c.fillStyle = rgba(main, 0.28);
    c.beginPath();
    c.moveTo(x, y);
    c.arc(x, y, R * 0.62, -Math.PI / 2, -Math.PI / 2 + this.sweep);
    c.fill();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      c.strokeStyle = i % 5 ? rgba(main, 0.6) : core;
      c.lineWidth = i % 5 ? 1.5 : 3.5;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * R * 1.02, y + Math.sin(a) * R * 1.02);
      c.lineTo(x + Math.cos(a) * R * (i % 5 ? 0.98 : 0.93), y + Math.sin(a) * R * (i % 5 ? 0.98 : 0.93));
      c.stroke();
    }
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const { x, y } = this.at(0, s);
    const { main, core } = this.o.palette;
    const R = s.h * 0.43 * easeOutBack(this.t / 0.4) * this.o.size;
    c.save();
    c.globalAlpha = this.a;
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + ((i + 1) / 12) * TAU;
      const bx = x + Math.cos(a) * R * 0.86;
      const by = y + Math.sin(a) * R * 0.86;
      const rung = this.t - 0.35 - ((i + 1) / 12) * 1.95;
      const swing = rung > 0 ? Math.sin(rung * 13) * 0.6 * Math.exp(-rung * 1.6) : 0;
      if (rung > 0 && rung < 0.8) petalRing(c, bx, by, R * (0.1 + rung * 0.5), R * 0.035 * (1 - rung / 0.8), rgba(core, 1 - rung / 0.8), 9, i);
      if (rung > 0) glow(c, bx, by, R * 0.35, main, 0.8 * Math.exp(-rung));
      bell(c, bx, by - R * 0.09, R * (i === 11 ? 0.26 : 0.17), swing, this.o.palette);
    }
    const a = -Math.PI / 2 + this.sweep;
    for (const [w, fill] of [[0.075, INK], [0.045, core]] as const) {
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * R * 0.74, y + Math.sin(a) * R * 0.74);
      c.lineTo(x + Math.cos(a + 1.57) * R * w, y + Math.sin(a + 1.57) * R * w);
      c.lineTo(x - Math.cos(a) * R * 0.14, y - Math.sin(a) * R * 0.14);
      c.lineTo(x - Math.cos(a + 1.57) * R * w, y - Math.sin(a + 1.57) * R * w);
      c.fill();
    }
    const last = this.since(3);
    if (last > 0) {
      for (let i = 0; i < 4; i++) {
        const u = last * 0.95 - i * 0.14;
        if (u > 0 && u < 1) petalRing(c, x, y, s.h * (0.15 + u * 0.95), s.h * 0.045 * (1 - u), rgba(i % 2 ? main : core, 1 - u), 24, i);
      }
    }
    c.restore();
  }
}

/** A flood of ink rolls across the picture and swallows it, then a single white cut opens it. */
export class InkTide extends Finale {
  protected life = 3.3;
  protected shade = 0.35;
  protected beats = [0.9, 1.85];
  protected at(i: number, s: Stage) {
    return { x: i ? s.w / 2 : this.o.dir > 0 ? s.w * 0.65 : s.w * 0.35, y: s.h * 0.5 };
  }
  front(c: Ctx, s: Stage) {
    const { main, core } = this.o.palette;
    const flood = easeOut(this.t / 1.05);
    const x = (u: number) => (this.o.dir > 0 ? u * s.w : s.w - u * s.w);
    const cut = this.since(1);
    c.save();
    c.globalAlpha = this.a;
    const side = (half: 1 | -1) => {
      c.save();
      if (cut > 0) {
        // The page splits along the cut and the halves slide apart.
        c.beginPath();
        c.moveTo(-s.w, s.h * 0.86 + s.w * 0.36);
        c.lineTo(s.w * 2, s.h * 0.14 - s.w * 0.36);
        c.lineTo(half > 0 ? s.w * 2 : s.w * 2, half > 0 ? s.h * 4 : -s.h * 4);
        c.lineTo(-s.w, half > 0 ? s.h * 4 : -s.h * 4);
        c.clip();
        c.translate(half * easeOut(cut / 0.9) * s.w * 0.11, half * easeOut(cut / 0.9) * s.h * 0.42);
        c.globalAlpha = this.a * clamp(1.5 - cut);
      }
      const front = flood * 1.25;
      const edge: V2[] = [];
      const tt = onTwos(this.t);
      for (let i = 0; i <= 22; i++) {
        const v = i / 22;
        const curl = Math.sin(v * 9 + tt * 3) * 0.035 + Math.sin(v * 23 + tt * 7) * 0.014 + (1 - v) * 0.14;
        edge.push({ x: x(front - 0.08 + curl), y: v * s.h * 1.06 - s.h * 0.03 });
      }
      for (const [off, fill] of [[0.045, INK], [0.018, main], [0, '#08060F']] as const) {
        c.fillStyle = fill;
        c.beginPath();
        c.moveTo(x(-0.2), -s.h);
        for (const q of edge) c.lineTo(q.x + this.o.dir * off * s.w, q.y);
        c.lineTo(x(-0.2), s.h * 2);
        c.fill();
      }
      for (let i = 0; i < 9; i++) {
        const r = seeded(i + 77);
        const v = r();
        splat(c, x(front + 0.02 + r() * 0.12), v * s.h, s.h * (0.02 + r() * 0.05), i + 2, '#08060F');
        sumi(c, { x: x(front * 0.1), y: r() * s.h }, { x: x(front * (0.6 + r() * 0.35)), y: r() * s.h }, s.h * 0.05, s.h * 0.1, i + 9, 1, rgba(main, 0.3));
      }
      c.restore();
    };
    side(1);
    if (cut > 0) {
      side(-1);
      const k = easeOut(cut / 0.12);
      c.globalAlpha = this.a * clamp(1.2 - cut);
      const a = { x: 0, y: s.h * 0.5 + s.w * 0.27 };
      const b = { x: s.w, y: s.h * 0.5 - s.w * 0.27 };
      brush(c, [a, { x: s.w / 2, y: s.h / 2 }, { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }], s.h * 0.09 * clamp(1.1 - cut), main);
      brush(c, [a, { x: s.w / 2, y: s.h / 2 }, { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }], s.h * 0.045 * clamp(1.1 - cut), core);
    }
    c.restore();
  }
}

/** The moon cracks above the caster and comes down in pieces. */
export class FallingMoon extends Finale {
  protected life = 3.4;
  protected beats = [0.75, 1.5, 1.8, 2.1];
  private pieces = Array.from({ length: 11 }, (_, i) => {
    const r = seeded(i + 31);
    return { a: (i / 11) * TAU + r() * 0.3, q: 0.35 + r() * 0.45, size: 0.3 + r() * 0.28, wait: r() * 0.5, x: r(), spin: r() * 6 - 3, seed: i * 5 + 2 };
  });
  private moon(s: Stage) {
    return { x: s.w / 2, y: s.h * 0.27, R: s.h * 0.25 * this.o.size };
  }
  protected at(i: number, s: Stage) {
    return i ? { x: s.w * [0, 0.24, 0.74, 0.5][i], y: s.h * 0.84 } : this.moon(s);
  }
  back(c: Ctx, s: Stage) {
    const m = this.moon(s);
    c.save();
    c.globalAlpha = this.a;
    glow(c, m.x, m.y, m.R * 4, this.o.palette.main, 0.9);
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const m = this.moon(s);
    const { main, accent, core } = this.o.palette;
    const fall = this.since(0);
    c.save();
    c.globalAlpha = this.a;
    speedLines(c, s.w, s.h, m, { count: 70, inner: s.h * 0.5, color: core, seed: step(this.t), alpha: 0.35 });
    if (fall < 0) {
      const k = easeOutBack(this.t / 0.35);
      const jitter = this.t > 0.4 ? Math.sin(onTwos(this.t, 20) * 90) * s.h * 0.006 : 0;
      disc(c, m.x + jitter, m.y, m.R * k * 1.05, INK);
      crescent(c, m.x + jitter, m.y, m.R * k, 0.02, 0, core, main, accent);
      const grow = clamp((this.t - 0.3) / 0.4);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.4;
        lightning(c, m, { x: m.x + Math.cos(a) * m.R * grow, y: m.y + Math.sin(a) * m.R * grow }, { spread: m.R * 0.2, width: 4, color: accent, core: INK, seed: i + 4, branches: 1 });
      }
    } else {
      for (const q of this.pieces) {
        const u = Math.max(0, fall - q.wait);
        const y0 = m.y + Math.sin(q.a) * q.q * m.R;
        const y = Math.min(y0 + u * u * s.h * 1.5 + u * s.h * 0.15, s.h * (0.86 + q.size * 0.1));
        const x = m.x + Math.cos(q.a) * q.q * m.R + (q.x - 0.5) * s.w * 0.85 * clamp(u * 1.3);
        const down = y > s.h * 0.84;
        const r = m.R * q.size;
        if (!down && u > 0.05) {
          brush(c, [{ x: x - (q.x - 0.5) * s.w * 0.12, y: y - s.h * 0.34 }, { x: x - (q.x - 0.5) * s.w * 0.05, y: y - s.h * 0.17 }, { x, y }], r * 1.3, rgba(main, 0.7), 0.85);
        }
        c.save();
        c.translate(x, y);
        c.rotate(down ? q.spin : q.spin * u);
        for (const [g, fill] of [[1.13, INK], [1, main], [0.72, core]] as const) {
          burst(c, g < 1 ? -r * 0.12 : 0, g < 1 ? -r * 0.12 : 0, r * g, 5, q.seed, 0.8);
          c.fillStyle = fill;
          c.fill();
        }
        disc(c, r * 0.15, r * 0.1, r * 0.14, rgba(accent, 0.5));
        c.restore();
      }
    }
    c.restore();
  }
}

/** Two paper screens slide shut, a shadow crosses them, and the cut arrives from behind. */
export class PaperTheatre extends Finale {
  protected life = 3.5;
  protected shade = 0.8;
  protected beats = [0.42, 2.1];
  protected at(_i: number, s: Stage) {
    return { x: s.w / 2, y: s.h * 0.5 };
  }
  private screen(c: Ctx, s: Stage, side: -1 | 1, open: number) {
    const w = s.w * 0.5;
    const x = side < 0 ? -w * open : s.w * 0.5 + w * open;
    c.save();
    c.beginPath();
    c.rect(x, 0, w, s.h);
    c.clip();
    c.fillStyle = this.o.palette.core;
    c.fillRect(x, 0, w, s.h);
    glow(c, s.w / 2, s.h * 0.55, s.h * 0.9, this.o.palette.main, 0.55);
    // The play behind the paper.
    if (open < 0.5) {
      const u = clamp((this.t - 0.55) / 1.5);
      const size = s.h * 0.4;
      stag(c, lerp(-s.w * 0.15, s.w * 0.62, u), s.h * 0.56, size, 1, this.t * 13, this.o.palette.accent, this.o.palette.accent);
      for (let i = 0; i < 3; i++) crane(c, lerp(s.w * 1.1, s.w * 0.2, u) + i * s.h * 0.17, s.h * (0.2 + i * 0.06), s.h * 0.1, Math.PI, Math.sin(this.t * 13 + i), this.o.palette.accent, this.o.palette.accent);
      for (let i = 0; i < 7; i++) c.fillRect((i / 6) * s.w - s.h * 0.01, s.h * (0.8 - (i % 3) * 0.05), s.h * 0.02, s.h);
    }
    c.strokeStyle = '#2A1410';
    c.lineWidth = s.h * 0.013;
    c.beginPath();
    for (let i = 0; i <= 4; i++) {
      c.moveTo(x + (w * i) / 4, 0);
      c.lineTo(x + (w * i) / 4, s.h);
    }
    for (let i = 0; i <= 6; i++) {
      c.moveTo(x, (s.h * i) / 6);
      c.lineTo(x + w, (s.h * i) / 6);
    }
    c.stroke();
    c.lineWidth = s.h * 0.045;
    c.strokeRect(x, 0, w, s.h);
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const cut = this.since(1);
    const open = 1 - easeOut(this.t / 0.42);
    const { main, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    if (cut < 0) {
      this.screen(c, s, -1, open);
      this.screen(c, s, 1, open);
    } else {
      for (const half of [-1, 1] as const) {
        c.save();
        c.globalAlpha = this.a * clamp(1.4 - cut * 1.1);
        c.beginPath();
        c.moveTo(-s.w, s.h * 0.95);
        c.lineTo(s.w * 2, s.h * 0.05);
        c.lineTo(s.w * 2, half > 0 ? s.h * 3 : -s.h * 2);
        c.lineTo(-s.w, half > 0 ? s.h * 3 : -s.h * 2);
        c.clip();
        c.translate(half * cut * s.w * 0.1, half * cut * cut * s.h * 0.9);
        c.rotate(half * cut * 0.09);
        this.screen(c, s, -1, 0);
        this.screen(c, s, 1, 0);
        c.restore();
      }
      const w = s.h * 0.12 * clamp(1 - cut * 1.6);
      const line = [{ x: -s.w * 0.1, y: s.h * 0.68 }, { x: s.w * 0.5, y: s.h * 0.5 }, { x: s.w * 1.1, y: s.h * 0.32 }];
      brush(c, line, w * 1.5, INK);
      brush(c, line, w, main);
      brush(c, line, w * 0.5, core);
    }
    c.restore();
  }
}

/** Lightning grows out of the hand like antlers, reaches the top of the picture, and strikes back down. */
export class StormAntlers extends Finale {
  protected life = 2.9;
  protected shade = 0.75;
  protected beats = [0.45, 0.8, 1.15, 1.6];
  protected at(i: number, s: Stage) {
    return { x: s.w * [0.2, 0.8, 0.35, 0.62][i], y: s.h * 0.86 };
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const k = easeOut(this.t / 0.5);
    const flash = step(this.t, 16);
    c.save();
    c.globalAlpha = this.a;
    // Storm clouds along the top.
    for (let i = 0; i < 13; i++) {
      const r = seeded(i + 14);
      const x = (i / 12) * s.w + Math.sin(this.t + i) * s.h * 0.03;
      const q = s.h * (0.12 + r() * 0.09) * k;
      disc(c, x, s.h * 0.02, q * 1.06, INK);
      disc(c, x, s.h * 0.02, q, i % 2 ? '#2A1D57' : '#1A1238');
      disc(c, x - q * 0.2, s.h * 0.02 - q * 0.25, q * 0.6, '#3A2A78');
    }
    for (const side of [-1, 1] as const) {
      glow(c, p.x + side * p.s * 2, p.y - s.h * 0.25, s.h * 0.5, accent, 0.6);
      antler(c, p.x + side * p.s * 0.3, p.y - p.s * 0.4, s.h * 0.62 * this.o.size, side, k, INK, INK, 1.5);
      antler(c, p.x + side * p.s * 0.3, p.y - p.s * 0.4, s.h * 0.62 * this.o.size, side, k, main, core, 1);
      for (let i = 0; i < 3; i++) lightning(c, { x: p.x, y: p.y }, { x: p.x + side * s.w * (0.12 + i * 0.13), y: s.h * 0.08 }, { spread: s.h * 0.1, width: 5 - i, color: i ? accent : main, core, seed: flash * 3 + i + (side > 0 ? 40 : 0), branches: 3 });
    }
    this.beats.forEach((_, i) => {
      const u = this.since(i);
      if (u < 0 || u > 0.5) return;
      const at = this.at(i, s);
      c.globalAlpha = this.a * (1 - u / 0.5);
      lightning(c, { x: at.x + s.h * 0.1, y: 0 }, at, { spread: s.h * 0.13, width: i === 3 ? 20 : 12, color: main, core, seed: i * 11 + flash, branches: 6, ink: INK });
      burst(c, at.x, at.y, s.h * (i === 3 ? 0.2 : 0.12), 11, flash + i, 0.4);
      c.fillStyle = core;
      c.fill();
    });
    c.restore();
  }
}

/** A long festival dragon of lanterns and cloth winds through the picture. */
export class ParadeDragon extends Finale {
  protected life = 3.8;
  protected shade = 0.5;
  protected beats = [0.9, 1.5, 2.1, 2.7];
  private path(u: number, s: Stage): V2 {
    const t = (this.t - u) * 0.62;
    const w = this.o.dir > 0 ? t : 1 - t;
    return { x: lerp(-0.25, 1.25, w) * s.w, y: s.h * (0.48 + Math.sin(t * 9.5) * 0.25) };
  }
  protected at(_i: number, s: Stage) {
    return this.path(0, s);
  }
  front(c: Ctx, s: Stage) {
    const { main, accent, core } = this.o.palette;
    const R = s.h * 0.085 * this.o.size;
    const N = 26;
    c.save();
    c.globalAlpha = this.a;
    const body = Array.from({ length: N }, (_, i) => this.path(i * 0.052, s));
    glow(c, body[0].x, body[0].y, R * 7, main, 0.7);
    // Bearers' poles, then the cloth, then the hoops, tail first.
    for (let i = N - 1; i > 0; i--) {
      const q = body[i];
      const k = 0.55 + 0.45 * (1 - i / N);
      if (i % 5 === 0) {
        c.strokeStyle = INK;
        c.lineWidth = R * 0.2;
        c.beginPath();
        c.moveTo(q.x, q.y);
        c.lineTo(q.x, q.y + R * 4.2);
        c.stroke();
        c.strokeStyle = '#B9773B';
        c.lineWidth = R * 0.1;
        c.stroke();
      }
      disc(c, q.x, q.y, R * k * 1.12, INK);
      disc(c, q.x, q.y, R * k, i % 2 ? main : accent);
      disc(c, q.x, q.y - R * k * 0.2, R * k * 0.6, i % 2 ? core : main);
      const n = body[i - 1];
      const a = Math.atan2(n.y - q.y, n.x - q.x);
      const fx = q.x + Math.sin(a) * R * k * 1.05 * this.o.dir;
      const fy = q.y - Math.cos(a) * R * k * 1.05 * this.o.dir;
      burst(c, fx, fy, R * k * 0.52, 5, i, 0.5);
      c.fillStyle = INK;
      c.fill();
      burst(c, fx, fy, R * k * 0.38, 5, i, 0.5);
      c.fillStyle = core;
      c.fill();
    }
    this.head(c, body, R * 1.75);
    c.restore();
  }
  private head(c: Ctx, body: V2[], r: number) {
    const { main, accent, core } = this.o.palette;
    const p = body[0];
    const dir = this.o.dir;
    const jaw = 0.12 + 0.16 * Math.abs(Math.sin(this.t * 9));
    c.save();
    c.translate(p.x, p.y);
    c.scale(dir, 1);
    c.rotate(Math.atan2(p.y - body[2].y, Math.abs(p.x - body[2].x)) * 0.6);
    const poly = (fill: string, pts: number[][]) => {
      c.beginPath();
      pts.forEach(([x, y]) => c.lineTo(x * r, y * r));
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      c.lineWidth = r * 0.07;
      c.strokeStyle = INK;
      c.lineJoin = 'round';
      c.stroke();
    };
    // Paper mane.
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.62 + i * 0.13);
      poly(i % 2 ? core : accent, [[-0.3, 0], [-0.3 + Math.cos(a) * 1.15, Math.sin(a) * 1.15 + Math.sin(this.t * 10 + i) * 0.08], [-0.2 + Math.cos(a + 0.3) * 0.6, Math.sin(a + 0.3) * 0.6]]);
    }
    c.save();
    c.rotate(jaw);
    poly(accent, [[-0.4, 0.15], [0.85, 0.28], [0.95, 0.5], [0.1, 0.72], [-0.45, 0.5]]);
    poly('#fff', [[0.55, 0.28], [0.65, 0.08], [0.75, 0.28]]);
    c.restore();
    poly(main, [[-0.55, 0.25], [-0.6, -0.45], [-0.1, -0.75], [0.35, -0.42], [0.95, -0.35], [1.15, -0.05], [0.95, 0.16], [-0.1, 0.22]]);
    poly(core, [[-0.15, -0.68], [-0.5, -1.25], [0.12, -0.62]]);
    poly(core, [[-0.4, -0.55], [-0.95, -0.95], [-0.5, -0.35]]);
    poly('#fff', [[0.6, 0.14], [0.7, 0.36], [0.82, 0.13]]);
    disc(c, r * 0.12, -r * 0.24, r * 0.24, INK);
    disc(c, r * 0.12, -r * 0.24, r * 0.18, '#fff');
    disc(c, r * 0.17, -r * 0.23, r * 0.085, INK);
    disc(c, r * 0.95, -r * 0.18, r * 0.06, INK);
    c.restore();
  }
}
