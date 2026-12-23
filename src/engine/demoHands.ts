/**
 * Synthetic hands for demo mode. They produce the same 21 landmarks as a real hand, so a
 * mouse click runs through the real classifier, charge ring, seal chain and battle rules.
 */
import { lerp } from './math';
import type { Hand, Pt } from './types';

type V3 = [number, number, number];
export type PoseName = 'relaxed' | 'palm' | 'fist' | 'peace' | 'crossed' | 'snap' | 'cup';

const MCP: V3[] = [[-0.33, -0.93, 0], [-0.08, -1, -0.02], [0.17, -0.94, 0], [0.38, -0.8, 0.03]];
const LEN = [[0.42, 0.26, 0.22], [0.47, 0.3, 0.23], [0.43, 0.28, 0.22], [0.33, 0.2, 0.19]];

const straight = (f: number, lean: number, z = 0): V3[] => {
  let [x, y] = MCP[f];
  let d = MCP[f][2];
  return LEN[f].map((l) => {
    x += Math.sin(lean) * l;
    y -= Math.cos(lean) * l;
    d += z * l;
    return [x, y, d];
  });
};
const curled = (f: number): V3[] => {
  const [x, y, z] = MCP[f];
  return [[x, y - 0.12, z - 0.36], [x + 0.01, y + 0.16, z - 0.42], [x + 0.02, y + 0.3, z - 0.24]];
};
const THUMB_OUT: V3[] = [[-0.28, -0.2, -0.05], [-0.55, -0.45, -0.08], [-0.78, -0.68, -0.1], [-0.95, -0.86, -0.1]];
const THUMB_IN: V3[] = [[-0.26, -0.24, -0.1], [-0.4, -0.5, -0.28], [-0.24, -0.68, -0.44], [0, -0.72, -0.48]];

function build(thumb: V3[], fingers: V3[][]): V3[] {
  const out: V3[] = [[0, 0, 0], ...thumb];
  fingers.forEach((f, i) => out.push(MCP[i], ...f));
  return out;
}

const POSES: Record<PoseName, V3[]> = {
  palm: build(THUMB_OUT, [straight(0, -0.16), straight(1, -0.02), straight(2, 0.13), straight(3, 0.32)]),
  relaxed: build(THUMB_OUT, [
    [[-0.38, -1.2, -0.2], [-0.38, -1.3, -0.36], [-0.36, -1.28, -0.5]], [[-0.1, -1.28, -0.22], [-0.1, -1.36, -0.42], [-0.08, -1.3, -0.56]],
    [[0.18, -1.2, -0.24], [0.18, -1.26, -0.44], [0.18, -1.18, -0.56]], [[0.42, -1.02, -0.2], [0.42, -1.06, -0.36], [0.4, -0.99, -0.46]],
  ]),
  fist: build(THUMB_IN, [curled(0), curled(1), curled(2), curled(3)]),
  peace: build(THUMB_IN, [straight(0, -0.2), straight(1, 0.16), curled(2), curled(3)]),
  crossed: build(THUMB_IN, [straight(0, 0.3, 0.1), straight(1, -0.26, -0.2), curled(2), curled(3)]),
  snap: build(
    [[-0.3, -0.24, -0.12], [-0.52, -0.52, -0.3], [-0.5, -0.86, -0.46], [-0.36, -1.12, -0.52]],
    [
      [[-0.44, -1.32, -0.1], [-0.48, -1.55, -0.16], [-0.5, -1.74, -0.2]], [[-0.14, -1.34, -0.26], [-0.24, -1.32, -0.48], [-0.34, -1.16, -0.56]],
      [[0.18, -1.14, -0.3], [0.17, -0.95, -0.44], [0.17, -0.8, -0.34]], curled(3),
    ],
  ),
  cup: build(THUMB_OUT, [straight(0, 0.12, -0.35), straight(1, 0.1, -0.35), straight(2, 0.12, -0.35), straight(3, 0.18, -0.35)]),
};

export interface DemoHandState {
  id: number;
  x: number;
  y: number;
  size: number;
  rot: number;
  mirror: boolean;
  pts: V3[];
}

export const newDemoHand = (id: number, x: number, y: number, mirror: boolean): DemoHandState => ({
  id, x, y, size: 0.12, rot: 0, mirror, pts: POSES.relaxed.map((p) => [...p] as V3),
});

/** Eases a synthetic hand toward a pose and position. */
export function moveDemoHand(h: DemoHandState, to: { x: number; y: number; rot: number; size: number; pose: PoseName }, dt: number) {
  const k = 1 - Math.exp(-dt * 16);
  h.x = lerp(h.x, to.x, k);
  h.y = lerp(h.y, to.y, k);
  h.rot = lerp(h.rot, to.rot, k);
  h.size = lerp(h.size, to.size, k);
  const target = POSES[to.pose];
  h.pts.forEach((p, i) => {
    for (let j = 0; j < 3; j++) p[j] = lerp(p[j], target[i][j], k);
  });
}

export function toHand(h: DemoHandState): Hand {
  const c = Math.cos(h.rot);
  const s = Math.sin(h.rot);
  const m = h.mirror ? -1 : 1;
  // Pose space puts the wrist at the origin, so lift it to centre the palm on (x, y).
  const pts: Pt[] = h.pts.map(([px, py, pz]) => {
    const x = px * m;
    const y = py + 0.72;
    return { x: h.x + (x * c - y * s) * h.size, y: h.y + (x * s + y * c) * h.size, z: pz * h.size };
  });
  return { id: h.id, pts, label: h.mirror ? 'Left' : 'Right', score: 1 };
}

export interface DemoStep {
  pose: PoseName;
  hands: 1 | 2;
  rot: number;
  raise?: boolean;
  /** Distance between the two hands, in palm sizes. */
  gap?: number;
  seconds: number;
}

/** What the synthetic hands do to perform each built-in sign. */
export const DEMO_MOVES: Record<string, DemoStep[]> = {
  void: [{ pose: 'crossed', hands: 1, rot: 0, seconds: 2.2 }],
  katon: [{ pose: 'crossed', hands: 1, rot: 1.15, seconds: 1.9 }],
  purple: [{ pose: 'snap', hands: 1, rot: 0, seconds: 2.2 }],
  blackflash: [{ pose: 'fist', hands: 1, rot: 0, seconds: 1.2 }],
  rasengan: [{ pose: 'palm', hands: 1, rot: 0, seconds: 2 }],
  chidori: [{ pose: 'peace', hands: 1, rot: 0, seconds: 1.8 }],
  kamehameha: [
    { pose: 'cup', hands: 2, rot: 0.35, gap: 1.35, seconds: 1.5 },
    { pose: 'palm', hands: 2, rot: 0.2, gap: 4.4, seconds: 1.4 },
  ],
  spiritbomb: [{ pose: 'palm', hands: 1, rot: 0, raise: true, seconds: 3.4 }],
  saiyan: [{ pose: 'fist', hands: 2, rot: 0, gap: 4.2, seconds: 2.6 }],
};
