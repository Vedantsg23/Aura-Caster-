/**
 * Versus Arena rules: health, energy, projectiles in flight, beam clashes and the CPU.
 * Pure simulation. It emits events and never touches the canvas, the DOM or audio.
 */
import { RULES } from '../data/presets';
import { clamp, rand } from './math';
import type { Franchise } from './types';

export type Side = 0 | 1;
export type Phase = 'ready' | 'intro' | 'fight' | 'clash' | 'ko' | 'timeup';

export interface Attack {
  id: string;
  name: string;
  franchise: Franchise;
  power: number;
  type: string;
  color: string;
  ultimate: boolean;
  piercing: boolean;
  clashMultiplier: number;
  /** Chant boost and similar, applied to damage. */
  boost: number;
}

export interface Projectile extends Attack {
  from: Side;
  /** Seconds since the cast. */
  age: number;
}

export interface Fighter {
  hp: number;
  energy: number;
  buff: boolean;
  buffLeft: number;
  score: number;
}

export type BattleEvent =
  | { type: 'fight' }
  | { type: 'hit'; to: Side; damage: number; attack: Projectile }
  | { type: 'negate'; by: Side; attack: Projectile }
  | { type: 'clash-start'; ultimate: boolean; attacks: [Projectile, Projectile] }
  | { type: 'clash-end'; winner: Side; damage: number; attack: Projectile }
  | { type: 'ko'; winner: Side }
  | { type: 'timeup'; winner: Side | null };

/** Seconds a projectile needs to cross. It equals the clash window, so any reply in time meets it. */
export const TRAVEL = RULES.clashWindowMs / 1000;
/** Share of the flight that counts as startup, when VOID cancels CHAKRA and KI. */
const STARTUP = 0.45;
const DAMAGE_SCALE = 0.2;
const CLASH_SECONDS = 2;

/** Ultimates have a flat price, because the seals before them already cost energy. */
export const energyCost = (power: number) => (power >= 120 ? 25 : Math.round(power * 0.28));

const fresh = (): Fighter => ({ hp: 100, energy: 60, buff: false, buffLeft: 0, score: 0 });

export class BattleEngine {
  phase: Phase = 'ready';
  fighters: [Fighter, Fighter] = [fresh(), fresh()];
  timer = 99;
  shots: Projectile[] = [];
  /** Beam position: -1 is player 1's edge, 1 is player 2's edge. */
  clash: { balance: number; t: number; attacks: [Projectile, Projectile]; ultimate: boolean } | null = null;
  winner: Side | null = null;
  private introLeft = 0;

  constructor(private emit: (e: BattleEvent) => void) {}

  start() {
    this.phase = 'intro';
    this.introLeft = 1.8;
    this.fighters = [fresh(), fresh()];
    this.timer = 99;
    this.shots = [];
    this.clash = null;
    this.winner = null;
  }

  canCast(side: Side, power: number) {
    return this.phase === 'fight' && this.fighters[side].energy >= energyCost(power);
  }

  /** Returns false when the cast is refused, for example for lack of energy. */
  cast(side: Side, attack: Attack): boolean {
    if (!this.canCast(side, attack.power)) return false;
    const me = this.fighters[side];
    if (attack.power === 0) {
      me.buff = true;
      me.buffLeft = 6;
      return true;
    }
    me.energy -= energyCost(attack.power);
    const shot: Projectile = { ...attack, from: side, age: 0 };
    if (me.buff) {
      shot.boost *= 1.4;
      me.buff = false;
    }

    const enemy = this.shots.find((s) => s.from !== side);
    if (enemy) {
      // VOID swallows chakra and ki that is still starting up, in either direction.
      if (beats(shot, enemy) && enemy.age < STARTUP) {
        this.shots = this.shots.filter((s) => s !== enemy);
        this.emit({ type: 'negate', by: side, attack: enemy });
        this.shots.push(shot);
        return true;
      }
      if (beats(enemy, shot) && enemy.age < STARTUP) {
        this.emit({ type: 'negate', by: enemy.from, attack: shot });
        return true;
      }
      this.startClash(side === 0 ? shot : enemy, side === 0 ? enemy : shot);
      return true;
    }
    this.shots.push(shot);
    return true;
  }

  private startClash(p1: Projectile, p2: Projectile) {
    const push = (p: Projectile) => p.power * p.boost * p.clashMultiplier * (p.id === 'purple' ? 1.15 : 1);
    const a = push(p1);
    const b = push(p2);
    this.shots = [];
    this.phase = 'clash';
    this.clash = {
      balance: clamp(((a - b) / (a + b)) * 1.2, -0.5, 0.5),
      t: 0,
      attacks: [p1, p2],
      ultimate: p1.ultimate || p2.ultimate,
    };
    this.emit({ type: 'clash-start', ultimate: this.clash.ultimate, attacks: [p1, p2] });
  }

  /** One tap of a clash key. */
  tap(side: Side) {
    if (!this.clash) return;
    const mult = this.clash.attacks[side].clashMultiplier;
    this.clash.balance += (side === 0 ? 1 : -1) * 0.07 * mult;
  }

  update(dt: number, holding: [boolean, boolean]) {
    if (this.phase === 'intro') {
      this.introLeft -= dt;
      if (this.introLeft <= 0) {
        this.phase = 'fight';
        this.emit({ type: 'fight' });
      }
      return;
    }
    if (this.phase === 'clash') return this.updateClash(dt, holding);
    if (this.phase !== 'fight') return;

    this.timer = Math.max(0, this.timer - dt);
    for (const f of this.fighters) {
      if (f.buffLeft > 0) f.buffLeft -= dt;
      f.energy = clamp(f.energy + (f.buffLeft > 0 ? 18 : 8) * dt, 0, 100);
    }
    for (const s of this.shots) s.age += dt;
    const landed = this.shots.filter((s) => s.age >= TRAVEL);
    this.shots = this.shots.filter((s) => s.age < TRAVEL);
    for (const s of landed) this.hit(s, 1);
    if (this.phase === 'fight' && this.timer <= 0) {
      const [a, b] = this.fighters;
      this.winner = a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1;
      this.phase = 'timeup';
      this.emit({ type: 'timeup', winner: this.winner });
    }
  }

  private updateClash(dt: number, holding: [boolean, boolean]) {
    const c = this.clash!;
    c.t += dt;
    c.balance += ((holding[0] ? 0.28 : 0) * c.attacks[0].clashMultiplier - (holding[1] ? 0.28 : 0) * c.attacks[1].clashMultiplier) * dt;
    if (Math.abs(c.balance) < 1 && c.t < CLASH_SECONDS) return;
    // A dead-even beam goes to the stronger attack, then to a coin toss.
    const edge = c.balance || c.attacks[0].power - c.attacks[1].power || Math.random() - 0.5;
    const side: Side = edge > 0 ? 0 : 1;
    this.clash = null;
    this.phase = 'fight';
    const damage = this.hit(c.attacks[side], 1.35, true);
    this.emit({ type: 'clash-end', winner: side, damage, attack: c.attacks[side] });
  }

  private hit(s: Projectile, bonus: number, quiet = false): number {
    const to: Side = s.from === 0 ? 1 : 0;
    const target = this.fighters[to];
    const guarded = target.buffLeft > 0 && !s.piercing ? 0.75 : 1;
    const damage = Math.max(1, Math.round(s.power * DAMAGE_SCALE * s.boost * bonus * guarded));
    target.hp = Math.max(0, target.hp - damage);
    this.fighters[s.from].score += damage * 100;
    if (!quiet) this.emit({ type: 'hit', to, damage, attack: s });
    if (target.hp <= 0) {
      this.winner = s.from;
      this.phase = 'ko';
      this.shots = [];
      this.emit({ type: 'ko', winner: s.from });
    }
    return damage;
  }
}

const beats = (a: Attack, b: Attack) => a.type === 'VOID' && (b.franchise === 'NARUTO' || b.franchise === 'DBZ') && !b.ultimate;

/** Decides when the computer opponent attacks and how hard it mashes in a clash. */
export class CpuBrain {
  private wait = 2.4;
  private tapWait = 0;

  reset() {
    this.wait = 2.4;
  }

  /** Calls `attack` when the CPU wants to cast, and `tap` while it is clashing. */
  update(dt: number, battle: BattleEngine, attack: () => void, tap: () => void) {
    if (battle.phase === 'clash') {
      this.tapWait -= dt;
      if (this.tapWait <= 0) {
        tap();
        this.tapWait = rand(0.16, 0.3);
      }
      return;
    }
    if (battle.phase !== 'fight') return;
    this.wait -= dt;
    // Sometimes answer an incoming attack in time to force a clash.
    const incoming = battle.shots.find((s) => s.from === 0);
    if (incoming && incoming.age > 0.5 && incoming.age - dt <= 0.5 && Math.random() < 0.45) this.wait = 0;
    if (this.wait <= 0) {
      attack();
      this.wait = rand(2.4, 4.4);
    }
  }
}
