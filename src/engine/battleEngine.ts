/**
 * Versus Arena rules: health, energy, projectiles in flight, beam clashes and the CPU.
 * Pure simulation. It emits events and never touches the canvas, the DOM or audio.
 */
import { RULES } from '../data/presets';
import { clamp, rand } from './math';
import type { ComboStyle, Palette, School, VfxKind } from './types';

export type Side = 0 | 1;
export type Phase = 'ready' | 'intro' | 'fight' | 'clash' | 'ko' | 'timeup';

export interface Attack {
  id: string;
  name: string;
  school: School;
  power: number;
  type: string;
  color: string;
  /** What flies across the arena. */
  vfx: VfxKind;
  palette: Palette;
  /** Lands as this many smaller hits. */
  hits: number;
  style?: ComboStyle;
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
  /** Seconds it needs to cross. */
  travel: number;
}

export interface Fighter {
  hp: number;
  energy: number;
  buff: boolean;
  buffLeft: number;
  /** Seconds left on a raised guard. It stops most of one hit. */
  guard: number;
  /** Burning: seconds left. */
  burn: number;
  /** Slowed energy: seconds left. */
  chill: number;
  score: number;
}

export type BattleEvent =
  | { type: 'fight' }
  | { type: 'hit'; to: Side; damage: number; attack: Projectile; blocked: boolean; last: boolean }
  | { type: 'burn'; to: Side; damage: number }
  | { type: 'heal'; to: Side; amount: number }
  | { type: 'negate'; by: Side; attack: Projectile }
  | { type: 'clash-start'; ultimate: boolean; attacks: [Projectile, Projectile] }
  | { type: 'clash-end'; winner: Side; damage: number; attack: Projectile }
  | { type: 'ko'; winner: Side }
  | { type: 'timeup'; winner: Side | null };

/** Seconds a projectile needs to cross. It equals the clash window, so any reply in time meets it. */
export const TRAVEL = RULES.clashWindowMs / 1000;
/** Share of the flight that counts as startup, when a NIGHT technique cancels GALE and FORGE. */
const STARTUP = 0.45;
const DAMAGE_SCALE = 0.2;
const CLASH_SECONDS = 2;
const GUARD_SECONDS = 4;
/** Seconds between the blows of one attack. */
const HIT_GAP = 0.16;
const BURN_PER_SECOND = 2;

/** Ultimates have a flat price, because the seals before them already cost energy. */
export function energyCost(p: { power: number; type?: string; ultimate?: boolean; sequence?: string[] }) {
  if (p.ultimate || p.sequence) return 25;
  return p.type === 'GUARD' ? 12 : Math.round(p.power * 0.28);
}
const travelOf = (a: Attack) => TRAVEL * (a.style === 'SWIFT' ? 0.62 : a.style === 'TRAP' ? 1.5 : 1);

const fresh = (): Fighter => ({ hp: 100, energy: 60, buff: false, buffLeft: 0, guard: 0, burn: 0, chill: 0, score: 0 });

export class BattleEngine {
  phase: Phase = 'ready';
  fighters: [Fighter, Fighter] = [fresh(), fresh()];
  timer = 99;
  shots: Projectile[] = [];
  /** Attacks that arrived and are still landing blow by blow. */
  private landing: { shot: Projectile; left: number; wait: number }[] = [];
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
    this.landing = [];
    this.clash = null;
    this.winner = null;
  }

  canCast(side: Side, p: Parameters<typeof energyCost>[0]) {
    return this.phase === 'fight' && this.fighters[side].energy >= energyCost(p);
  }

  /** Returns false when the cast is refused, for example for lack of energy. */
  cast(side: Side, attack: Attack): boolean {
    if (!this.canCast(side, attack)) return false;
    const me = this.fighters[side];
    me.energy -= energyCost(attack);
    if (attack.type === 'GUARD') {
      me.guard = GUARD_SECONDS;
      return true;
    }
    if (attack.power === 0) {
      me.buff = true;
      me.buffLeft = 6;
      return true;
    }
    if (attack.style === 'GUARD') me.guard = GUARD_SECONDS;
    const shot: Projectile = { ...attack, from: side, age: 0, travel: travelOf(attack) };
    if (me.buff) {
      shot.boost *= 1.4;
      me.buff = false;
    }

    const enemy = this.shots.find((s) => s.from !== side);
    if (enemy) {
      // Night swallows wind and fire that is still starting up, in either direction.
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
    const push = (p: Projectile) => p.power * p.boost * p.clashMultiplier * (p.id === 'bell' ? 1.15 : 1);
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
      if (f.guard > 0) f.guard -= dt;
      if (f.chill > 0) f.chill -= dt;
      f.energy = clamp(f.energy + (f.buffLeft > 0 ? 18 : 8) * (f.chill > 0 ? 0.35 : 1) * dt, 0, 100);
    }
    this.burn(dt);
    for (const s of this.shots) s.age += dt;
    const landed = this.shots.filter((s) => s.age >= s.travel);
    this.shots = this.shots.filter((s) => s.age < s.travel);
    for (const shot of landed) this.landing.push({ shot, left: shot.hits, wait: 0 });
    for (const l of this.landing) {
      l.wait -= dt;
      if (l.wait > 0 || !l.left) continue;
      l.left--;
      l.wait = HIT_GAP;
      this.hit(l.shot, 1 / l.shot.hits, l.left === 0);
      if (this.phase !== 'fight') return;
    }
    this.landing = this.landing.filter((l) => l.left > 0);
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
    const damage = this.hit(c.attacks[side], 1.35, true, true);
    this.emit({ type: 'clash-end', winner: side, damage, attack: c.attacks[side] });
  }

  private burn(dt: number) {
    this.fighters.forEach((f, i) => {
      if (f.burn <= 0) return;
      const before = Math.ceil(f.burn);
      f.burn -= dt;
      if (Math.ceil(f.burn) === before) return;
      // Fire alone never finishes a round.
      const damage = Math.min(BURN_PER_SECOND, f.hp - 1);
      if (damage <= 0) return;
      f.hp -= damage;
      this.emit({ type: 'burn', to: i as Side, damage });
    });
  }

  /** One blow. `last` is the final blow of its attack, where side effects apply. */
  private hit(s: Projectile, share: number, last: boolean, quiet = false): number {
    const to: Side = s.from === 0 ? 1 : 0;
    const target = this.fighters[to];
    const me = this.fighters[s.from];
    const blocked = target.guard > 0 && !s.piercing;
    const tough = blocked ? 0.35 : target.buffLeft > 0 && !s.piercing ? 0.75 : 1;
    const damage = Math.max(1, Math.round(s.power * DAMAGE_SCALE * s.boost * share * tough * (s.style === 'TRAP' ? 1.25 : 1)));
    target.hp = Math.max(0, target.hp - damage);
    me.score += damage * 100;
    if (last) {
      if (target.guard > 0) target.guard = 0;
      if (s.style === 'BURN' && !blocked) target.burn = 3;
      if (s.style === 'CHILL' && !blocked) {
        target.chill = 4;
        target.energy = Math.max(0, target.energy - 20);
      }
    }
    if (!quiet) this.emit({ type: 'hit', to, damage, attack: s, blocked, last });
    if (last && s.style === 'DRAIN') {
      const amount = Math.min(100 - me.hp, Math.round(damage * 0.5));
      if (amount > 0) {
        me.hp += amount;
        this.emit({ type: 'heal', to: s.from, amount });
      }
    }
    if (target.hp <= 0) {
      this.winner = s.from;
      this.phase = 'ko';
      this.shots = [];
      this.landing = [];
      this.emit({ type: 'ko', winner: s.from });
    }
    return damage;
  }
}

const beats = (a: Attack, b: Attack) => a.type === 'NIGHT' && (b.school === 'GALE' || b.school === 'FORGE') && !b.ultimate;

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
