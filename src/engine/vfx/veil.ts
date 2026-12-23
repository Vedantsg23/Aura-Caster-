/** The Veil school: moon, bell, ink, stag and lanterns. Oboro's techniques. */
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded, smooth } from '../math';
import { disc, glow, speedLines, star4, swoosh, type Ctx } from './draw';
import { Effect, INK, onTwos, step, strike, type Stage } from './effect';
import { antler, bell, crescent, lantern, petalRing, reeds, splat, sumi } from './shapes';

/** Night falls behind the caster and the moon goes out. */
export class MoonlessCourt extends Effect {
  protected life = 3.4;
  protected out = 0.6;

  protected enter(s: Stage) {
    const { x, y } = this.o.anchor();
    strike(s, { x, y }, this.o.palette.main, 0.12);
    s.shake(18);
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.66 * this.a * smooth(0, 0.4, this.t));
    if (Math.random() < 0.35) {
      // Black petals drift across the court.
      s.fx.add({ x: rand(0, s.w), y: -10, vx: rand(-90, 40), vy: rand(80, 210), color: Math.random() < 0.7 ? INK : this.o.palette.accent, shape: 'shard', size: rand(6, 14), life: 2.4, drag: 0.1 });
    }
  }
  back(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const x = p.body.x;
    const y = p.body.hasFace ? p.body.top + p.body.head * 0.42 : p.y - p.s;
    const open = easeOut(this.t / 0.55);
    const R = s.h * 0.4 * this.o.size * easeOutBack(this.t / 0.5);
    c.save();
    c.globalAlpha = this.a;
    // The sky comes down like a painted screen.
    c.beginPath();
    c.rect(0, 0, s.w, s.h * open);
    c.clip();
    const g = c.createLinearGradient(0, 0, 0, s.h);
    g.addColorStop(0, '#07051A');
    g.addColorStop(0.55, '#221052');
    g.addColorStop(1, '#6A1D6E');
    c.fillStyle = g;
    c.fillRect(0, 0, s.w, s.h);
    for (let i = 0; i < 46; i++) {
      const r = seeded(i + 3);
      c.fillStyle = i % 5 ? '#ffffff' : accent;
      star4(c, r() * s.w, r() * s.h * 0.7, s.h * (0.004 + r() * 0.012) * (0.7 + 0.3 * Math.sin(this.t * 6 + i)), 0);
      c.fill();
    }
    // Long clouds, cut flat like paper.
    for (let i = 0; i < 6; i++) {
      const r = seeded(i + 44);
      const cx = ((r() * 1.4 + onTwos(this.t, 12) * 0.05 * (i % 2 ? 1 : -1)) % 1.4 - 0.2) * s.w;
      const cy = s.h * (0.16 + i * 0.12);
      const w = s.w * (0.14 + r() * 0.16);
      const hh = s.h * 0.018;
      c.fillStyle = i % 2 ? '#32176B' : '#4A1D74';
      for (const [dx, dy, k] of [[0, 0, 1], [0.24, -1.9, 0.6], [-0.2, 1.9, 0.7]]) {
        c.beginPath();
        c.roundRect(cx + dx * w - (w * k) / 2, cy + dy * hh, w * k, hh * 2, hh);
        c.fill();
      }
    }
    // The shadow slides over the moon and leaves a sliver of light.
    const cover = smooth(0.35, 1.25, this.t);
    glow(c, x, y, R * 2.3, main, 0.85);
    for (let i = 0; i < 9; i++) {
      const r = seeded(i + 11);
      swoosh(c, x, y, R * (1.1 + r() * 0.34), r() * TAU + onTwos(this.t) * (0.7 + r() * 0.5), 0.9 + r() * 1.2, R * 0.09 * cover, i % 2 ? accent : main, { grow: 0.08 });
    }
    disc(c, x, y, R * 1.03, INK);
    crescent(c, x, y, R, cover, -0.62, core, '#C9B6E8', '#0B0620');
    reeds(c, s.w, s.h, this.t, '#07051A', 0.34);
    c.restore();
  }
  front(c: Ctx) {
    const { x, y, s } = this.o.anchor();
    c.save();
    c.globalAlpha = this.a;
    glow(c, x, y, s * 1.7, this.o.palette.accent, 0.5 + 0.15 * Math.sin(this.t * 9));
    for (let i = 0; i < 5; i++) {
      const a = this.t * 1.6 + (i / 5) * TAU;
      const q = { x: x + Math.cos(a) * s * 1.7, y: y + Math.sin(a) * s * 1.7 };
      disc(c, q.x, q.y, s * 0.17, INK);
      crescent(c, q.x, q.y, s * 0.13, i / 4, a, this.o.palette.core, this.o.palette.accent, INK);
    }
    c.restore();
  }
}

/** A great bell hangs over the hand and is struck three times. */
export class DuskBell extends Effect {
  protected life = 2.9;
  protected out = 0.4;
  private static STRIKES = [0.32, 1.05, 1.78];
  private rung = 0;

  protected tick(_dt: number, s: Stage) {
    const { x, y } = this.o.anchor();
    s.dim(0.35 * this.a);
    if (this.rung < DuskBell.STRIKES.length && this.t >= DuskBell.STRIKES[this.rung]) {
      const first = this.rung === 0;
      this.rung++;
      if (first) strike(s, { x, y }, this.o.palette.main, 0.13);
      s.impact('chroma', first ? 0.24 : 0.12);
      s.shake(first ? 36 : 18);
      s.pulse(x, y, this.o.palette.main, first ? 5 : 3.4);
      s.fx.explode(x, y, first ? 40 : 18, s.h * 1.5, [this.o.palette.main, this.o.palette.core, INK], 'shard', s.h * 0.02, 0.8);
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const H = Math.min(p.s * 4, s.h * 0.44) * this.o.size;
    const drop = easeOutBack(this.t / 0.3);
    const cx = p.x;
    const cy = p.y - p.s * 0.6;
    const since = this.rung ? this.t - DuskBell.STRIKES[this.rung - 1] : 9;
    const swing = Math.sin(since * 13) * 0.34 * Math.exp(-since * 2.1) * (this.rung % 2 ? 1 : -1);
    c.save();
    c.globalAlpha = this.a;
    // Sound opens as rings of petals.
    for (let i = 0; i < this.rung; i++) {
      const age = this.t - DuskBell.STRIKES[i];
      for (let k = 0; k < 3; k++) {
        const u = clamp((age - k * 0.1) / 1.05);
        if (u <= 0 || u >= 1) continue;
        const r = s.h * lerp(0.1, 0.78, easeOut(u));
        const w = s.h * 0.03 * (1 - u);
        petalRing(c, cx, cy, r, w * 1.7, rgba(INK, 0.9 * (1 - u)), 12, u * 0.5 + k * 0.26);
        petalRing(c, cx, cy, r, w, rgba([main, core, accent][k], 1 - u), 12, u * 0.5 + k * 0.26);
      }
    }
    glow(c, cx, cy, H * 1.3, main, 0.7);
    bell(c, cx, cy - H * 0.62 - (1 - drop) * s.h * 0.5, H, swing, this.o.palette);
    if (since < 0.25) speedLines(c, s.w, s.h, { x: cx, y: cy }, { count: 80, inner: s.h * 0.4, color: core, seed: step(this.t, 16), alpha: 0.7 * (1 - since / 0.25), width: 0.02 });
    c.restore();
  }
}

/** The fist lands and the picture itself is splashed and slashed with ink. */
export class InkBreaker extends Effect {
  protected life = 1.35;
  protected out = 0.3;
  protected maxHold = 1.2;

  protected enter(s: Stage) {
    const { x, y, s: palm } = this.o.anchor();
    s.impact('border', 0.24);
    strike(s, { x, y }, this.o.palette.main, 0.14);
    s.shake(36);
    s.pulse(x, y, this.o.palette.main, 3);
    s.fx.explode(x, y, 46, s.h * 1.9, [INK, INK, this.o.palette.main], 'dot', palm * 0.17, 0.8);
    for (let i = 0; i < 16; i++) s.fx.add({ x: x + rand(-1, 1) * s.h * 0.4, y: y + rand(-0.6, 0.3) * s.h * 0.5, vy: rand(40, 260), gravity: 900, color: INK, shape: 'dot', size: palm * rand(0.05, 0.13), life: 1 });
  }
  front(c: Ctx, s: Stage) {
    const { x, y, s: palm } = this.o.anchor();
    const { main, core } = this.o.palette;
    const k = easeOutBack(this.t / 0.13);
    const reach = s.h * 0.62 * this.o.size;
    c.save();
    c.globalAlpha = this.a;
    glow(c, x, y, palm * 4, main, 0.7);
    // Three loaded strokes cross at the knuckles, each a few frames after the last.
    [[-0.5, 1, 11], [0.62, 0.86, 23], [2.72, 0.7, 37]].forEach(([a, l, seed], i) => {
      const from = { x: x - Math.cos(a) * reach * l, y: y - Math.sin(a) * reach * l };
      const to = { x: x + Math.cos(a) * reach * l * 1.15, y: y + Math.sin(a) * reach * l * 1.15 };
      const show = easeOut((this.t - 0.03 - i * 0.05) / 0.16);
      sumi(c, from, to, palm * 0.98, palm * (i - 1) * 0.5, seed, show, main);
      sumi(c, from, to, palm * 0.72, palm * (i - 1) * 0.5, seed, show, INK);
    });
    splat(c, x, y, palm * 2.15 * k, 5, main);
    splat(c, x, y, palm * 1.95 * k, 5, INK);
    // Bare paper shows through where the ink tore.
    c.strokeStyle = core;
    c.lineJoin = 'miter';
    for (let i = 0; i < 7; i++) {
      const r = seeded(i + 71);
      const a = (i / 7) * TAU + r() * 0.5;
      const len = palm * (1.1 + r() * 1.3) * k;
      c.lineWidth = palm * 0.07 * this.a;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * palm * 0.3, y + Math.sin(a) * palm * 0.3);
      c.lineTo(x + Math.cos(a + 0.16) * len * 0.5, y + Math.sin(a + 0.16) * len * 0.5);
      c.lineTo(x + Math.cos(a - 0.05) * len * 0.62, y + Math.sin(a - 0.05) * len * 0.62);
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.stroke();
    }
    disc(c, x, y, palm * 0.34 * k, core);
    speedLines(c, s.w, s.h, { x, y }, { count: 90, inner: s.h * 0.42, color: INK, seed: step(this.t, 15) + 9, alpha: 0.8 * clamp(1 - this.t * 1.4), width: 0.03 });
    c.restore();
  }
}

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
