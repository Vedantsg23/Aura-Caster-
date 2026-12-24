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
  /** Angle between straight up and the line from wrist to knuckles, in degrees. */
  lean: number;
  /** Signed gap between index and middle tips along the knuckle line. Fingers side by side sit near 0.19. */
  tipGap: number;
  /** True when the index and middle fingers visibly pass over each other. */
  overlap: boolean;
  /** True when the two fingers lean toward each other from knuckle to tip, as crossed fingers do. */
  converge: boolean;
  /** Thumb tip to the middle finger's knuckle. Large when the thumb sticks out of a fist. */
  thumbAway: number;
  /** How far the thumb tip stands above the index knuckle, in palm sizes. */
  thumbUp: number;
  pinch: number;
  /** Thumb tip to index tip. Small in an OK ring, large around a held ball. */
  indexPinch: number;
  middleReach: number;
  /** Angle of the two raised fingers from vertical, in degrees. */
  tilt: number;
  /** How far the knuckles sit to one side of the wrist, in palm sizes. Near 0 for a fist aimed at the lens. */
  reachOut: number;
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

const side = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const segmentsCross = (a: Pt, b: Pt, c: Pt, d: Pt) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

export function measure(h: Hand): Shape {
  const p = h.pts;
  const s = palmSize(h);
  // Measured in depth too, because the knuckle line is foreshortened when the hand turns.
  const k = { x: p[9].x - p[5].x, y: p[9].y - p[5].y, z: p[9].z - p[5].z };
  const kl = Math.hypot(k.x, k.y, k.z) || 1e-6;
  const along = (a: number, b: number) => ((p[b].x - p[a].x) * k.x + (p[b].y - p[a].y) * k.y + (p[b].z - p[a].z) * k.z) / kl;
  const tipGap = along(8, 12) / s;
  const pipGap = along(6, 10) / kl;
  const vx = (p[8].x + p[12].x - p[5].x - p[9].x) / 2;
  const vy = (p[8].y + p[12].y - p[5].y - p[9].y) / 2;
  const c = palmCenter(h);
  return {
    ext: FINGERS.map((f) => extension(p, f)) as Shape['ext'],
    lean: (Math.atan2(Math.abs(p[9].x - p[0].x), p[0].y - p[9].y) * 180) / Math.PI,
    tipGap,
    overlap: [5, 6, 7].some((i) => [9, 10, 11].some((j) => segmentsCross(p[i], p[i + 1], p[j], p[j + 1]))),
    converge: along(8, 12) / kl < 0.8 && pipGap - along(8, 12) / kl > 0.45,
    thumbAway: dist3(p[4], p[10]) / s,
    thumbUp: (p[5].y - p[4].y) / s,
    pinch: dist3(p[4], p[12]) / s,
    indexPinch: dist3(p[4], p[8]) / s,
    middleReach: dist3(p[12], c) / s,
    tilt: (Math.atan2(Math.abs(vx), -vy) * 180) / Math.PI,
    reachOut: Math.abs(p[9].x - p[0].x) / s,
  };
}

const all = (...v: number[]) => Math.min(...v);
/** A loosely open hand sits near 0.65 here, so casting needs fingers that are clearly straight. */
const up = (e: number) => smooth(0.5, 0.86, e);
const down = (e: number) => 1 - smooth(0.3, 0.75, e);

export type HandPose = 'palm' | 'cradle' | 'peace' | 'crossed' | 'fist' | 'snap' | 'horns' | 'shaka' | 'point' | 'three' | 'gun' | 'thumb';

/** One requirement of a pose: how well it is met, and what to tell somebody who misses it. */
type Check = [score: number, tip: string];

function poseChecks(m: Shape): Record<HandPose, Check[]> {
  const [i, mid, r, pk] = m.ext;
  // Limits checked against photos of real crossed fingers, peace signs and paired fingers.
  const crossed = m.converge || (m.overlap && m.tipGap < 0.4) ? 1 : 1 - smooth(0.05, 0.15, m.tipGap);
  const pinched = 1 - smooth(0.34, 0.6, m.pinch);
  const reaching = smooth(0.44, 0.66, m.middleReach);
  const thumbOut = smooth(0.66, 0.98, m.thumbAway);
  const folded: Check = [all(down(r), down(pk)), 'Fold your ring and little fingers in'];
  return {
    palm: [
      [all(up(i), up(mid), up(r), up(pk)), 'Straighten all four fingers'],
      [smooth(0.35, 0.6, m.pinch), 'Move your thumb away from your fingers'],
      [1 - smooth(118, 150, m.lean), 'Point your fingers up'],
    ],
    // A bent open hand, as if it held a ball. The thumb has to stand away from both fingers.
    cradle: [
      [all(...m.ext.map((e) => smooth(0.12, 0.42, e))), 'Open your hand as if it held a ball'],
      [all(smooth(0.42, 0.62, m.pinch), smooth(0.42, 0.62, m.indexPinch)), 'Move your thumb away from your fingers'],
      [1 - smooth(118, 150, m.lean), 'Turn your hand up'],
    ],
    peace: [[all(up(i), up(mid)), 'Straighten your index and middle fingers'], folded, [1 - crossed, 'Open the two fingers a little']],
    crossed: [
      [all(smooth(0.35, 0.72, i), smooth(0.35, 0.72, mid)), 'Straighten your index and middle fingers'],
      folded,
      [crossed, 'Cross your middle finger further over your index finger'],
    ],
    fist: [
      [all(down(i), down(mid), down(r), down(pk)), 'Close your fist tighter'],
      [1 - all(pinched, reaching), 'Fold your thumb over your fingers'],
      [Math.min(1 - smooth(0.88, 1.06, m.thumbAway), 1 - smooth(0.45, 0.75, m.thumbUp)), 'Tuck your thumb in'],
    ],
    snap: [
      [pinched, 'Bring the tips of your thumb and middle finger together'],
      [reaching, 'Reach out with your middle finger'],
      [1 - 0.6 * up(mid), 'Bend your middle finger to meet your thumb'],
    ],
    horns: [
      [all(up(i), up(pk)), 'Straighten your index and little fingers'],
      [all(down(mid), down(r)), 'Fold your middle and ring fingers in'],
    ],
    shaka: [
      [all(up(pk), thumbOut), 'Stretch your thumb and little finger apart'],
      [all(down(i), down(mid), down(r)), 'Fold your three middle fingers in'],
    ],
    point: [
      [up(i), 'Straighten your index finger'],
      [all(down(mid), down(r), down(pk)), 'Fold your other three fingers in'],
      [1 - thumbOut, 'Tuck your thumb in'],
      [1 - all(pinched, reaching), 'Fold your middle finger in'],
      [1 - smooth(50, 75, m.lean), 'Point it straight up'],
    ],
    three: [
      [all(up(i), up(mid), up(r)), 'Straighten your index, middle and ring fingers'],
      [down(pk), 'Fold your little finger in'],
    ],
    gun: [
      [up(i), 'Straighten your index finger'],
      [all(down(mid), down(r), down(pk)), 'Fold your other three fingers in'],
      [thumbOut, 'Stick your thumb out'],
    ],
    thumb: [
      [all(down(i), down(mid), down(r), down(pk)), 'Close your four fingers'],
      [thumbOut, 'Lift your thumb away from your fist'],
      [smooth(0.25, 0.6, m.thumbUp), 'Point your thumb up'],
    ],
  };
}

/** Scores every single-hand pose from 0 to 1. The weakest requirement decides. */
export function scorePoses(m: Shape): Record<HandPose, number> {
  const c = poseChecks(m);
  return Object.fromEntries(Object.entries(c).map(([pose, checks]) => [pose, all(...checks.map(([v]) => v))])) as Record<HandPose, number>;
}

const POSE_SIGNS: Record<HandPose, string[]> = {
  palm: ['cranes', 'hammer'], cradle: ['cranes'], peace: ['needle'], crossed: ['eclipse', 'koi'], fist: ['inkbreak', 'pistol'], snap: ['bell'],
  horns: ['stag'], shaka: ['lantern'], point: ['spire'], three: ['kites'], gun: ['rivets'], thumb: ['guard'],
};

/** Guidance toward one chosen sign, for lessons. Returns null once the hands already make it. */
function coachToward(hands: Hand[], target: string): { powerId: string; tip: string } | null {
  const say = (tip: string) => ({ powerId: target, tip });
  if (!hands.length) return null;
  if (target === 'river' || target === 'furnace') {
    if (hands.length < 2) return say('Bring your other hand into the picture');
    if (target === 'river') {
      const gap = dist(palmCenter(hands[0]), palmCenter(hands[1])) / ((palmSize(hands[0]) + palmSize(hands[1])) / 2);
      return gap > CUP_FAR ? say('Bring the heels of your hands together') : null;
    }
    const open = hands.map((h) => [...poseChecks(measure(h)).fist].sort((x, y) => x[0] - y[0])[0]).sort((x, y) => x[0] - y[0])[0];
    return open[0] < MIN_CONF ? say(open[1]) : null;
  }
  const pose = (Object.keys(POSE_SIGNS) as HandPose[]).find((p) => POSE_SIGNS[p].includes(target));
  if (!pose) return null;
  // Judge the hand that is closest to the pose.
  const best = hands
    .map((h) => ({ shape: measure(h), y: palmCenter(h).y }))
    .map((q) => ({ ...q, checks: poseChecks(q.shape)[pose] }))
    .sort((a, b) => b.checks.reduce((n, [v]) => n + v, 0) - a.checks.reduce((n, [v]) => n + v, 0))[0];
  const [weakest, tip] = [...best.checks].sort((x, y) => x[0] - y[0])[0];
  if (weakest < MIN_CONF) return say(tip);
  if (target === 'koi' && best.shape.tilt <= KOI_TILT) return say('Now tip your whole hand sideways');
  if (target === 'eclipse' && best.shape.tilt > KOI_TILT) return say('Point your fingers straight up');
  if (target === 'pistol' && !punching(best.shape)) return say('Tip your fist over so it points sideways');
  if (target === 'inkbreak' && punching(best.shape)) return say('Stand your fist up, knuckles to the ceiling');
  if (target === 'hammer') return say('Lift your palm above your head');
  if (target === 'cranes') return say('Lower your palm below your forehead');
  return null;
}

/** For hands that match nothing yet: the closest sign, and the one thing to change. */
export function coachSign(hands: Hand[], allowed: ReadonlySet<string>, target?: string): { powerId: string; tip: string } | null {
  if (target) return coachToward(hands, target);
  if (hands.length >= 2 && allowed.has('river')) {
    const [a, b] = hands;
    const gap = dist(palmCenter(a), palmCenter(b)) / ((palmSize(a) + palmSize(b)) / 2);
    if (gap > CUP_NEAR && gap < 3.9) return { powerId: 'river', tip: 'Bring the heels of your hands together' };
  }
  let best: { powerId: string; tip: string; near: number } | null = null;
  for (const h of hands) {
    const checks = poseChecks(measure(h));
    for (const pose of Object.keys(checks) as HandPose[]) {
      if (pose === 'cradle') continue;
      const powerId = POSE_SIGNS[pose].find((id) => allowed.has(id));
      if (!powerId) continue;
      const list = checks[pose];
      // The first check is the overall finger shape, so it counts double.
      const near = (list.reduce((n, [v]) => n + v, 0) + list[0][0]) / (list.length + 1);
      const [weakest, tip] = [...list].sort((x, y) => x[0] - y[0])[0];
      if (near > 0.6 && weakest < MIN_CONF && (!best || near > best.near)) best = { powerId, tip, near };
    }
  }
  return best && { powerId: best.powerId, tip: best.tip };
}

/** How fast the fingers are changing shape, per second. A settled hand stays below about 1. */
export function shapeSpeed(a: Shape, b: Shape, dt: number) {
  const fingers = Math.max(...a.ext.map((e, i) => Math.abs(e - b.ext[i])));
  return Math.max(fingers, Math.abs(a.tipGap - b.tipGap)) / Math.max(dt, 0.008);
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
/** A sign that would continue the current chain is accepted a little earlier. */
const EXPECT_CONF = 0.38;
/** Distance between two palms, in palm sizes: certainly cupped below the first, certainly not above the second. */
const CUP_NEAR = 2.3;
const CUP_FAR = 3.3;
/** Crossed fingers tipped past this angle read as Katon instead of Infinite Void. */
const KOI_TILT = 42;
/** A fist tipped past this angle is a punch, up to the point where the arm just hangs down. */
const PUNCH_LEAN = 56;
const punching = (m: Shape, slack = 0) => m.lean > PUNCH_LEAN - slack && m.lean < 128 + slack && m.reachOut > 0.52 - slack / 100;

export interface ResolveContext {
  /** Power ids that may be cast right now, from the school filter. */
  allowed: ReadonlySet<string>;
  knn: KnnClassifier;
  face: Face | null;
  /** Signs that would continue the current seal chain. */
  expect?: ReadonlySet<string>;
  /** The sign that was read a moment ago. Borderline poses stay with it instead of flickering. */
  current?: string | null;
}

/** Turns the visible hands of one player into the single best sign. */
export function resolveSign(all: Hand[], ctx: ResolveContext): SignMatch | null {
  // A hidden hand is only a memory of where the second hand went. It counts for cupped hands and nothing else.
  const hands = all.filter((h) => !h.hidden);
  if (!hands.length) return null;
  const can = (id: string) => ctx.allowed.has(id);
  const near = (id: string) => ctx.current === id || !!ctx.expect?.has(id);
  const bonus = (id: string) => (ctx.expect?.has(id) ? 0.15 : 0) + (ctx.current === id ? 0.05 : 0);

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

  const other = poses[1] ?? all.filter((h) => h.hidden).map((h) => ({ h, shape: null, score: null }))[0];
  if (other) {
    const a = poses[0];
    const size = (palmSize(a.h) + palmSize(other.h)) / 2;
    const gap = dist(palmCenter(a.h), palmCenter(other.h)) / size;
    const handIds = [a.h.id, other.h.id];
    const fists = other.score ? Math.min(a.score.fist, other.score.fist) : 0;
    // Fingers curled around a ball look like fists, so two hands that touch are always a cup.
    const touching = gap < (ctx.current === 'furnace' ? 1.25 : 1.8);
    if (fists > MIN_CONF && can('furnace') && !(touching && can('river'))) return { powerId: 'furnace', conf: fists, handIds };
    const cupped = 1 - smooth(CUP_NEAR, CUP_FAR + (ctx.current === 'river' ? 0.4 : 0), gap);
    // Two hands that each make a clear finger sign are not a cup, unless they really touch.
    const signing = [a, other].some((q) => q.score && Math.max(q.score.peace, q.score.horns, q.score.crossed, q.score.three, q.score.point, q.score.shaka) > 0.8);
    // With one hand covered, the other has to look like half of a cup.
    const half = !!other.score || Math.max(a.score.palm, a.score.cradle) > 0.5 || (a.score.fist > 0.5 && gap < 1.9);
    if (half && cupped > (near('river') ? EXPECT_CONF : MIN_CONF) && !(signing && gap > 1.5) && can('river')) {
      return { powerId: 'river', conf: 0.6 + 0.4 * cupped, handIds };
    }
  }

  let best: (SignMatch & { rank: number }) | null = null;
  const offer = (powerId: string, conf: number, h: Hand, loose = false) => {
    if (conf < (near(powerId) ? EXPECT_CONF : MIN_CONF) || !can(powerId)) return;
    const rank = conf + bonus(powerId) - (loose ? 0.3 : 0);
    if (!best || rank > best.rank) best = { powerId, conf: Math.min(conf, 0.99), handIds: [h.id], loose, rank };
  };
  for (const { h, shape, score } of poses) {
    const c = palmCenter(h);
    const line = ctx.face ? ctx.face.top.y + ctx.face.height * 0.1 : 0.27;
    // Around the line a palm keeps the reading it already has.
    const slack = ctx.current === 'hammer' ? 0.05 : ctx.current === 'cranes' ? -0.05 : 0;
    const high = c.y < line + slack;
    if (high && can('hammer')) offer('hammer', score.palm, h);
    else {
      offer('cranes', score.palm, h);
      if (score.palm < MIN_CONF) offer('cranes', score.cradle, h, true);
    }
    // With only one of the two techniques equipped, either angle casts it.
    const tipped = shape.tilt > KOI_TILT + (ctx.current === 'eclipse' ? 6 : ctx.current === 'koi' ? -6 : 0);
    offer(tipped ? (can('koi') ? 'koi' : 'eclipse') : can('eclipse') ? 'eclipse' : 'koi', score.crossed, h);
    offer('needle', score.peace, h);
    offer('bell', score.snap, h);
    // The same fist casts two techniques: upright, or thrown sideways like a punch.
    const punch = punching(shape, ctx.current === 'pistol' ? 7 : ctx.current === 'inkbreak' ? -5 : 0);
    offer(punch ? (can('pistol') ? 'pistol' : 'inkbreak') : can('inkbreak') ? 'inkbreak' : 'pistol', score.fist, h);
    offer('stag', score.horns, h);
    offer('lantern', score.shaka, h);
    offer('spire', score.point, h);
    offer('kites', score.three, h);
    offer('rivets', score.gun, h);
    offer('guard', score.thumb, h);
  }
  if (!best) return null;
  const { powerId, conf, handIds, loose } = best as SignMatch;
  return { powerId, conf, handIds, loose };
}

/** True when a raised hand is held beside the eye. */
export function isGaugePose(hands: Hand[], face: Face | null): Hand | null {
  if (!face) return null;
  for (const h of hands) {
    for (const eye of [face.left, face.right]) {
      const d = Math.min(dist(h.pts[8], eye), dist(h.pts[4], eye), dist(h.pts[12], eye));
      if (d < face.width * 0.42) return h;
    }
  }
  return null;
}
