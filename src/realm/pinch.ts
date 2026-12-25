/**
 * Reads the cut: touch thumb and index finger, drag a line, let go. It works on plain hands, so a test
 * can play made-up ones through it.
 */
import { measure, palmCenter, palmSize } from '../engine/gestureClassifier';
import { dist } from '../engine/math';
import type { Hand } from '../engine/types';
import type { Dot } from './aim';

export interface PinchState {
  /** Thumb and index are together and a line is being drawn. */
  drawing: boolean;
  path: Dot[];
  /** The finished line, on the one frame where the fingers let go. */
  cut: [Dot, Dot] | null;
}

const CLOSE = 0.27;
const OPEN = 0.46;
/** Shorter lines are a hand resting, not a cut. In picture heights. */
export const MIN_CUT = 0.1;
const LOST_MS = 160;

/** Where the fingertips meet. */
export const tipOf = (h: Hand): Dot => ({ x: (h.pts[4].x + h.pts[8].x) / 2, y: (h.pts[4].y + h.pts[8].y) / 2 });

export function pinches(h: Hand, limit = CLOSE): boolean {
  const m = measure(h);
  // A fist also brings the tips together, but its index finger is tucked against the palm.
  // Thumb and middle finger together is the sign for Hollow Purple.
  return m.indexPinch < limit && m.pinch > m.indexPinch + 0.04 && dist(h.pts[8], palmCenter(h)) / palmSize(h) > 0.62;
}

export class PinchReader {
  private id: number | null = null;
  private since = 0;
  private seen = 0;
  private path: Dot[] = [];

  /** `where` says where a hand's fingertips are, in picture heights. By default that is the camera picture itself. */
  update(hands: Hand[], now: number, where: (h: Hand) => Dot = tipOf): PinchState {
    if (this.id === null) {
      const h = hands.find((x) => pinches(x));
      if (!h) return { drawing: false, path: [], cut: null };
      this.id = h.id;
      this.since = this.seen = now;
      this.path = [where(h)];
      return { drawing: false, path: this.path, cut: null };
    }
    const h = hands.find((x) => x.id === this.id);
    if (h && measure(h).indexPinch < OPEN) {
      this.seen = now;
      const p = where(h);
      const last = this.path[this.path.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) > 0.006) this.path.push(p);
      return { drawing: now - this.since > 50, path: this.path, cut: null };
    }
    // A fast hand blurs, and the tracker can lose it for a few frames in the middle of a cut.
    if (!h && now - this.seen < LOST_MS) return { drawing: true, path: this.path, cut: null };
    const path = this.path;
    this.reset();
    return { drawing: false, path, cut: lineOf(path) };
  }
  reset() {
    this.id = null;
    this.path = [];
  }
}

/** The straight cut that a drawn path stands for, or null when it was too short. */
export function lineOf(path: Dot[]): [Dot, Dot] | null {
  if (path.length < 2) return null;
  const a = path[0];
  // Opening the fingers can pull the tips back a little, so the farthest point ends the line.
  const b = path.reduce((far, p) => (Math.hypot(p.x - a.x, p.y - a.y) > Math.hypot(far.x - a.x, far.y - a.y) ? p : far), a);
  return Math.hypot(b.x - a.x, b.y - a.y) < MIN_CUT ? null : [a, b];
}
