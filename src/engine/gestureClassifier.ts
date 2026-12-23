/**
 * Sign recognition.
 *
 * 1. Built-in signs use pre-calibrated geometric rules, so they work with no training.
 * 2. Trained signs use k-nearest-neighbours with cosine similarity over normalised landmarks.
 *
 * Landmarks are always made relative to the wrist and divided by palm size, so a sign
 * reads the same whether the hand is near the camera or far away.
 */
import { clamp, dist, dist3, smooth } from './math';
import type { Face, Hand, Pt, SignMatch } from './types';

const FINGERS = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
] as const;

const BONES: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];
export const HAND_BONES: readonly [number, number][] = [
  ...BONES.filter(([a, b]) => !(a === 0 && (b === 9 || b === 13))),
  [5, 9], [9, 13], [13, 17],
];

export const palmSize = (h: Hand) => Math.max(dist3(h.pts[0], h.pts[9]), dist3(h.pts[5], h.pts[17]) * 1.15, 1e-4);

export function palmCenter(h: Hand): Pt {
  const c = { x: 0, y: 0, z: 0 };
  for (const i of [0, 5, 9, 13, 17]) {
    c.x += h.pts[i].x / 5;
    c.y += h.pts[i].y / 5;
    c.z += h.pts[i].z / 5;
  }
  return c;
}

/* ------------------------------ Hand shape ------------------------------ */

export interface Shape {
  /** Extension of index, middle, ring and pinky: 0 is curled, 1 is straight. */
  ext: [number, number, number, number];
  thumbOut: number;
  /** Signed gap between index and middle tips along the knuckle line. Negative means crossed. */
  tipGap: number;
  pinch: number;
  middleReach: number;
  /** Angle of the two raised fingers from vertical, in degrees. */
  tilt: number;
}

function extension(p: Pt[], f: readonly number[]): number {
  const [m, pip, , tip] = f.map((i) => p[i]);
  const a = { x: pip.x - m.x, y: pip.y - m.y, z: pip.z - m.z };
  const b = { x: tip.x - pip.x, y: tip.y - pip.y, z: tip.z - pip.z };
  const la = Math.hypot(a.x, a.y, a.z) || 1e-6;
  const lb = Math.hypot(b.x, b.y, b.z) || 1e-6;
  const straight = (a.x * b.x + a.y * b.y + a.z * b.z) / (la * lb);
  const reach = dist3(tip, p[0]) / (dist3(pip, p[0]) || 1e-6);
  return smooth(-0.1, 0.75, straight) * 0.5 + smooth(0.92, 1.25, reach) * 0.5;
}

export function measure(h: Hand): Shape {
  const p = h.pts;
  const s = palmSize(h);
  const kx = p[9].x - p[5].x;
  const ky = p[9].y - p[5].y;
  const kl = Math.hypot(kx, ky) || 1e-6;
  const tipGap = ((p[12].x - p[8].x) * kx + (p[12].y - p[8].y) * ky) / kl / s;
  const vx = (p[8].x + p[12].x - p[5].x - p[9].x) / 2;
  const vy = (p[8].y + p[12].y - p[5].y - p[9].y) / 2;
  const c = palmCenter(h);
  return {
    ext: FINGERS.map((f) => extension(p, f)) as Shape['ext'],
    thumbOut: smooth(0.45, 0.85, dist3(p[4], p[5]) / s),
    tipGap,
    pinch: dist3(p[4], p[12]) / s,
    middleReach: dist3(p[12], c) / s,
    tilt: (Math.atan2(Math.abs(vx), -vy) * 180) / Math.PI,
  };
}

const all = (...v: number[]) => Math.min(...v);
/** A loosely open hand sits near 0.65 here, so casting needs fingers that are clearly straight. */
const up = (e: number) => smooth(0.5, 0.86, e);
const down = (e: number) => 1 - smooth(0.3, 0.75, e);

export type HandPose = 'palm' | 'peace' | 'crossed' | 'fist' | 'snap';

/** Scores every single-hand pose from 0 to 1. */
export function scorePoses(m: Shape): Record<HandPose, number> {
  const [i, mid, r, pk] = m.ext;
  const twoUp = all(up(i), up(mid), down(r), down(pk));
  const crossed = 1 - smooth(-0.06, 0.06, m.tipGap);
  const pinched = 1 - smooth(0.28, 0.52, m.pinch);
  const reaching = smooth(0.5, 0.72, m.middleReach);
  return {
    palm: all(up(i), up(mid), up(r), up(pk), 0.4 + 0.6 * m.thumbOut, smooth(0.35, 0.6, m.pinch)),
    peace: all(twoUp, 1 - crossed),
    crossed: all(twoUp, crossed),
    fist: all(down(i), down(mid), down(r), down(pk), 1 - all(pinched, reaching)),
    snap: all(pinched, reaching, 1 - 0.6 * up(mid)),
  };
}

/* ------------------------------ k-NN model ------------------------------ */

export interface Sample {
  /** Normalised feature vector. */
  v: number[];
}
export interface TrainedSign {
  powerId: string;
  hands: 1 | 2;
  samples: Sample[];
}

/** Wrist-relative, palm-scaled landmarks plus bone directions. Left hands are flipped to match right. */
export function features(hands: Hand[]): number[] {
  const sorted = [...hands].sort((a, b) => a.pts[0].x - b.pts[0].x);
  const out: number[] = [];
  for (const h of sorted) {
    const s = palmSize(h);
    const flip = hands.length === 1 && h.label === 'Left' ? -1 : 1;
    const w = h.pts[0];
    for (const p of h.pts.slice(1)) {
      out.push((flip * (p.x - w.x)) / s / 2, (p.y - w.y) / s / 2, (p.z - w.z) / s / 4);
    }
    for (const [a, b] of BONES) {
      const l = dist3(h.pts[a], h.pts[b]) || 1e-6;
      out.push(
        (flip * (h.pts[b].x - h.pts[a].x)) / l,
        (h.pts[b].y - h.pts[a].y) / l,
        ((h.pts[b].z - h.pts[a].z) / l) * 0.6,
      );
    }
  }
  if (sorted.length === 2) {
    const s = (palmSize(sorted[0]) + palmSize(sorted[1])) / 2;
    const [a, b] = sorted.map(palmCenter);
    out.push(clamp((b.x - a.x) / s, -4, 4), clamp((b.y - a.y) / s, -4, 4));
  }
  return out;
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na * nb) || 1e-9);
}

const K = 5;
const KNN_THRESHOLD = 0.93;

export class KnnClassifier {
  private signs: TrainedSign[] = [];

  load(signs: TrainedSign[]) {
    this.signs = signs.filter((s) => s.samples.length > 0);
  }

  get size() {
    return this.signs.length;
  }

  /** Best trained sign for these hands, or null when nothing is close enough. */
  classify(hands: Hand[]): { powerId: string; conf: number } | null {
    const count = hands.length;
    const pool = this.signs.filter((s) => s.hands === count);
    if (!pool.length) return null;
    const v = features(hands);
    const near: { id: string; sim: number }[] = [];
    for (const sign of pool) {
      for (const s of sign.samples) near.push({ id: sign.powerId, sim: cosine(v, s.v) });
    }
    near.sort((a, b) => b.sim - a.sim);
    const top = near.slice(0, K).filter((n) => n.sim >= KNN_THRESHOLD);
    if (!top.length) return null;
    const votes = new Map<string, { w: number; best: number }>();
    for (const n of top) {
      const e = votes.get(n.id) ?? { w: 0, best: 0 };
      e.w += n.sim - KNN_THRESHOLD + 0.01;
      e.best = Math.max(e.best, n.sim);
      votes.set(n.id, e);
    }
    const [powerId, win] = [...votes].sort((a, b) => b[1].w - a[1].w)[0];
    return { powerId, conf: 0.7 + 0.3 * clamp((win.best - KNN_THRESHOLD) / (1 - KNN_THRESHOLD)) };
  }
}

/* ------------------------------ Resolver ------------------------------ */

const MIN_CONF = 0.55;
/** Crossed fingers tipped past this angle read as Katon instead of Infinite Void. */
const KATON_TILT = 42;

export interface ResolveContext {
  /** Power ids that may be cast right now, from the franchise filter. */
  allowed: ReadonlySet<string>;
  knn: KnnClassifier;
  face: Face | null;
  /** Frame height in aspect units is always 1. */
  bothCuppedRecently?: boolean;
}

/** Turns the visible hands of one player into the single best sign. */
export function resolveSign(hands: Hand[], ctx: ResolveContext): SignMatch | null {
  if (!hands.length) return null;
  const can = (id: string) => ctx.allowed.has(id);

  // Trained signs win, because the user asked for them explicitly.
  if (ctx.knn.size) {
    if (hands.length >= 2) {
      const two = ctx.knn.classify(hands.slice(0, 2));
      if (two && can(two.powerId)) return { ...two, handIds: hands.slice(0, 2).map((h) => h.id) };
    }
    for (const h of hands) {
      const one = ctx.knn.classify([h]);
      if (one && can(one.powerId)) return { ...one, handIds: [h.id] };
    }
  }

  const poses = hands.map((h) => {
    const shape = measure(h);
    return { h, shape, score: scorePoses(shape) };
  });

  if (poses.length >= 2) {
    const [a, b] = poses;
    const size = (palmSize(a.h) + palmSize(b.h)) / 2;
    const gap = dist(palmCenter(a.h), palmCenter(b.h)) / size;
    const ids = [a.h.id, b.h.id];
    const fists = Math.min(a.score.fist, b.score.fist);
    if (fists > MIN_CONF && can('saiyan')) return { powerId: 'saiyan', conf: fists, handIds: ids };
    const cupped = 1 - smooth(1.7, 2.6, gap);
    if (cupped > MIN_CONF && fists < 0.4 && can('kamehameha')) {
      return { powerId: 'kamehameha', conf: 0.6 + 0.4 * cupped, handIds: ids };
    }
  }

  let best: SignMatch | null = null;
  const offer = (powerId: string, conf: number, h: Hand) => {
    if (conf >= MIN_CONF && can(powerId) && (!best || conf > best.conf)) {
      best = { powerId, conf: Math.min(conf, 0.99), handIds: [h.id] };
    }
  };
  for (const { h, shape, score } of poses) {
    const c = palmCenter(h);
    const raisedLine = ctx.face ? ctx.face.top.y + ctx.face.height * 0.1 : 0.27;
    if (score.palm >= MIN_CONF) {
      if (c.y < raisedLine && can('spiritbomb')) offer('spiritbomb', score.palm, h);
      else offer('rasengan', score.palm, h);
    }
    if (score.crossed >= MIN_CONF) {
      const tipped = shape.tilt > KATON_TILT;
      // With only one of the two techniques equipped, either angle casts it.
      const id = tipped ? (can('katon') ? 'katon' : 'void') : can('void') ? 'void' : 'katon';
      offer(id, score.crossed, h);
    }
    offer('chidori', score.peace, h);
    offer('purple', score.snap, h);
    offer('blackflash', score.fist, h);
  }
  return best;
}

/** True when a raised hand is held beside the eye, like a scouter. */
export function isScouterPose(hands: Hand[], face: Face | null): Hand | null {
  if (!face) return null;
  for (const h of hands) {
    for (const eye of [face.left, face.right]) {
      const d = Math.min(dist(h.pts[8], eye), dist(h.pts[4], eye), dist(h.pts[12], eye));
      if (d < face.width * 0.42) return h;
    }
  }
  return null;
}
