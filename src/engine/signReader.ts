/**
 * Reads one player's hands over time: which sign is being made, when a hold completes, which seals are
 * linked, and when cupped hands let go of their wave. No camera, canvas or DOM, so recorded or made-up
 * hands can be played through it in a test.
 */
import { RULES } from '../data/presets';
import { ChargeTracker, ComboEngine } from './comboEngine';
import { measure, palmCenter, palmSize, resolveSign, shapeSpeed, type KnnClassifier, type Shape } from './gestureClassifier';
import { dist, smooth } from './math';
import type { Face, Hand } from './types';

export interface ReadContext {
  allowed: ReadonlySet<string>;
  knn: KnnClassifier;
  face: Face | null;
  chargeMs: (id: string) => number;
  /** True while signs should be ignored, for example while recording a new one. */
  quiet?: boolean;
  /** The sign a lesson is asking for. It is read a little more generously. */
  hint?: string | null;
}

export interface Reading {
  /** The sign whose hold completed on this frame. */
  cast: string | null;
  /** The sign being held is different from the last frame. */
  changed: boolean;
  /** The charged wave was let go on this frame. */
  fire: boolean;
}

/** Shapes are compared over this long, so noise between two frames does not look like movement. */
const SETTLE_SPAN = 110;

export class SignReader {
  readonly charge = new ChargeTracker();
  readonly combos = new ComboEngine();
  private past = new Map<number, { at: number; shape: Shape }[]>();
  private steady = new Map<number, number>();
  private face: { at: number; face: Face } | null = null;
  private wave: { at: number; size: number; gap: number } | null = null;
  /** Until when open palms are ignored, because they just pushed a wave out. */
  private pushedUntil = 0;
  /** When two cupped hands last let go. While both stay open after that, they are finishing, not casting. */
  private partedAt = -Infinity;
  /** When both hands were last in view. */
  private pairAt = -Infinity;

  read(hands: Hand[], now: number, ctx: ReadContext): Reading {
    // A palm in front of the face hides it, so its last position is kept for a moment.
    if (ctx.face) this.face = { at: now, face: ctx.face };
    else if (this.face && now - this.face.at > 2500) this.face = null;
    this.settle(hands, now);

    const ch = this.charge;
    const expect = this.combos.expected(now);
    if (ctx.hint) expect.add(ctx.hint);
    let match = ctx.quiet ? null : resolveSign(hands, { allowed: ctx.allowed, knn: ctx.knn, face: this.face?.face ?? null, expect, current: ch.sign });
    if (hands.length > 1) this.pairAt = now;
    const palms = match?.powerId === 'cranes' || match?.powerId === 'hammer';
    if (match && !palms) this.partedAt = -Infinity;
    if (palms && (now < this.pushedUntil || (now - this.pairAt < 400 && now - this.partedAt < 3500))) match = null;

    const before = ch.sign;
    const hadFired = ch.fired;
    const cast = ch.update(match, now, (id) => {
      const base = ctx.chargeMs(id);
      if (!expect.size) return base;
      return base * (expect.has(id) ? RULES.chainHold : RULES.strangerHold);
    }, this.calm(match?.handIds ?? [], match?.powerId));
    const changed = ch.sign !== before;
    if (hadFired && before === 'river' && changed) {
      this.partedAt = now;
      this.pushedUntil = Math.max(this.pushedUntil, now + 500);
    }
    if (hadFired && changed) this.combos.release(now);
    else if (ch.fired) this.combos.hold(now);
    return { cast, changed, fire: this.updateWave(hands, now) };
  }

  /** 1 when these hands are still, 0 while the fingers move into place. */
  private calm(ids: number[], sign?: string) {
    // Cupped hands cover each other, so their fingers are never read calmly.
    return sign === 'river' || !ids.length ? 1 : Math.min(...ids.map((id) => this.steady.get(id) ?? 1));
  }

  private settle(hands: Hand[], now: number) {
    const past: typeof this.past = new Map();
    for (const h of hands) {
      const shape = measure(h);
      const list = (this.past.get(h.id) ?? []).filter((e) => now - e.at <= SETTLE_SPAN + 90);
      const ref = list.find((e) => now - e.at <= SETTLE_SPAN + 60 && now - e.at >= 30) ?? list[list.length - 1];
      if (ref && now > ref.at) this.steady.set(h.id, 1 - smooth(2, 5, shapeSpeed(shape, ref.shape, (now - ref.at) / 1000)));
      else if (!ref) this.steady.set(h.id, 0);
      if (!list.length || now - list[list.length - 1].at >= 12) list.push({ at: now, shape });
      past.set(h.id, list);
    }
    this.past = past;
    for (const id of this.steady.keys()) if (!past.has(id)) this.steady.delete(id);
  }

  /** Call when the cupped sign locks and its wave starts to charge. */
  startWave(now: number, hands: Hand[]) {
    this.wave = { at: now, ...spread(hands) };
  }
  get charging() {
    return !!this.wave;
  }

  /** The wave leaves when the hands part, push toward the camera, disappear, or have charged long enough. */
  private updateWave(hands: Hand[], now: number) {
    const w = this.wave;
    if (!w) return false;
    const { size, gap } = spread(hands);
    const held = now - w.at;
    w.gap = Math.min(w.gap, gap || w.gap);
    const pushed = held > 200 && ((size > 0 && size > w.size * 1.25) || gap > w.gap + 1.1);
    if (this.charge.sign === 'river' && !pushed && held < 2300) return false;
    this.wave = null;
    this.pushedUntil = now + 900;
    return true;
  }

  reset() {
    this.charge.reset();
    this.combos.clear();
    this.wave = null;
    this.pushedUntil = 0;
    this.partedAt = -Infinity;
  }
}

/** Mean palm size, and how far apart the two hands are in palm sizes. */
function spread(hands: Hand[]) {
  const [a, b] = hands;
  const size = hands.length ? hands.reduce((n, h) => n + palmSize(h), 0) / hands.length : 0;
  return { size, gap: a && b ? dist(palmCenter(a), palmCenter(b)) / size : 0 };
}
