/** Ultimates from the School of the Forge: gears, walls, serpents, volcanoes, rockets and one large fist. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded, smooth } from '../math';
import { brush, burst, disc, glow, lick, lightning, ring, speedLines, star4, swoosh, type Ctx, type V2 } from './draw';
import { INK, onTwos, step, type Stage } from './effect';
import { Finale } from './finale';
import { crescent, plates, shield } from './shapes';

/** Two giant gears roll in from the sides and chew. */
export class GrindingGears extends Finale {
  protected life = 3.2;
  protected shade = 0.55;
  protected beats = [0.55, 0.9, 1.25, 1.6, 2.05];
  protected at(i: number, s: Stage) {
    return { x: s.w / 2, y: s.h * (0.35 + (i % 3) * 0.12) };
  }
  private gear(c: Ctx, x: number, y: number, r: number, teeth: number, rot: number, fill: string, hub: string) {
    const outline = (g: number) => {
      c.beginPath();
      for (let i = 0; i < teeth * 4; i++) {
        const a = rot + ((i - 0.5) / (teeth * 4)) * TAU;
        const q = r * (i % 4 < 2 ? 1.14 : 0.94) + g;
        c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      c.closePath();
    };
    outline(r * 0.045);
    c.fillStyle = INK;
    c.fill();
    outline(0);
    c.fillStyle = fill;
    c.fill();
    ring(c, x, y, r * 0.78, r * 0.05, rgba(INK, 0.55));
    for (let i = 0; i < 5; i++) {
      const a = rot + (i / 5) * TAU;
      disc(c, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.17, INK);
      disc(c, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.13, hub);
    }
    disc(c, x, y, r * 0.24, INK);
    disc(c, x, y, r * 0.19, this.o.palette.core);
    swoosh(c, x, y, r * 0.86, -2.4, 1.3, r * 0.06, this.o.palette.core);
  }
  front(c: Ctx, s: Stage) {
    const { main, accent, core } = this.o.palette;
    const R = s.h * 0.4 * this.o.size;
    const k = easeOutBack(this.t / 0.5);
    const rot = onTwos(this.t, 20) * 2.6 + this.landed * 0.12;
    c.save();
    c.globalAlpha = this.a;
    glow(c, s.w / 2, s.h / 2, s.h * 0.9, main, 0.9);
    this.gear(c, s.w / 2 - lerp(s.w * 0.8, R * 1.06, k), s.h * 0.5, R, 14, rot, main, accent);
    this.gear(c, s.w / 2 + lerp(s.w * 0.8, R * 1.06, k), s.h * 0.5, R, 14, -rot + TAU / 28, '#8D93A8', '#4A4E69');
    this.gear(c, s.w / 2, s.h * lerp(-0.4, 0.02, k), R * 0.42, 9, -rot * 1.6, accent, main);
    this.gear(c, s.w / 2, s.h * lerp(1.4, 0.98, k), R * 0.42, 9, rot * 1.6, '#B9BFD0', accent);
    burst(c, s.w / 2, s.h / 2, s.h * 0.13 * clamp(this.t * 2), 12, step(this.t, 18), 0.4);
    c.fillStyle = core;
    c.fill();
    c.restore();
    if (this.t > 0.4 && this.a > 0.5) for (let i = 0; i < 3; i++) s.fx.add({ x: s.w / 2, y: s.h * rand(0.3, 0.7), vx: rand(-200, 200), vy: rand(-1100, 1100), color: i ? main : core, shape: 'streak', size: 11, life: 0.45, gravity: 900 });
  }
}

/** Walls, towers and shields rise around the caster. */
export class IronFortress extends Finale {
  protected life = 3.6;
  protected shade = 0.4;
  protected beats = [0.35, 0.75, 1.3];
  protected at(i: number, s: Stage) {
    return { x: s.w * [0.16, 0.84, 0.5][i], y: s.h * 0.85 };
  }
  private wall(c: Ctx, x: number, w: number, top: number, s: Stage, fill: string) {
    const n = Math.max(3, Math.round(w / (s.h * 0.075)));
    const u = w / n;
    c.beginPath();
    c.moveTo(x, s.h * 1.1);
    for (let i = 0; i < n; i++) {
      const y = i % 2 ? top + s.h * 0.055 : top;
      c.lineTo(x + i * u, y);
      c.lineTo(x + (i + 1) * u, y);
    }
    c.lineTo(x + w, s.h * 1.1);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = s.h * 0.012;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.stroke();
    // Riveted plates.
    c.lineWidth = s.h * 0.005;
    for (let y = top + s.h * 0.11; y < s.h; y += s.h * 0.12) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + w, y);
      c.stroke();
      for (let i = 0; i < n; i++) disc(c, x + (i + 0.5) * u, y + s.h * 0.02, s.h * 0.006, this.o.palette.main);
    }
    glow(c, x + w / 2, s.h * 1.05, w, this.o.palette.main, 0.45);
  }
  back(c: Ctx, s: Stage) {
    c.save();
    c.globalAlpha = this.a;
    glow(c, s.w / 2, s.h, s.w * 0.7, this.o.palette.main, 0.9);
    const k = easeOutBack((this.t - 0.75) / 0.5);
    this.wall(c, s.w * 0.24, s.w * 0.52, s.h * lerp(1.2, 0.3, k), s, '#5B6078');
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    [0, 1].forEach((i) => {
      const k = easeOutBack((this.t - i * 0.4) / 0.38);
      if (this.t < i * 0.4) return;
      const w = s.w * 0.19;
      const x = i ? s.w - w : 0;
      const top = s.h * lerp(1.2, 0.2, k);
      this.wall(c, x, w, top, s, i ? '#6F7590' : '#7A809C');
      disc(c, x + w / 2, top + s.h * 0.21, s.h * 0.055, INK);
      disc(c, x + w / 2, top + s.h * 0.21, s.h * 0.044, main);
      disc(c, x + w / 2, top + s.h * 0.21, s.h * 0.024, core);
    });
    const up = easeOut((this.t - 0.9) / 0.5);
    if (this.t > 0.9) {
      for (let i = 0; i < 6; i++) {
        const a = this.t * 1.6 + (i / 6) * TAU;
        const depth = Math.sin(a);
        shield(c, p.x + Math.cos(a) * s.h * 0.36 * up, p.y + depth * s.h * 0.1, s.h * (0.075 + depth * 0.02) * this.o.size, 0.6, this.o.palette);
      }
    }
    const u = this.since(2);
    if (u > 0 && u < 0.8) for (let i = 0; i < 2; i++) ring(c, p.x, p.y, s.h * (0.2 + (u + i * 0.1) * 1.1), s.h * 0.03 * (1 - u / 0.8), i ? core : main);
    c.restore();
  }
}

/** A serpent of cinders coils up around the hand and lunges. */
export class CinderSerpent extends Finale {
  protected life = 3.5;
  protected shade = 0.65;
  protected beats = [0.6, 1.75];
  private spine(u: number, s: Stage): V2 {
    const p = this.o.anchor();
    const t = this.t - u;
    const lunge = smooth(1.35, 1.75, t);
    const a = t * 6.4;
    const q = s.h * lerp(0.42, 0.17, clamp(t / 1.3));
    const coil = { x: p.x + Math.cos(a) * q * 1.25, y: p.y + s.h * lerp(0.4, -0.22, clamp(t / 1.35)) + Math.sin(a) * q * 0.42 };
    const out = { x: p.x + this.o.dir * s.w * 0.36 * Math.min(1.25, 0.6 + Math.max(0, t - 1.35)), y: p.y - s.h * 0.08 + Math.sin(t * 9) * s.h * 0.05 };
    return { x: lerp(coil.x, out.x, lunge), y: lerp(coil.y, out.y, lunge) };
  }
  protected at(i: number, s: Stage) {
    return i ? this.spine(0, s) : this.o.anchor();
  }
  front(c: Ctx, s: Stage) {
    const { main, accent, core } = this.o.palette;
    const N = 34;
    const R = s.h * 0.062 * this.o.size;
    const pts = Array.from({ length: N }, (_, i) => this.spine(i * 0.034, s));
    const tt = onTwos(this.t, 20);
    c.save();
    c.globalAlpha = this.a;
    glow(c, pts[0].x, pts[0].y, R * 9, main, 0.9);
    for (let i = N - 1; i > 0; i--) {
      const q = pts[i];
      const n = pts[i - 1];
      const a = Math.atan2(n.y - q.y, n.x - q.x);
      const k = Math.sin(Math.PI * clamp(1 - i / N) * 0.62 + 0.12);
      for (const side of [-1, 1]) lick(c, q.x, q.y, a + Math.PI + side * 0.9, R * 3 * k, R * 1.1 * k, side * R * Math.sin(tt * 12 + i), i % 3 ? accent : main);
      disc(c, q.x, q.y, R * k * 1.18, INK);
      disc(c, q.x, q.y, R * k, i % 4 < 2 ? main : accent);
      disc(c, q.x + Math.sin(a) * R * 0.25, q.y - Math.cos(a) * R * 0.25, R * k * 0.5, core);
    }
    const h = pts[0];
    c.save();
    c.translate(h.x, h.y);
    c.rotate(Math.atan2(h.y - pts[2].y, h.x - pts[2].x));
    if (Math.abs(Math.atan2(h.y - pts[2].y, h.x - pts[2].x)) > Math.PI / 2) c.scale(1, -1);
    const gape = 0.18 + smooth(1.2, 1.7, this.t) * 0.38;
    for (const side of [1, -1]) {
      c.save();
      c.rotate(side * gape);
      for (const [g, fill] of [[R * 0.2, INK], [0, side > 0 ? accent : main]] as const) {
        c.beginPath();
        c.moveTo(-R * 1.1, 0);
        c.quadraticCurveTo(-R * 0.4, side * (R * 1.35 + g), R * 1.6, side * (R * 0.55 + g));
        c.lineTo(R * 2.6 + g, side * R * 0.1);
        c.lineTo(-R * 0.4, 0);
        c.closePath();
        c.fillStyle = fill;
        c.fill();
        c.strokeStyle = fill;
        c.lineWidth = g;
        if (g) c.stroke();
      }
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(R * 1.7, side * R * 0.2);
      c.lineTo(R * 2, -side * R * 0.55);
      c.lineTo(R * 2.25, side * R * 0.15);
      c.fill();
      if (side < 0) {
        disc(c, R * 0.35, -R * 0.62, R * 0.3, INK);
        disc(c, R * 0.38, -R * 0.62, R * 0.2, core);
        disc(c, R * 0.42, -R * 0.62, R * 0.08, INK);
      }
      c.restore();
    }
    c.restore();
    c.restore();
  }
}

/** The floor opens into a mountain of slag, and it goes up. */
export class ForgeEruption extends Finale {
  protected life = 3.7;
  protected shade = 0.55;
  protected beats = [0.75, 1.15, 1.6];
  protected at(_i: number, s: Stage) {
    return { x: s.w / 2, y: s.h * 0.6 };
  }
  protected blow(i: number, at: V2, s: Stage) {
    for (let k = 0; k < 18; k++) s.fx.add({ x: at.x + rand(-40, 40), y: at.y, vx: rand(-900, 900), vy: rand(-1700, -700), gravity: 1700, drag: 0.2, color: k % 2 ? '#4A2A22' : this.o.palette.main, shape: 'pebble', size: rand(12, 30) * (i === 2 ? 1.3 : 1), life: 1.6 });
  }
  front(c: Ctx, s: Stage) {
    const { main, accent, core } = this.o.palette;
    const k = easeOutBack(this.t / 0.6);
    const top = s.h * lerp(1.15, 0.62, k);
    const w = s.w * 0.36 * this.o.size;
    const x = s.w / 2;
    const tt = onTwos(this.t, 18);
    const out = clamp((this.t - 0.7) / 0.25);
    c.save();
    c.globalAlpha = this.a;
    glow(c, x, top, s.h * (0.5 + out * 0.6), main, 1);
    if (out) {
      // Fountain of melt behind the rim.
      for (const [g, fill] of [[1.25, INK], [1, accent], [0.8, main], [0.45, core]] as const) {
        for (let i = -4; i <= 4; i++) lick(c, x + i * w * 0.05, top + s.h * 0.06, -Math.PI / 2 + i * 0.16 + Math.sin(tt * 13 + i) * 0.05, s.h * (0.85 - Math.abs(i) * 0.1) * out * (0.85 + 0.15 * Math.sin(tt * 17 + i * 2)) * (0.75 + g * 0.25), w * 0.16 * g, Math.sin(tt * 9 + i) * w * 0.12, fill);
      }
    }
    for (let i = 0; i < 9; i++) {
      const r = seeded(i + 61);
      const u = (this.t * 0.5 + r()) % 1;
      const q = s.h * (0.07 + u * 0.12);
      const px = x + (r() - 0.5) * s.w * 0.7 * (0.4 + u);
      const py = top - s.h * (0.2 + u * 0.5);
      c.globalAlpha = this.a * out * (1 - u);
      disc(c, px, py, q * 1.07, INK);
      disc(c, px, py, q, '#3A2430');
      disc(c, px - q * 0.2, py - q * 0.25, q * 0.6, '#5E3A3F');
    }
    c.globalAlpha = this.a;
    const cone = (g: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(x - w * 1.25 - g, s.h * 1.1);
      c.quadraticCurveTo(x - w * 0.42 - g, s.h * 0.98, x - w * 0.24 - g, top - g);
      c.lineTo(x - w * 0.1, top + s.h * 0.035);
      c.lineTo(x + w * 0.08, top + s.h * 0.01);
      c.lineTo(x + w * 0.24 + g, top - g);
      c.quadraticCurveTo(x + w * 0.42 + g, s.h * 0.98, x + w * 1.25 + g, s.h * 1.1);
      c.closePath();
      c.fill();
    };
    cone(s.h * 0.012, INK);
    cone(0, '#3B2028');
    for (let i = 0; i < 6; i++) {
      const r = seeded(i + 8);
      const a = { x: x + (i - 2.5) * w * 0.07, y: top + s.h * 0.02 };
      const b = { x: x + (i - 2.5) * w * 0.36, y: s.h * 1.05 };
      const line = Array.from({ length: 7 }, (_, j) => ({ x: lerp(a.x, b.x, Math.pow(j / 6, 1.6)) + (r() - 0.5) * w * 0.05, y: lerp(a.y, b.y, (j / 6) * Math.max(0.2, out)) }));
      brush(c, line, s.h * 0.03, main);
      brush(c, line, s.h * 0.013, core);
    }
    c.restore();
  }
}

/** Shells climb from the bottom edge and open into five different flowers. */
export class NightOfFireworks extends Finale {
  protected life = 4;
  protected shade = 0.82;
  protected beats = [0.55, 0.95, 1.35, 1.75, 2.3];
  private static SPOTS: [number, number, number, string][] = [[0.24, 0.3, 0.26, '#FF3D81'], [0.76, 0.26, 0.28, '#FFD600'], [0.42, 0.5, 0.22, '#38E1FF'], [0.86, 0.54, 0.22, '#7CFF6B'], [0.5, 0.32, 0.44, '#FF8A3D']];
  protected at(i: number, s: Stage) {
    const [x, y] = NightOfFireworks.SPOTS[i];
    return { x: x * s.w, y: y * s.h };
  }
  front(c: Ctx, s: Stage) {
    const { core } = this.o.palette;
    c.save();
    c.globalAlpha = this.a;
    NightOfFireworks.SPOTS.forEach(([, , size, color], i) => {
      const at = this.at(i, s);
      const u = this.since(i);
      if (u < 0) {
        const k = clamp((u + 0.5) / 0.5);
        if (!k) return;
        const y = lerp(s.h * 1.05, at.y, easeOut(k));
        brush(c, [{ x: at.x, y: y + s.h * 0.2 }, { x: at.x + Math.sin(k * 20) * 4, y: y + s.h * 0.1 }, { x: at.x, y }], s.h * 0.022, color, 0.9);
        disc(c, at.x, y, s.h * 0.012, core);
        return;
      }
      const R = s.h * size * easeOut(u / 0.55) * this.o.size;
      const fade = clamp(1.5 - u * 0.95);
      if (!fade) return;
      c.save();
      c.globalAlpha = this.a * fade;
      glow(c, at.x, at.y, R * 2, color, 0.8 * clamp(1 - u));
      const n = 14 + i * 3;
      for (let ringNo = 0; ringNo < 3; ringNo++) {
        const q = R * (1 - ringNo * 0.32);
        for (let j = 0; j < n; j++) {
          const a = ((j + ringNo * 0.5) / n) * TAU;
          const sag = u * u * s.h * 0.09;
          const wob = i === 1 ? 0.72 + 0.28 * Math.abs(Math.cos(a * 2.5)) : i === 3 ? 0.8 + 0.2 * Math.cos(a * 6) : 1;
          const x = at.x + Math.cos(a) * q * wob;
          const y = at.y + Math.sin(a) * q * wob + sag;
          const ink = ringNo === 1 ? core : color;
          if (i % 2) {
            star4(c, x, y, s.h * 0.02 * fade, u * 4);
            c.fillStyle = ink;
            c.fill();
          } else brush(c, [{ x: lerp(at.x, x, 0.45), y: lerp(at.y, y - sag, 0.45) }, { x: lerp(at.x, x, 0.8), y: lerp(at.y, y, 0.8) }, { x, y }], s.h * 0.016 * fade, ink, 0.85);
          if (i === 4) disc(c, x, y, s.h * 0.009, core);
        }
      }
      c.restore();
    });
    c.restore();
  }
}

/** A fist the size of a house, straight down. */
export class IronColossus extends Finale {
  protected life = 3.2;
  protected shade = 0.6;
  protected beats = [1.05];
  protected at(_i: number, s: Stage) {
    return { x: s.w / 2, y: s.h * 0.82 };
  }
  protected blow(_i: number, at: V2, s: Stage) {
    s.fx.explode(at.x, at.y, 34, s.h * 1.7, ['#5B6078', '#3A3D52', this.o.palette.main], 'pebble', 24, 1.5);
    s.hitstop(0.14);
  }
  front(c: Ctx, s: Stage) {
    const { main, accent, core } = this.o.palette;
    const u = this.since(0);
    const fall = Math.pow(clamp((this.t - 0.55) / 0.5), 3);
    const wind = easeOut(this.t / 0.5);
    const S = s.h * 0.3 * this.o.size;
    const y = lerp(lerp(-s.h * 0.6, s.h * 0.1, wind), s.h * 0.56, fall) + (u > 0 ? Math.sin(clamp(u / 0.2) * Math.PI) * -s.h * 0.03 : 0);
    const x = s.w / 2;
    c.save();
    c.globalAlpha = this.a;
    if (u > 0) {
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + ((i + 0.5) / 9) * Math.PI;
        lightning(c, { x, y: s.h * 0.86 }, { x: x + Math.cos(a) * s.w * 0.55, y: s.h * 0.86 + Math.sin(a) * s.h * 0.4 * (i % 2 ? 0.4 : 1) }, { spread: s.h * 0.1, width: 7, color: main, core, seed: i + 12, branches: 2, ink: INK });
      }
      speedLines(c, s.w, s.h, { x, y: s.h * 0.8 }, { count: 110, inner: s.h * 0.55, color: core, seed: step(this.t), alpha: 0.6 * clamp(1.3 - u) });
    } else if (fall > 0) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) brush(c, [{ x: x + side * S * (0.5 + i * 0.3), y: -s.h * 0.1 }, { x: x + side * S * (0.52 + i * 0.3), y: y * 0.4 }, { x: x + side * S * (0.5 + i * 0.3), y: y - S * 0.5 }], S * 0.12, i % 2 ? core : main);
    glow(c, x, y, S * 3, main, 0.8);
    c.lineJoin = 'round';
    const box = (bx: number, by: number, w: number, h: number, r: number, fill: string) => {
      c.beginPath();
      c.roundRect(x + bx * S, y + by * S, w * S, h * S, r * S);
      c.fillStyle = fill;
      c.fill();
      c.lineWidth = S * 0.055;
      c.strokeStyle = INK;
      c.stroke();
    };
    // Forearm, cuff, back of the hand, then four knuckles pointing down and the thumb across them.
    box(-0.55, -4, 1.1, 3.2, 0.1, accent);
    box(-0.78, -1.5, 1.56, 0.52, 0.12, main);
    box(-0.95, -1.05, 1.9, 1.3, 0.24, '#6F7590');
    for (let i = 0; i < 4; i++) {
      box(-0.97 + i * 0.49, 0.0, 0.47, 0.82, 0.18, i % 2 ? '#8D93A8' : '#7F859E');
      disc(c, x + (-0.735 + i * 0.49) * S, y + 0.12 * S, S * 0.09, INK);
      disc(c, x + (-0.735 + i * 0.49) * S, y + 0.12 * S, S * 0.06, main);
    }
    box(-1.12, -0.28, 1.35, 0.42, 0.2, '#9AA0B5');
    swoosh(c, x, y - S * 0.35, S * 0.75, -2.7, 1.1, S * 0.08, core);
    for (let i = 0; i < 3; i++) disc(c, x + (i - 1) * S * 0.5, y - S * 1.24, S * 0.07, core);
    if (u > 0 && u < 0.7) for (let i = 0; i < 3; i++) swoosh(c, x, s.h * 0.86, s.h * (0.3 + (u + i * 0.08) * 1.2), Math.PI, Math.PI, s.h * 0.05 * (1 - u / 0.7), i % 2 ? core : main, { flat: 0.34 });
    c.restore();
  }
}

/** Sun and moon come from opposite sides and lock into one ring. */
export class DayMeetsNight extends Finale {
  protected life = 3.6;
  protected shade = 0.5;
  protected beats = [1.2, 1.7];
  protected at(_i: number, s: Stage) {
    return { x: s.w / 2, y: s.h * 0.46 };
  }
  back(c: Ctx, s: Stage) {
    const { main, accent } = this.o.palette;
    const k = easeOut(this.t / 0.5);
    c.save();
    c.globalAlpha = this.a * 0.9;
    // Half the sky is day, half is night, along a slanted edge.
    const half = (dir: 1 | -1, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      const e = s.w / 2 - dir * (1 - k) * s.w * 0.7;
      c.moveTo(e + s.h * 0.2, 0);
      c.lineTo(e - s.h * 0.2, s.h);
      c.lineTo(dir < 0 ? -s.w : s.w * 2, s.h);
      c.lineTo(dir < 0 ? -s.w : s.w * 2, 0);
      c.fill();
    };
    half(-1, '#FFB25B');
    half(1, '#150A3A');
    for (let i = 0; i < 9; i++) brush(c, [{ x: 0, y: s.h * i * 0.13 }, { x: s.w * 0.2, y: s.h * (i * 0.13 + 0.02) }, { x: s.w * 0.4 * k, y: s.h * i * 0.13 }], s.h * 0.03, i % 2 ? '#FFD08A' : main);
    for (let i = 0; i < 30; i++) {
      const r = seeded(i + 88);
      star4(c, s.w * (0.58 + r() * 0.42), r() * s.h, s.h * 0.011 * k, 0);
      c.fillStyle = i % 4 ? '#ffffff' : accent;
      c.fill();
    }
    c.restore();
  }
  front(c: Ctx, s: Stage) {
    const { main, accent, core } = this.o.palette;
    const at = this.at(0, s);
    const R = s.h * 0.2 * this.o.size;
    const meet = Math.pow(clamp(this.t / 1.2), 2);
    const gap = s.w * 0.44 * (1 - meet);
    const u = this.since(0);
    const tt = onTwos(this.t);
    c.save();
    c.globalAlpha = this.a;
    if (u > 0) {
      const k = easeOutBack(u / 0.4);
      speedLines(c, s.w, s.h, at, { count: 110, inner: s.h * 0.5, color: core, seed: step(this.t), alpha: 0.6 * clamp(1.9 - u) });
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU + tt * 0.4;
        const len = R * (0.75 + 0.35 * Math.sin(i * 2 + tt * 8)) * k;
        lick(c, at.x + Math.cos(a) * R * 1.35, at.y + Math.sin(a) * R * 1.35, a + 0.2, len * 1.12, R * 0.3, R * 0.15, INK);
        lick(c, at.x + Math.cos(a) * R * 1.35, at.y + Math.sin(a) * R * 1.35, a + 0.2, len, R * 0.22, R * 0.12, Math.cos(a) < 0 ? main : accent);
      }
      disc(c, at.x, at.y, R * 1.5 * k, INK);
      c.save();
      c.beginPath();
      c.arc(at.x, at.y, R * 1.42 * k, 0, TAU);
      c.clip();
      c.fillStyle = main;
      c.fillRect(at.x - R * 2, at.y - R * 2, R * 2, R * 4);
      c.fillStyle = '#2A1670';
      c.fillRect(at.x, at.y - R * 2, R * 2, R * 4);
      c.restore();
      crescent(c, at.x, at.y, R * 1.02 * k, 0.8, tt * 1.6, core, main, '#1A0B45');
    }
    if (u < 0.15) {
      const sun = { x: at.x - gap, y: at.y };
      glow(c, sun.x, sun.y, R * 3, main, 1);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + this.t * 1.2;
        lick(c, sun.x + Math.cos(a) * R * 0.95, sun.y + Math.sin(a) * R * 0.95, a, R * 0.6, R * 0.38, 0, INK);
        lick(c, sun.x + Math.cos(a) * R * 0.95, sun.y + Math.sin(a) * R * 0.95, a, R * 0.5, R * 0.28, 0, i % 2 ? core : main);
      }
      disc(c, sun.x, sun.y, R * 1.06, INK);
      disc(c, sun.x, sun.y, R, main);
      disc(c, sun.x, sun.y, R * 0.72, core);
      const moon = { x: at.x + gap, y: at.y };
      glow(c, moon.x, moon.y, R * 3, accent, 1);
      disc(c, moon.x, moon.y, R * 1.06, INK);
      crescent(c, moon.x, moon.y, R, 0.45, Math.PI, '#EDE6FF', accent, '#150A3A');
    }
    plates(c, at.x, at.y, R * 2.3 * clamp(u * 3), 12, this.t, 0.8, this.o.palette, 0.9);
    c.restore();
  }
}
