/**
 * Moku, the practice dummy: a straw body on a post with a paper face. It sways on a spring, pulls faces,
 * counts what you do to it, falls apart when it has had enough, and puts itself back together.
 * The simulation needs no canvas. `drawDummy` paints whatever state it is in.
 */
import { TAU, clamp, easeOut, easeOutBack, lerp, seeded } from './math';
import type { ComboStyle } from './types';
import { burst, disc, glow, inkText, lick, star4, type Ctx } from './vfx/draw';

export type Mood = 'calm' | 'ouch' | 'brave' | 'dizzy' | 'broken' | 'happy';

export interface Blow {
  damage: number;
  /** Which way it pushes: 1 to the right. */
  dir: 1 | -1;
  big: boolean;
  style?: ComboStyle;
}

export const DUMMY_HP = 200;
const BROKEN_SECONDS = 1.9;
const REBUILD_SECONDS = 0.7;

export class Dummy {
  hp = DUMMY_HP;
  /** Lean in radians, and how fast it is changing. */
  lean = 0;
  private speed = 0;
  /** Squash from the last blow, 1 fading to 0. */
  squash = 0;
  hurt = 0;
  burn = 0;
  chill = 0;
  /** Damage and hits since the last quiet moment. */
  run = { hits: 0, damage: 0 };
  total = 0;
  falls = 0;
  /** Seconds since it fell apart, or -1 while it stands. */
  broken = -1;
  quiet = 99;
  time = 0;
  private burnTick = 0;

  get standing() {
    return this.broken < 0;
  }
  get mood(): Mood {
    if (!this.standing) return this.broken > BROKEN_SECONDS ? 'happy' : 'broken';
    if (this.hurt > 0.35) return 'ouch';
    if (Math.abs(this.speed) > 2.2 || this.hp < DUMMY_HP * 0.25) return 'dizzy';
    return this.quiet > 6 ? 'happy' : this.quiet > 1.2 ? 'brave' : 'calm';
  }

  /** Returns the damage taken, and whether this blow broke it. */
  hit(b: Blow): { damage: number; broke: boolean } {
    if (!this.standing) return { damage: 0, broke: false };
    const damage = Math.max(1, Math.round(b.damage));
    this.hp = Math.max(0, this.hp - damage);
    this.speed += b.dir * (b.big ? 5.4 : 2.4 + damage * 0.06);
    this.squash = 1;
    this.hurt = 1;
    this.run = this.quiet > 2.5 ? { hits: 1, damage } : { hits: this.run.hits + 1, damage: this.run.damage + damage };
    this.total += damage;
    this.quiet = 0;
    if (b.style === 'BURN') this.burn = 3;
    if (b.style === 'CHILL') this.chill = 3;
    if (this.hp > 0) return { damage, broke: false };
    this.broken = 0;
    this.falls++;
    this.burn = this.chill = 0;
    return { damage, broke: true };
  }

  /** Advances time. Returns burn damage that ticked, so it can be shown. */
  update(dt: number): number {
    this.time += dt;
    this.quiet += dt;
    this.hurt = Math.max(0, this.hurt - dt * 1.8);
    this.squash = Math.max(0, this.squash - dt * 4.5);
    // A stiff post with a little give. Frozen straw swings less.
    const slow = this.chill > 0 ? 0.4 : 1;
    this.chill = Math.max(0, this.chill - dt);
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.016) {
      const h = Math.min(0.016, left) * slow;
      this.speed += (-this.lean * 95 - this.speed * 3.1) * h;
      this.lean = clamp(this.lean + this.speed * h, -0.95, 0.95);
    }
    if (this.broken >= 0) {
      this.broken += dt;
      if (this.broken > BROKEN_SECONDS + REBUILD_SECONDS) {
        this.broken = -1;
        this.hp = DUMMY_HP;
        this.lean = this.speed = 0;
      }
      return 0;
    }
    if (this.burn <= 0) return 0;
    this.burn -= dt;
    this.burnTick += dt;
    if (this.burnTick < 0.6 || this.hp <= 3) return 0;
    this.burnTick = 0;
    this.hp -= 3;
    this.total += 3;
    this.run.damage += 3;
    return 3;
  }

  /** 0 while whole, 1 while in pieces, easing between them. */
  get apart() {
    if (this.broken < 0) return 0;
    return this.broken < BROKEN_SECONDS ? easeOut(this.broken / 0.5) : 1 - easeOutBack((this.broken - BROKEN_SECONDS) / REBUILD_SECONDS);
  }
}

const INK = '#0A0A0C';
const STRAW = '#E9BE62';
const STRAW_DARK = '#B07B2C';
const STRAW_LIGHT = '#FFE3A1';
const WOOD = '#8A5A35';
const ROPE = '#C8324B';
const PAPER = '#FFF8E8';

/** Paints the dummy with its foot at x, ground and `H` pixels tall. */
export function drawDummy(c: Ctx, d: Dummy, x: number, ground: number, H: number) {
  const u = H / 100;
  const apart = d.apart;
  const seed = Math.floor(d.time * 14);
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.fillStyle = 'rgba(10,10,12,0.45)';
  c.beginPath();
  c.ellipse(x, ground, u * 30, u * 4.5, 0, 0, TAU);
  c.fill();
  c.translate(x, ground);

  const shape = (fill: string, path: () => void, line = 2.2) => {
    c.beginPath();
    path();
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = u * line;
    c.strokeStyle = INK;
    c.stroke();
  };
  // Each part keeps its own flight path, so it scatters and returns the same way.
  const part = (n: number, px: number, py: number, draw: () => void) => {
    const r = seeded(n * 17 + 3);
    const fly = Math.min(1.1, apart);
    const a = -Math.PI * (0.15 + r() * 0.7);
    c.save();
    c.translate(px * u + Math.cos(a) * fly * u * 60, py * u + Math.sin(a) * Math.sin(Math.min(1, Math.max(0, fly)) * Math.PI) * u * 55 + (fly > 0 ? lerp(0, -py * u - u * 6, clamp(fly)) : 0));
    c.rotate((r() - 0.5) * 7 * fly);
    draw();
    c.restore();
  };

  // Foot and post stay in the ground.
  shape(WOOD, () => c.roundRect(-u * 17, -u * 5, u * 34, u * 6, u * 1.5));
  c.rotate(d.lean * 0.35);
  shape(WOOD, () => c.roundRect(-u * 3.4, -u * 40, u * 6.8, u * 37, u * 1));
  c.translate(0, -u * 30);
  c.rotate(d.lean * 0.65);
  c.translate(0, u * 30);
  const sq = 1 + d.squash * 0.1;
  c.scale(sq, 2 - sq);

  // Arms: one crossbeam with a straw mitt on each end.
  const wave = d.mood === 'happy' ? Math.sin(d.time * 9) * 0.35 : Math.sin(d.time * 2.4) * 0.05;
  for (const side of [-1, 1]) {
    part(side < 0 ? 1 : 2, side * 13, -60, () => {
      c.rotate(side * (0.18 + (side > 0 ? wave : 0)) - d.lean * 0.9);
      shape(WOOD, () => c.roundRect(side > 0 ? 0 : -u * 24, -u * 2.6, u * 24, u * 5.2, u * 1.5));
      shape(STRAW, () => c.ellipse(side * u * 25, 0, u * 8, u * 7, 0, 0, TAU));
      c.strokeStyle = STRAW_DARK;
      c.lineWidth = u * 1.1;
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.moveTo(side * u * 27, i * u * 1.8);
        c.lineTo(side * u * 36, i * u * 3.1);
        c.stroke();
      }
      shape(ROPE, () => c.roundRect(side * u * 19 - u * 1.6, -u * 6, u * 3.2, u * 12, u * 1.4), 1.6);
    });
  }

  // Straw body, bound twice.
  part(3, 0, -52, () => {
    shape(STRAW, () => {
      c.moveTo(-u * 13, -u * 20);
      c.quadraticCurveTo(-u * 21, 0, -u * 15, u * 19);
      for (let i = 0; i <= 8; i++) c.lineTo(lerp(-15, 15, i / 8) * u, (i % 2 ? 25 : 18.5) * u);
      c.quadraticCurveTo(u * 21, 0, u * 13, -u * 20);
      c.closePath();
    }, 2.6);
    c.lineWidth = u * 1.2;
    for (let i = 0; i < 11; i++) {
      const r = seeded(i + 40);
      const sx = lerp(-13, 13, i / 10);
      c.strokeStyle = i % 3 ? STRAW_DARK : STRAW_LIGHT;
      c.beginPath();
      c.moveTo(sx * u, (-15 + r() * 8) * u);
      c.lineTo(sx * 1.12 * u, (4 + r() * 12) * u);
      c.stroke();
    }
    for (const y of [-8, 9]) shape(ROPE, () => c.roundRect(-u * 17.5, (y - 2.2) * u, u * 35, u * 4.4, u * 2), 1.8);
    // Target painted on the chest: it loses rings as health drops.
    const left = d.hp / DUMMY_HP;
    disc(c, 0, u * 0.5, u * 6.4, INK);
    disc(c, 0, u * 0.5, u * 5.4, PAPER);
    if (left > 0.33) disc(c, 0, u * 0.5, u * 3.8, ROPE);
    if (left > 0.66) disc(c, 0, u * 0.5, u * 1.8, PAPER);
  });

  // Head: a sack with a paper face and a straw hat.
  part(4, 0, -84, () => {
    c.rotate(-d.lean * 0.55);
    shape(PAPER, () => c.ellipse(0, 0, u * 13.5, u * 12.5, 0, 0, TAU), 2.6);
    c.fillStyle = 'rgba(255,92,138,0.55)';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(s * u * 8, u * 4, u * 2.6, u * 1.7, 0, 0, TAU);
      c.fill();
    }
    face(c, d, u);
  });
  part(5, 0, -95, () => {
    c.rotate(-d.lean * 0.9 + Math.sin(d.time * 3) * 0.02);
    shape(STRAW_DARK, () => {
      c.moveTo(-u * 19, u * 2);
      c.quadraticCurveTo(0, -u * 17, u * 19, u * 2);
      c.quadraticCurveTo(0, u * 5.4, -u * 19, u * 2);
    }, 2.4);
    c.strokeStyle = STRAW_LIGHT;
    c.lineWidth = u * 1.1;
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.moveTo(i * u * 1.2, -u * 6.2);
      c.lineTo(i * u * 4.6, u * 2);
      c.stroke();
    }
  });

  if (d.burn > 0 && !apart) for (let i = 0; i < 9; i++) lick(c, lerp(-14, 14, i / 8) * u, (-34 - (i % 3) * 14) * u, -Math.PI / 2, u * (16 + ((seed + i * 5) % 4) * 4), u * 8, Math.sin(d.time * 14 + i) * u * 4, i % 2 ? '#FF6A1A' : '#FFD600');
  if (d.chill > 0 && !apart) {
    glow(c, 0, -u * 55, u * 55, '#7FD8FF', 0.8);
    for (let i = 0; i < 8; i++) {
      c.save();
      c.translate((i % 2 ? 1 : -1) * u * (10 + (i % 3) * 4), -u * (30 + i * 8));
      burst(c, 0, 0, u * 5, 6, i, 0.3);
      c.fillStyle = i % 3 ? '#DFF6FF' : '#7FD8FF';
      c.fill();
      c.restore();
    }
  }
  if (d.mood === 'dizzy' && !apart) {
    for (let i = 0; i < 4; i++) {
      const a = d.time * 6 + (i / 4) * TAU;
      star4(c, Math.cos(a) * u * 17, -u * 104 + Math.sin(a) * u * 4, u * 3.6, a);
      c.fillStyle = INK;
      c.fill();
      star4(c, Math.cos(a) * u * 17, -u * 104 + Math.sin(a) * u * 4, u * 2.6, a);
      c.fillStyle = '#FFD600';
      c.fill();
    }
  }
  c.restore();
}

function face(c: Ctx, d: Dummy, u: number) {
  const mood = d.mood;
  c.strokeStyle = c.fillStyle = INK;
  c.lineWidth = u * 1.9;
  const line = (...p: number[]) => {
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i] * u, p[i + 1] * u);
    c.stroke();
  };
  const blink = mood !== 'ouch' && d.time % 3.4 < 0.12;
  for (const s of [-1, 1]) {
    if (mood === 'ouch') {
      line(s * 7, -4.5, s * 3, -2, s * 7, 0.5);
    } else if (mood === 'dizzy' || mood === 'broken') {
      line(s * 3, -4.5, s * 7, 0.2);
      line(s * 7, -4.5, s * 3, 0.2);
    } else if (mood === 'happy') {
      c.beginPath();
      c.arc(s * u * 5, -u * 1.2, u * 2.6, Math.PI, TAU);
      c.stroke();
    } else if (blink) line(s * 3, -2, s * 7, -2);
    else {
      c.beginPath();
      c.ellipse(s * u * 5, -u * 2, u * 1.6, u * 2.3, 0, 0, TAU);
      c.fill();
      if (mood === 'brave') line(s * 2.4, -5.4, s * 7.6, -7.6);
    }
  }
  c.beginPath();
  if (mood === 'ouch') {
    c.ellipse(0, u * 5.4, u * 3, u * 3.4, 0, 0, TAU);
    c.fill();
  } else if (mood === 'broken' || mood === 'dizzy') {
    line(-4.4, 5.4, -2.2, 4, 0, 5.6, 2.2, 4, 4.4, 5.4);
  } else {
    c.arc(0, u * (mood === 'happy' ? 2.6 : 3.4), u * 3.6, 0.25, Math.PI - 0.25);
    if (mood === 'happy') c.fill();
    else c.stroke();
  }
}

/** Name, health bar and the running total of the current flurry, above the dummy. */
export function drawDummyBar(c: Ctx, d: Dummy, x: number, y: number, w: number) {
  const h = w * 0.075;
  c.save();
  c.fillStyle = INK;
  c.fillRect(x - w / 2 - 3, y - 3, w + 6, h + 6);
  c.fillStyle = '#3A3540';
  c.fillRect(x - w / 2, y, w, h);
  const k = d.standing ? d.hp / DUMMY_HP : 0;
  c.fillStyle = k > 0.5 ? '#C6FF00' : k > 0.25 ? '#FFD600' : '#FF3D5C';
  c.fillRect(x - w / 2, y, w * k, h);
  c.textAlign = 'center';
  if (d.run.hits > 1 && d.quiet < 2.5) {
    const pop = 1 + d.squash * 0.25;
    inkText(c, `${d.run.hits} HITS`, x, y - w * 0.13, w * 0.16 * pop, '#FFD600');
    inkText(c, `${d.run.damage} DAMAGE`, x, y - w * 0.02, w * 0.085, '#ffffff');
  } else {
    inkText(c, 'MOKU', x, y - w * 0.04, w * 0.12, '#ffffff');
  }
  c.restore();
}
