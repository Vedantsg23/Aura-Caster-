/**
 * Hold-to-cast charging and the sequential seal state machine.
 * Both are plain classes with explicit timestamps, so they can be tested without a camera.
 */
import { RULES } from '../data/presets';
import type { Combo, SignMatch } from './types';

/** Requires a sign to be held before it casts, and to be released before it casts again. */
export class ChargeTracker {
  sign: string | null = null;
  match: SignMatch | null = null;
  progress = 0;
  fired = false;
  private started = 0;
  private lastSeen = 0;
  private lastUpdate = 0;
  private paused = 0;

  /**
   * Returns the power id on the exact frame a hold completes.
   * `steady` is 0 while the fingers are still moving into place, which pauses the charge. That keeps a
   * hand on its way to one sign from casting another. The pause is limited, because a grainy camera
   * makes a still hand look like it moves.
   */
  update(match: SignMatch | null, now: number, chargeMs: (id: string) => number, steady = 1): string | null {
    if (!this.fired && this.paused < RULES.settleMs) {
      const wait = Math.min(RULES.settleMs - this.paused, (now - this.lastUpdate) * (1 - steady));
      this.started += wait;
      this.paused += wait;
    }
    this.lastUpdate = now;
    if (match && match.powerId === this.sign) {
      this.lastSeen = now;
      this.match = match;
    } else if (!this.sign || now - this.lastSeen > RULES.dropoutMs) {
      // A brief tracking dropout does not reset the hold. A real change does.
      this.sign = match?.powerId ?? null;
      this.match = match;
      this.started = now;
      this.lastSeen = now;
      this.fired = false;
      this.paused = 0;
    }
    if (!this.sign) {
      this.progress = 0;
      return null;
    }
    // Only a frame that really shows the sign may complete it.
    const seen = this.lastSeen === now;
    const need = chargeMs(this.sign) * (this.match?.loose ? RULES.looseHold : 1);
    this.progress = Math.min(1, Math.max(0, now - this.started) / need);
    if (this.progress >= 1 && seen && !this.fired) {
      this.fired = true;
      return this.sign;
    }
    return null;
  }

  /** The sign was really seen on this frame, not remembered from the one before. */
  get clear() {
    return !!this.sign && this.lastSeen === this.lastUpdate;
  }

  /** True while the cast sign is still being held. */
  holding(id: string) {
    return this.sign === id;
  }

  reset() {
    this.sign = null;
    this.match = null;
    this.progress = 0;
    this.fired = false;
    this.paused = 0;
  }
}

export interface SealState {
  chain: string[];
  /** Remaining share of the seal window, 1 down to 0. */
  remaining: number;
  /** Length of the longest combo this chain can still complete. */
  target: number;
  /** Every combo still open, with the sign it needs next. */
  next: { comboId: string; signId: string }[];
}

interface Seal {
  id: string;
  /**
   * May be skipped when a chain is matched. True for a sign let go almost as soon as it locked, and for one
   * that did not fit the open chain. Both are usually a hand on its way to the next sign.
   */
  stray: boolean;
}

/** Tracks a rolling buffer of seals. The window counts from the moment a sign is let go. */
export class ComboEngine {
  private seals: Seal[] = [];
  private lockedAt = 0;
  private lastAt = 0;
  private combos: Combo[] = [];

  setCombos(combos: Combo[]) {
    this.combos = combos;
  }

  /** Locks a seal. Returns the ultimate it completes, if any. */
  push(id: string, now: number): Combo | null {
    const expected = this.expected(now);
    this.lastAt = this.lockedAt = now;
    this.seals.push({ id, stray: expected.size > 0 && !expected.has(id) });

    // The longest combo wins, with or without the strays in between.
    const done = [this.complete(this.ids()), this.complete(this.kept(true))]
      .filter((c) => c !== null)
      .sort((a, b) => b.sequence.length - a.sequence.length)[0];
    if (done) {
      this.seals = [];
      return done;
    }
    // Forget leading seals that can no longer lead anywhere.
    while (this.seals.length > 1 && !this.leads(this.ids()) && !this.leads(this.kept())) this.seals.shift();
    if (this.seals.length === 1) this.seals[0].stray = false;
    return null;
  }

  /** The newest sign is still held. The window only starts to run when it is let go. */
  hold(now: number) {
    if (this.seals.length) this.lastAt = now;
  }

  /** The newest sign was let go. */
  release(now: number) {
    const last = this.seals[this.seals.length - 1];
    if (last && this.seals.length > 1 && now - this.lockedAt < RULES.strayMs) last.stray = true;
  }

  private complete(ids: string[]): Combo | null {
    return this.combos.filter((c) => endsWith(ids, c.sequence)).sort((a, b) => b.sequence.length - a.sequence.length)[0] ?? null;
  }
  private leads(ids: string[]) {
    return ids.length > 0 && this.combos.some((c) => startsWith(c.sequence, ids));
  }
  private ids() {
    return this.seals.map((s) => s.id);
  }
  /** The chain without strays. `newest` keeps the last seal whatever it is. */
  private kept(newest = false) {
    return this.seals.filter((s, i) => !s.stray || (newest && i === this.seals.length - 1)).map((s) => s.id);
  }
  /** Every way to read the seals as the start of a combo, best first. */
  private readings(): string[][] {
    const ids = this.ids();
    const tails = ids.map((_, i) => ids.slice(i));
    return [tails[0] ?? [], this.kept(), ...tails.slice(1)].filter((r) => this.leads(r));
  }
  private expire(now: number) {
    if (this.seals.length && now - this.lastAt > RULES.sealWindowMs) this.seals = [];
  }
  private after(chain: string[]) {
    return this.combos.filter((c) => c.sequence.length > chain.length && startsWith(c.sequence, chain));
  }

  /** Signs that would continue the chain, in any reading of it. */
  expected(now: number): Set<string> {
    this.expire(now);
    return new Set(this.readings().flatMap((r) => this.after(r).map((c) => c.sequence[r.length])));
  }

  state(now: number): SealState {
    this.expire(now);
    const chain = this.readings()[0] ?? this.ids();
    const open = chain.length ? this.after(chain).sort((a, b) => a.sequence.length - b.sequence.length) : [];
    return {
      chain,
      remaining: chain.length ? 1 - (now - this.lastAt) / RULES.sealWindowMs : 0,
      target: chain.length ? Math.max(chain.length, ...open.map((c) => c.sequence.length)) : 3,
      next: open.map((c) => ({ comboId: c.id, signId: c.sequence[chain.length] })),
    };
  }

  clear() {
    this.seals = [];
  }
}

const endsWith = (chain: string[], seq: string[]) =>
  seq.length <= chain.length && seq.every((s, i) => s === chain[chain.length - seq.length + i]);
const startsWith = (seq: string[], chain: string[]) => chain.length <= seq.length && chain.every((s, i) => s === seq[i]);

/** Counts distinct powers in a rolling window for the COMBO x3 // OVERDRIVE badge. */
export class OverdriveTracker {
  private casts: { id: string; at: number }[] = [];
  streak = 0;
  private lastCast = -Infinity;
  overdriveUntil = 0;

  push(id: string, now: number): boolean {
    this.streak = now - this.lastCast < RULES.overdriveWindowMs ? this.streak + 1 : 1;
    this.lastCast = now;
    this.casts = this.casts.filter((c) => now - c.at < RULES.overdriveWindowMs);
    this.casts.push({ id, at: now });
    if (new Set(this.casts.map((c) => c.id)).size >= RULES.overdriveCasts) {
      this.casts = [];
      this.overdriveUntil = now + 12000;
      return true;
    }
    return false;
  }

  active(now: number) {
    return now < this.overdriveUntil;
  }

  combo(now: number) {
    if (now - this.lastCast >= RULES.overdriveWindowMs) this.streak = 0;
    return this.streak;
  }
}
