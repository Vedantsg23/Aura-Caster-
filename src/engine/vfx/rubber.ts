/** Stretching punches: the caster's own arm turns to rubber and carries the fist across the room. */
import { TAU, clamp, easeOut, lerp, rand, rgba, seeded, smooth } from '../math';
import { burst, disc, glow, lick, ring, speedLines, swoosh, windLines, type Ctx, type V2 } from './draw';
import { Effect, INK, onTwos, step, strike, type Anchor, type EffectOptions, type Stage } from './effect';
import { Finale } from './finale';

const SKIN = '#F1C7A5';
const SHADE = rgba('#5A1E2A', 0.3);
const LIGHT = rgba('#FFFFFF', 0.34);

/** The way the fist points, kept on the side the punch has to go. */
export function aimOf(p: Pick<Anchor, 'wrist' | 'knuckle'>, dir: 1 | -1): number {
  const dx = p.knuckle.x - p.wrist.x;
  const dy = p.knuckle.y - p.wrist.y;
  const flat = Math.hypot(dx, dy) < 1 || dx * dir < Math.abs(dy) * 0.5;
  const rise = flat ? 0 : clamp(Math.atan2(dy, dx * dir), -0.6, 0.6);
  return dir > 0 ? rise : Math.PI - rise;
}

/** How far a punch can go before it leaves the picture. */
function reachOf(from: V2, angle: number, s: Stage, margin: number) {
  const cx = Math.cos(angle);
  const cy = Math.sin(angle);
  const x = cx > 0 ? (s.w - margin - from.x) / cx : (margin - from.x) / Math.min(cx, -1e-3);
  const y = cy > 0.01 ? (s.h - margin - from.y) / cy : cy < -0.01 ? (margin - from.y) / cy : Infinity;
  return clamp(Math.min(x, y), margin * 1.6, s.w * 0.66);
}

/** A pulled rubber arm: thick at both ends, thin in the middle, with a wave running down it. */
function arm(c: Ctx, from: V2, to: V2, r: number, skin: string, wave: number, t: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const thin = lerp(1, 0.5, clamp(len / (r * 14)));
  const n = 26;
  const at = Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const bend = Math.sin(u * Math.PI) * Math.sin(u * 9 - t * 26) * wave;
    // The bulge at the start swallows the real fist.
    const w = r * lerp(lerp(1.22, thin, smooth(r * 1.6, r * 4, u * len)), 0.8, smooth(0.8, 1, u)) * Math.sqrt(clamp(0.25 + (u * len) / (r * 0.7)));
    return { x: from.x + dx * u + nx * bend, y: from.y + dy * u + ny * bend, w };
  });
  const tube = (top: number, bottom: number, fill: string) => {
    c.beginPath();
    for (const q of at) c.lineTo(q.x + nx * q.w * top, q.y + ny * q.w * top);
    for (let i = n; i >= 0; i--) c.lineTo(at[i].x + nx * at[i].w * bottom, at[i].y + ny * at[i].w * bottom);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
  // The lit side is the upper one, whichever way the arm points.
  const up = ny > 0 ? -1 : 1;
  c.save();
  c.lineJoin = 'round';
  tube(1, -1, skin);
  c.lineWidth = r * 0.17;
  c.strokeStyle = INK;
  c.stroke();
  tube(1, -1, skin);
  tube(-up * 0.98, -up * 0.3, SHADE);
  tube(up * 0.72, up * 0.44, LIGHT);
  // A few short creases slide toward the fist, so the pull can be seen.
  c.strokeStyle = rgba(INK, 0.4);
  c.lineCap = 'round';
  c.lineWidth = r * 0.07;
  for (let i = 0; i < 4; i++) {
    const u = 0.25 + ((i / 4 + t * 0.8) % 1) * 0.6;
    const q = at[Math.round(u * n)];
    const side = i % 2 ? 0.55 : -0.2;
    c.beginPath();
    c.moveTo(q.x + nx * q.w * side, q.y + ny * q.w * side);
    c.lineTo(q.x + nx * q.w * side + (dx / len) * r * 1.1, q.y + ny * q.w * side + (dy / len) * r * 1.1);
    c.stroke();
  }
  c.restore();
}

/** Turns the page so that a hand drawn pointing right points along `angle`, never upside down. */
function facing(c: Ctx, x: number, y: number, r: number, angle: number, squash = 1) {
  c.translate(x, y);
  c.rotate(angle);
  if (Math.cos(angle) < 0) c.scale(1, -1);
  c.scale(r * squash, r / squash);
  c.lineJoin = 'round';
}
function part(c: Ctx, skin: string, x: number, y: number, w: number, h: number, q: number, line = 0.12) {
  c.beginPath();
  c.roundRect(x, y, w, h, q);
  c.lineWidth = line * 2;
  c.strokeStyle = INK;
  c.stroke();
  c.fillStyle = skin;
  c.fill();
}

/** A big cartoon fist, knuckles first. `r` is half its height. */
function fist(c: Ctx, x: number, y: number, r: number, angle: number, skin: string, squash = 1) {
  c.save();
  facing(c, x, y, r, angle, squash);
  part(c, skin, -1.1, -0.92, 1.5, 1.86, 0.5);
  c.fillStyle = SHADE;
  c.beginPath();
  c.roundRect(-1.08, 0.42, 1.3, 0.5, 0.3);
  c.fill();
  // Four curled fingers stacked at the front.
  for (let i = 0; i < 4; i++) {
    const top = -1 + i * 0.5;
    const out = [0.92, 1, 0.94, 0.8][i];
    part(c, skin, -0.02, top, out, 0.5, 0.21, 0.09);
    c.fillStyle = SHADE;
    c.beginPath();
    c.roundRect(0.02, top + 0.31, out - 0.08, 0.18, 0.09);
    c.fill();
    c.fillStyle = LIGHT;
    c.beginPath();
    c.ellipse(out - 0.24, top + 0.15, 0.13, 0.07, 0, 0, TAU);
    c.fill();
  }
  // Thumb folded across them.
  c.save();
  c.rotate(-0.22);
  part(c, skin, -0.62, 0.1, 1.16, 0.46, 0.22, 0.09);
  c.fillStyle = LIGHT;
  c.beginPath();
  c.roundRect(0.16, 0.18, 0.28, 0.2, 0.09);
  c.fill();
  c.restore();
  c.restore();
}

/** An open hand bent back at the wrist, heel first. `flip` turns the fingers down for the lower hand of a double strike. */
function palm(c: Ctx, x: number, y: number, r: number, angle: number, skin: string, flip: 1 | -1) {
  c.save();
  facing(c, x, y, r, angle);
  c.scale(1, flip);
  // Far fingers peek out behind the near one, all leaning back a little.
  for (let i = 2; i >= 0; i--) {
    c.save();
    c.translate(0.06 + i * 0.16, -0.5);
    c.rotate(-0.16 + i * 0.16);
    part(c, skin, -0.25, -1.5 + i * 0.1, 0.5, 1.7, 0.25, 0.09);
    c.fillStyle = SHADE;
    c.beginPath();
    c.roundRect(-0.23, -1.3 + i * 0.1, 0.16, 1.2, 0.08);
    c.fill();
    c.restore();
  }
  part(c, skin, -0.62, -0.74, 1.16, 1.36, 0.4);
  c.fillStyle = SHADE;
  c.beginPath();
  c.roundRect(-0.6, 0.2, 1.08, 0.4, 0.2);
  c.fill();
  c.save();
  c.translate(0.1, -0.05);
  c.rotate(-0.5);
  part(c, skin, -0.2, -0.22, 0.98, 0.42, 0.2, 0.09);
  c.restore();
  c.restore();
}

/** Smack: a star of ink and colour with a shock ring squashed against the wall it hit. */
function smack(c: Ctx, at: V2, r: number, angle: number, age: number, o: EffectOptions, seed: number) {
  if (age < 0 || age > 0.42) return;
  const k = age / 0.42;
  const { main, core } = o.palette;
  c.save();
  c.globalAlpha *= 1 - k * k;
  for (const [q, fill] of [[1.24, INK], [1.12, main], [0.74, core]] as const) {
    burst(c, at.x, at.y, r * q * (1.5 + k * 1.3), 12, seed, 0.5);
    c.fillStyle = fill;
    c.fill();
  }
  for (let i = 0; i < 2; i++) swoosh(c, at.x, at.y, r * (2.2 + k * 3 + i), angle - 2, 4, r * 0.3 * (1 - k), i ? core : INK, { flat: 0.42, tilt: angle + Math.PI / 2, belly: 0.5 });
  c.restore();
}

const skinOf = (o: EffectOptions) => o.skin ?? SKIN;

/** One fist, straight out of the caster's own hand and back again. */
export class RubberPistol extends Effect {
  protected life = 1.25;
  protected out = 0.2;
  protected maxHold = 1.7;
  private static GO = 0.12;
  private static HIT = 0.27;
  private hit = false;

  /** Share of the full reach: a coil, a shot with overshoot, a quiver, then the snap home. */
  private get reach() {
    const { GO, HIT } = RubberPistol;
    if (this.t < GO) return 0;
    const shot = this.t < HIT ? easeOut((this.t - GO) / (HIT - GO)) : 1 + Math.sin((this.t - HIT) * 34) * 0.05 * Math.exp(-(this.t - HIT) * 5);
    return shot * this.a * this.a;
  }
  private line(s: Stage) {
    const p = this.o.anchor();
    const angle = aimOf(p, this.o.dir);
    const r = p.s * 0.52;
    const R = p.s * lerp(0.62, 1.12, clamp(this.reach)) * this.o.size;
    const from = { x: p.wrist.x, y: p.wrist.y };
    const L = lerp(p.s * 0.9, reachOf(p.knuckle, angle, s, p.s * 1.6), this.reach);
    return { p, angle, r, R, from, to: { x: from.x + Math.cos(angle) * L, y: from.y + Math.sin(angle) * L } };
  }
  protected enter(s: Stage) {
    const p = this.o.anchor();
    s.fx.explode(p.x, p.y, 16, p.s * 9, ['#ffffff', this.o.palette.main], 'streak', p.s * 0.1, 0.35);
    s.shake(10);
  }
  protected tick(_dt: number, s: Stage) {
    s.dim(0.3 * this.a);
    if (!this.hit && this.t >= RubberPistol.HIT) {
      this.hit = true;
      const { to } = this.line(s);
      strike(s, to, this.o.palette.main, 0.1);
      s.shake(38);
      s.pulse(to.x, to.y, this.o.palette.main, 4);
      s.fx.explode(to.x, to.y, 30, s.h * 1.5, ['#ffffff', this.o.palette.main, this.o.palette.accent], 'streak', s.h * 0.014, 0.6);
    }
  }
  front(c: Ctx, s: Stage) {
    const { p, angle, r, R, from, to } = this.line(s);
    const { main, core } = this.o.palette;
    const skin = skinOf(this.o);
    const { GO, HIT } = RubberPistol;
    c.save();
    if (this.t < GO) {
      // Coil: the fist swells and shivers before it leaves.
      const k = this.t / GO;
      for (let i = 0; i < 5; i++) swoosh(c, p.x, p.y, p.s * (2.4 - k * 1.2 + i * 0.2), i * 1.3 + k * 4, 1.1, p.s * 0.12, i % 2 ? main : core);
      arm(c, from, to, r, skin, 0, this.t);
      fist(c, to.x, to.y, R, angle, skin, 1 - k * 0.24);
      c.restore();
      return;
    }
    const flying = this.t < HIT + 0.05 || this.a < 1;
    if (flying) windLines(c, s.w, s.h, this.t, this.o.dir * (this.a < 1 ? -1 : 1), core, 0.5);
    speedLines(c, s.w, s.h, to, { count: 70, inner: s.h * 0.42, color: core, seed: step(this.t, 14), alpha: 0.55 * clamp(1.5 - (this.t - GO) * 2) });
    smack(c, { x: to.x + Math.cos(angle) * R, y: to.y + Math.sin(angle) * R }, R, angle, this.t - HIT, this.o, 5);
    arm(c, from, to, r, skin, flying ? 0 : p.s * 0.2 * Math.exp(-(this.t - HIT) * 3), this.t);
    if (flying) {
      // Ghosts of the fist it was a moment ago.
      for (let i = 3; i > 0; i--) {
        c.globalAlpha = 0.16 * (4 - i);
        disc(c, lerp(to.x, from.x, i * 0.1), lerp(to.y, from.y, i * 0.1), R * 0.86, i % 2 ? main : core);
      }
      c.globalAlpha = 1;
    }
    fist(c, to.x, to.y, R, angle, skin, this.t < HIT ? 1.25 : 1 - 0.2 * Math.exp(-(this.t - HIT) * 16));
    c.restore();
  }
}

/** A storm of punches, too fast to count, then one that is not. */
export class RubberGatling extends Finale {
  protected life = 3.1;
  protected out = 0.25;
  protected shade = 0.45;
  protected beats = [0.45, 0.75, 1.05, 1.35, 1.65, 2.3];
  private static WALL = 20;

  private goal(i: number, turn: number, s: Stage) {
    const p = this.o.anchor();
    const rnd = seeded(i * 17 + turn * 5 + 3);
    const x = p.x + this.o.dir * s.w * (0.28 + rnd() * 0.24);
    return { x: clamp(x, s.w * 0.08, s.w * 0.92), y: clamp(p.y + (rnd() - 0.55) * s.h * 0.95, s.h * 0.1, s.h * 0.86) };
  }
  private last(s: Stage) {
    const p = this.o.anchor();
    return { x: clamp(p.x + this.o.dir * s.w * 0.44, s.w * 0.14, s.w * 0.86), y: lerp(p.y, s.h * 0.48, 0.5) };
  }
  protected at(i: number, s: Stage) {
    return i === this.beats.length - 1 ? this.last(s) : this.goal(i, i, s);
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, core } = this.o.palette;
    const skin = skinOf(this.o);
    const from = { x: p.wrist.x, y: p.wrist.y };
    c.save();
    c.globalAlpha = this.a;
    windLines(c, s.w, s.h, this.t, this.o.dir, core, 0.6, 34);
    speedLines(c, s.w, s.h, from, { count: 80, inner: s.h * 0.55, color: main, seed: step(this.t, 16), alpha: 0.4 });
    const storm = clamp(this.t * 5) * clamp((2.05 - this.t) * 6);
    if (storm > 0) {
      for (let i = 0; i < RubberGatling.WALL; i++) {
        const beat = onTwos(this.t, 30) * 4.6 + i / RubberGatling.WALL;
        const u = beat % 1;
        const ext = Math.sin(Math.min(1, u * 1.35) * Math.PI) * storm;
        if (ext <= 0.05) continue;
        const g = this.goal(i, Math.floor(beat), s);
        const to = { x: lerp(p.x, g.x, ext), y: lerp(p.y, g.y, ext) };
        const angle = Math.atan2(g.y - from.y, g.x - from.x);
        const R = p.s * (0.62 + (i % 4) * 0.13) * this.o.size;
        c.globalAlpha = this.a * (i % 3 ? 1 : 0.55);
        arm(c, from, to, p.s * 0.3, skin, 0, this.t);
        if (ext > 0.86) smack(c, g, R * 0.8, angle, 0.1, this.o, i + 2);
        fist(c, to.x, to.y, R, angle, skin, 1.1);
      }
    }
    const k = this.t - 2.05;
    if (k > 0) {
      const to = this.last(s);
      const e = easeOut(k / 0.25) * this.a;
      const at = { x: lerp(p.x, to.x, e), y: lerp(p.y, to.y, e) };
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const R = Math.min(p.s * 2.3, s.h * 0.27) * this.o.size;
      c.globalAlpha = 1;
      smack(c, { x: to.x + this.o.dir * R * 0.7, y: to.y }, R, angle, this.since(5), this.o, 9);
      arm(c, from, at, p.s * 0.62, skin, 0, this.t);
      fist(c, at.x, at.y, lerp(p.s, R, e), angle, skin, k < 0.25 ? 1.2 : 1);
    }
    c.restore();
  }
}

/** Both arms stretch far behind, then come back as one double palm strike. */
export class RubberBazooka extends Finale {
  protected life = 2.4;
  protected out = 0.22;
  protected shade = 0.5;
  protected beats = [1.12];

  protected at(_i: number, s: Stage) {
    const p = this.o.anchor();
    return { x: clamp(p.x + this.o.dir * s.w * 0.36, s.w * 0.14, s.w * 0.86), y: lerp(p.y, s.h * 0.48, 0.4) };
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, core } = this.o.palette;
    const skin = skinOf(this.o);
    const goal = this.at(0, s);
    const back = { x: p.x - this.o.dir * s.w * 0.5, y: p.y + s.h * 0.02 };
    const pull = easeOut(this.t / 0.7);
    const fire = clamp((this.t - 0.92) / 0.2);
    const e = fire * fire;
    const strain = this.t < 0.92 ? Math.sin(this.t * 90) * p.s * 0.05 * pull : 0;
    c.save();
    c.globalAlpha = 1;
    if (fire > 0) windLines(c, s.w, s.h, this.t, this.o.dir, core, 0.7 * this.a, 40);
    speedLines(c, s.w, s.h, fire >= 1 ? goal : p, { count: 90, inner: s.h * 0.5, color: fire > 0 ? core : main, seed: step(this.t, 14), alpha: 0.5 * this.a });
    const r = p.s * 0.46;
    const R = p.s * lerp(0.8, 1.35, e) * this.o.size;
    const angle = this.o.dir > 0 ? 0 : Math.PI;
    smack(c, { x: goal.x + this.o.dir * R * 0.5, y: goal.y }, R * 1.25, angle, this.since(0), this.o, 4);
    for (const side of [-1, 1]) {
      // One arm from each hand when both can be seen.
      const from = p.palms.length > 1 ? p.palms[side < 0 ? 0 : 1] : { x: p.x, y: p.y + side * p.s * 0.55 };
      const rest = { x: lerp(from.x, back.x, pull), y: lerp(from.y, back.y + side * p.s * 0.8, pull) + strain };
      const to = { x: lerp(rest.x, goal.x, e), y: lerp(rest.y, goal.y + side * R * 0.78, e) };
      const home = 1 - this.a * this.a;
      const at = { x: lerp(to.x, from.x, home), y: lerp(to.y, from.y, home) };
      arm(c, from, at, r, skin, this.t < 0.92 ? p.s * 0.07 * pull : 0, this.t);
      if (e < 0.4) fist(c, at.x, at.y, R, this.o.dir > 0 ? Math.PI : 0, skin);
      else palm(c, at.x, at.y, R, angle, skin, side < 0 ? 1 : -1);
    }
    // The hands glow with strain.
    for (const q of p.palms) glow(c, q.x, q.y, p.s * 2 * pull, main, 0.5 * (1 - fire));
    c.restore();
  }
}

/** A stretched punch that catches fire on the way and spreads its wings when it lands. */
export class RedHawk extends Finale {
  protected life = 2.7;
  protected out = 0.35;
  protected shade = 0.6;
  protected beats = [0.62, 1.05];

  private goal(s: Stage) {
    const p = this.o.anchor();
    return { x: clamp(p.x + this.o.dir * s.w * 0.26, s.w * 0.24, s.w * 0.76), y: lerp(p.y, s.h * 0.5, 0.5) };
  }
  protected at(_i: number, s: Stage) {
    return this.goal(s);
  }
  protected tick(dt: number, s: Stage) {
    super.tick(dt, s);
    const g = this.goal(s);
    if (this.t > 0.4 && this.a >= 1) {
      for (let i = 0; i < 2; i++) s.fx.add({ x: g.x + rand(-1, 1) * s.h * 0.2, y: g.y + rand(-1, 1) * s.h * 0.2, vx: rand(-300, 300), vy: -rand(200, 700), color: i ? this.o.palette.main : this.o.palette.core, shape: 'streak', size: rand(7, 14), life: 0.7, drag: 0.6 });
    }
  }
  /** One wing: long feathers of flame, fanned from the fist. */
  private wing(c: Ctx, at: V2, side: 1 | -1, k: number, S: number) {
    const { main, accent, core } = this.o.palette;
    const tt = onTwos(this.t, 14);
    const back = this.o.dir > 0 ? Math.PI : 0;
    for (const [fill, q] of [[INK, 1.1], [accent, 1], [main, 0.8], [core, 0.5]] as const) {
      for (let i = 0; i < 8; i++) {
        const u = i / 7;
        const a = back - this.o.dir * side * lerp(0.35, 1.9, u) * k;
        const len = S * lerp(0.5, 1.5, Math.sin(0.5 + u * 1.7)) * k * q * (1 + 0.07 * Math.sin(tt * 13 + i));
        lick(c, at.x, at.y, a, len, S * 0.2 * q, -this.o.dir * side * len * 0.24, fill);
      }
    }
  }
  front(c: Ctx, s: Stage) {
    const p = this.o.anchor();
    const { main, accent, core } = this.o.palette;
    const skin = skinOf(this.o);
    const goal = this.goal(s);
    const from = { x: p.wrist.x, y: p.wrist.y };
    const shot = easeOut((this.t - 0.4) / 0.22);
    const e = this.t < 0.4 ? 0 : shot * this.a;
    const at = { x: lerp(p.knuckle.x, goal.x, e), y: lerp(p.knuckle.y, goal.y, e) };
    const angle = Math.atan2(goal.y - from.y, goal.x - from.x);
    const R = p.s * lerp(0.7, 1.5, e) * this.o.size;
    const tt = onTwos(this.t, 14);
    c.save();
    glow(c, at.x, at.y, s.h * 0.7 * clamp(this.t * 3), main, 0.8 * this.a);
    speedLines(c, s.w, s.h, at, { count: 90, inner: s.h * 0.5, color: core, seed: step(this.t, 14), alpha: 0.5 * this.a });
    const open = clamp((this.t - 1.05) / 0.28);
    if (open > 0) {
      c.globalAlpha = this.a;
      for (const side of [1, -1] as const) this.wing(c, at, side, easeOut(open), s.h * 0.44 * this.o.size);
      c.globalAlpha = 1;
    }
    arm(c, from, at, p.s * 0.52, skin, 0, this.t);
    // Fire runs up the arm behind the fist.
    const n = Math.round(4 + e * 12);
    for (const [fill, q] of [[INK, 1.16], [accent, 1], [main, 0.74], [core, 0.42]] as const) {
      for (let i = 0; i < n; i++) {
        const u = 1 - i / n;
        const x = lerp(from.x, at.x, u);
        const y = lerp(from.y, at.y, u);
        const len = R * (1.1 + 0.5 * Math.sin(tt * 15 + i * 2)) * q * lerp(0.6, 1.1, u);
        lick(c, x, y, angle + Math.PI + (i % 2 ? 0.75 : -0.75), len, R * 0.52 * q, (i % 2 ? -1 : 1) * len * 0.2, fill);
      }
    }
    smack(c, { x: at.x + Math.cos(angle) * R, y: at.y + Math.sin(angle) * R }, R * 1.3, angle, this.since(1), this.o, 6);
    if (open > 0) ring(c, at.x, at.y, s.h * (0.2 + open * 0.5), s.h * 0.02 * (1 - open), rgba(core, 1 - open));
    fist(c, at.x, at.y, R, angle, skin, e > 0 && shot < 1 ? 1.2 : 1);
    // The fist itself glows hot at the knuckles.
    glow(c, at.x + Math.cos(angle) * R * 0.7, at.y + Math.sin(angle) * R * 0.7, R * 1.3, main, 0.75 * this.a);
    c.restore();
  }
}
