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

  /**
   * Returns the power id on the exact frame a hold completes.
   * `steady` is 0 while the fingers are still moving into place, which pauses the charge. That keeps a
   * hand on its way to one sign from casting another.
   */
  update(match: SignMatch | null, now: number, chargeMs: (id: string) => number, steady = 1): string | null {
    if (!this.fired) this.started += (now - this.lastUpdate) * (1 - steady);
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
    }
    if (!this.sign) {
      this.progress = 0;
      return null;
    }
    this.progress = Math.min(1, Math.max(0, now - this.started) / chargeMs(this.sign));
    if (this.progress >= 1 && !this.fired) {
      this.fired = true;
      return this.sign;
    }
    return null;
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
  }
}

export interface SealState {
  chain: string[];
  /** Remaining share of the seal window, 1 down to 0. */
  remaining: number;
  /** Length of the longest combo this chain can still complete. */
  target: number;
}

/** Tracks a rolling buffer of seals with a reset window between them. */
export class ComboEngine {
  private chain: string[] = [];
  private lastAt = 0;
  private combos: Combo[] = [];

  setCombos(combos: Combo[]) {
    this.combos = combos;
  }

  /** Locks a seal. Returns the ultimate it completes, if any. */
  push(id: string, now: number): Combo | null {
    if (now - this.lastAt > RULES.sealWindowMs) this.chain = [];
    this.lastAt = now;
    this.chain.push(id);
    if (this.chain.length > 3) this.chain.shift();

    // The longest matching tail wins.
    const done = this.combos
      .filter((c) => endsWith(this.chain, c.sequence))
      .sort((a, b) => b.sequence.length - a.sequence.length)[0];
    if (done) {
      this.chain = [];
      return done;
    }
    // Drop leading seals that can no longer lead anywhere, but always keep the newest.
    while (this.chain.length > 1 && !this.combos.some((c) => startsWith(c.sequence, this.chain))) this.chain.shift();
    return null;
  }

  state(now: number): SealState {
    if (this.chain.length && now - this.lastAt > RULES.sealWindowMs) this.chain = [];
    const open = this.combos.filter((c) => startsWith(c.sequence, this.chain));
    return {
      chain: [...this.chain],
      remaining: this.chain.length ? 1 - (now - this.lastAt) / RULES.sealWindowMs : 0,
      target: this.chain.length ? Math.max(this.chain.length, ...open.map((c) => c.sequence.length)) : 3,
    };
  }

  clear() {
    this.chain = [];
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
