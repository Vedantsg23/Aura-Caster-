/**
 * Convex solids that can be cut by a plane. Every stone, beam and roof in the realm is one of these,
 * so any of them can be sliced along whatever line the player draws. No three.js here, so it is testable.
 */
export type V3 = [number, number, number];
/** Points on the side `n` points to satisfy `n · p > d`. */
export interface Plane {
  n: V3;
  d: number;
}
export interface Face {
  /** Corner indices, counter-clockwise when seen from outside. */
  loop: number[];
  /** True for the fresh surface a cut leaves behind. */
  cut?: boolean;
}
export interface Solid {
  verts: V3[];
  faces: Face[];
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A regular prism, or a pyramid when `top` is 0. Four sides and `turn` at 45° make a box. */
export function prism(sides: number, bottom: number, top: number, height: number, turn = 0): Solid {
  const verts: V3[] = [];
  const h = height / 2;
  const at = (i: number, r: number, y: number): V3 => {
    const a = turn - (i / sides) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  for (let i = 0; i < sides; i++) verts.push(at(i, bottom, -h));
  const ring = verts.map((_, i) => i);
  if (top <= 0) {
    verts.push([0, h, 0]);
    return { verts, faces: [{ loop: ring.slice().reverse() }, ...ring.map((i) => ({ loop: [i, (i + 1) % sides, sides] }))] };
  }
  for (let i = 0; i < sides; i++) verts.push(at(i, top, h));
  return {
    verts,
    faces: [
      { loop: ring.slice().reverse() }, { loop: ring.map((i) => i + sides) },
      ...ring.map((i) => ({ loop: [i, (i + 1) % sides, ((i + 1) % sides) + sides, i + sides] })),
    ],
  };
}

export function box(w: number, h: number, d: number): Solid {
  const s = prism(4, Math.SQRT1_2, Math.SQRT1_2, 1, Math.PI / 4);
  return { ...s, verts: s.verts.map(([x, y, z]) => [x * w, y * h, z * d]) };
}

/** A box whose top is smaller than its base: roofs and battered walls. */
export function frustum(w: number, d: number, h: number, topW: number, topD: number): Solid {
  const s = box(1, h, 1);
  return { ...s, verts: s.verts.map(([x, y, z]) => (y > 0 ? [x * topW, y, z * topD] : [x * w, y, z * d])) };
}

/** Signed volume and centre of mass. */
export function massOf(s: Solid): { volume: number; center: V3 } {
  let volume = 0;
  const c: V3 = [0, 0, 0];
  for (const { loop } of s.faces) {
    const a = s.verts[loop[0]];
    for (let i = 1; i < loop.length - 1; i++) {
      const b = s.verts[loop[i]];
      const d = s.verts[loop[i + 1]];
      const v = dot(a, cross(b, d)) / 6;
      volume += v;
      for (let k = 0; k < 3; k++) c[k] += (v * (a[k] + b[k] + d[k])) / 4;
    }
  }
  return { volume, center: volume ? (c.map((x) => x / volume) as V3) : [0, 0, 0] };
}

/** Moves the solid so its centre of mass sits at the origin, and returns the shift. */
export function recentre(s: Solid): { solid: Solid; shift: V3 } {
  const { center } = massOf(s);
  return { solid: { ...s, verts: s.verts.map((v) => sub(v, center)) }, shift: center };
}

/** Cuts a convex solid in two. Returns null when the plane misses it or only shaves a corner. */
export function slice(s: Solid, plane: Plane, minShare = 0.02): { above: Solid; below: Solid; seam: V3[] } | null {
  const side = s.verts.map((v) => dot(plane.n, v) - plane.d);
  if (!side.some((x) => x > 1e-5) || !side.some((x) => x < -1e-5)) return null;
  const seam = new Map<string, V3>();

  const half = (sign: 1 | -1): Solid => {
    const verts: V3[] = [];
    const index = new Map<string, number>();
    const put = (key: string, v: V3) => {
      let i = index.get(key);
      if (i === undefined) index.set(key, (i = verts.push(v) - 1));
      return i;
    };
    const faces: Face[] = [];
    for (const f of s.faces) {
      const loop: number[] = [];
      f.loop.forEach((a, k) => {
        const b = f.loop[(k + 1) % f.loop.length];
        const da = side[a] * sign;
        const db = side[b] * sign;
        if (da >= 0) loop.push(put(`v${a}`, s.verts[a]));
        if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
          const key = a < b ? `${a}-${b}` : `${b}-${a}`;
          // Always worked out from the same end, so both halves share the exact corner.
          const [p, q] = a < b ? [a, b] : [b, a];
          const v = seam.get(key) ?? mix(s.verts[p], s.verts[q], side[p] / (side[p] - side[q]));
          seam.set(key, v);
          loop.push(put(key, v));
        } else if (da === 0) seam.set(`v${a}`, s.verts[a]);
      });
      const clean = loop.filter((v, i) => v !== loop[(i + 1) % loop.length]);
      if (clean.length >= 3) faces.push({ ...f, loop: clean });
    }
    // The cap: seam corners in order around the cut.
    const ring = around([...seam.entries()], plane.n);
    if (ring.length >= 3) {
      const loop = ring.map(([key, v]) => put(key, v));
      // Seen from outside the upper half looks along +n, so its cap runs the other way.
      faces.push({ loop: sign > 0 ? loop.reverse() : loop, cut: true });
    }
    return { verts, faces };
  };

  const above = half(1);
  const below = half(-1);
  const whole = massOf(s).volume;
  if (Math.min(massOf(above).volume, massOf(below).volume) < whole * minShare) return null;
  return { above, below, seam: around([...seam.entries()], plane.n).map(([, v]) => v) };
}

/** Sorts corners counter-clockwise around `n`. */
function around(points: [string, V3][], n: V3): [string, V3][] {
  const c: V3 = [0, 0, 0];
  for (const [, p] of points) for (let k = 0; k < 3; k++) c[k] += p[k] / points.length;
  const u = Math.abs(n[1]) < 0.9 ? cross([0, 1, 0], n) : cross([1, 0, 0], n);
  const v = cross(n, u);
  const angle = (p: V3) => Math.atan2(dot(sub(p, c), v), dot(sub(p, c), u));
  return points.map((p) => [p, angle(p[1])] as const).sort((a, b) => a[1] - b[1]).map(([p]) => p);
}
