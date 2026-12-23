/** The drawn things the techniques throw: cranes, koi, a bell, a hammer, ink, moons and gems. */
import { TAU, lerp, rgba, seeded } from '../math';
import type { Palette } from '../types';
import { brush, burst, disc, glow, lick, swoosh, type Ctx, type V2 } from './draw';

const INK = '#0A0A0C';

function poly(c: Ctx, pts: readonly (readonly [number, number])[], fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  for (const [x, y] of pts) c.lineTo(x, y);
  c.closePath();
  c.fill();
}
/** An ink edge around a polygon, so flat shapes read as drawn. */
function edge(c: Ctx, pts: readonly (readonly [number, number])[], width: number, color = INK) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.beginPath();
  for (const [x, y] of pts) c.lineTo(x, y);
  c.closePath();
  c.stroke();
}

/** A folded paper crane, flying along `angle`. `flap` runs from -1 (wings down) to 1 (wings up). */
export function crane(c: Ctx, x: number, y: number, size: number, angle: number, flap: number, paper: string, fold: string) {
  if (size < 1) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  // Keep the back of the bird on top when it flies left.
  if (Math.cos(angle) < 0) c.scale(1, -1);
  c.scale(size, size);
  const up = -0.95 * flap;
  const far = [[-0.28, 0], [0.24, 0], [-0.02, up * 0.86 - 0.1]] as const;
  const tail = [[-0.2, 0.1], [-0.18, -0.08], [-1.12, -0.5]] as const;
  const neck = [[0.16, 0.12], [0.2, -0.06], [0.86, -0.56], [0.8, -0.38]] as const;
  const beak = [[0.86, -0.56], [0.8, -0.38], [1.16, -0.4]] as const;
  const body = [[-0.42, 0], [0, -0.16], [0.42, 0], [0, 0.32]] as const;
  const wing = [[-0.4, 0.02], [0.36, 0.02], [-0.2, up]] as const;
  const crease = [[-0.02, 0.02], [0.36, 0.02], [-0.2, up]] as const;
  for (const p of [far, tail, neck, beak, body, wing]) edge(c, p, 0.13);
  poly(c, far, fold);
  poly(c, tail, paper);
  poly(c, neck, paper);
  poly(c, beak, fold);
  poly(c, body, fold);
  poly(c, wing, paper);
  poly(c, crease, rgba(fold, 0.55));
  c.restore();
}

/** A koi drawn along a line of points, head first. Fins and tail are licks of flame. */
export function koi(c: Ctx, spine: V2[], size: number, t: number, pal: Palette) {
  const n = spine.length - 1;
  if (n < 6 || size < 2) return;
  const at = (u: number) => spine[Math.min(n, Math.max(0, Math.round(u * n)))];
  const dir = (u: number) => {
    const a = at(Math.max(0, u - 0.08));
    const b = at(Math.min(1, u + 0.08));
    return Math.atan2(b.y - a.y, b.x - a.x);
  };
  const wide = (u: number) => size * (u < 0.24 ? 0.55 + 0.45 * Math.sin((u / 0.24) * Math.PI * 0.5) : lerp(1, 0.16, Math.pow((u - 0.24) / 0.76, 0.85)));
  const flick = (i: number) => Math.sin(t * 13 + i * 1.9);
  // Tail and fins trail behind the body as fire.
  const layers = [[INK, 1.16], [pal.accent, 1], [pal.main, 0.76], [pal.core, 0.44]] as const;
  for (const [fill, k] of layers) {
    const end = at(1);
    for (let i = -2; i <= 2; i++) lick(c, end.x, end.y, dir(1) + i * 0.3 + flick(i) * 0.1, size * (3.1 - Math.abs(i) * 0.35) * k, size * 0.85 * k, flick(i + 3) * size * 0.5, fill);
    for (const side of [-1, 1]) {
      const p = at(0.3);
      const a = dir(0.3) + side * (1.05 + flick(side) * 0.16);
      lick(c, p.x, p.y, a, size * 2.3 * k, size * 0.95 * k, side * size * 0.5, fill);
      const q = at(0.62);
      lick(c, q.x, q.y, dir(0.62) + side * 0.8, size * 1.35 * k, size * 0.55 * k, side * size * 0.3, fill);
    }
  }
  const hull = (k: number, fill: string) => {
    const left: V2[] = [];
    const right: V2[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const a = dir(u) + Math.PI / 2;
      const w = wide(u) * k;
      left.push({ x: spine[i].x + Math.cos(a) * w, y: spine[i].y + Math.sin(a) * w });
      right.push({ x: spine[i].x - Math.cos(a) * w, y: spine[i].y - Math.sin(a) * w });
    }
    c.fillStyle = fill;
    c.beginPath();
    for (const p of left) c.lineTo(p.x, p.y);
    for (const p of right.reverse()) c.lineTo(p.x, p.y);
    c.fill();
    disc(c, spine[0].x, spine[0].y, wide(0) * k, fill);
  };
  hull(1.16, INK);
  hull(1, '#FFF3DC');
  // Burning patches on a pale body.
  for (const [u, r, off] of [[0.12, 0.72, 0.1], [0.36, 0.84, -0.18], [0.6, 0.6, 0.1], [0.8, 0.4, 0]] as const) {
    const p = at(u);
    const a = dir(u) + Math.PI / 2;
    const w = wide(u);
    c.save();
    c.translate(p.x + Math.cos(a) * w * off, p.y + Math.sin(a) * w * off);
    c.rotate(dir(u));
    c.fillStyle = pal.main;
    c.beginPath();
    c.ellipse(0, 0, size * r * 0.95, w * 0.72, 0, 0, TAU);
    c.fill();
    c.fillStyle = pal.core;
    c.beginPath();
    c.ellipse(-size * 0.12, -w * 0.16, size * r * 0.5, w * 0.3, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  // Scales: rows of short arcs.
  c.strokeStyle = rgba(pal.accent, 0.6);
  c.lineWidth = Math.max(1, size * 0.05);
  c.beginPath();
  for (let i = 0; i < 9; i++) {
    const u = 0.26 + i * 0.075;
    const p = at(u);
    const a = dir(u);
    for (const o of [-0.45, 0, 0.45]) {
      const w = wide(u);
      const cx = p.x - Math.sin(a) * w * o;
      const cy = p.y + Math.cos(a) * w * o;
      c.moveTo(cx + Math.cos(a + 1.2) * w * 0.3, cy + Math.sin(a + 1.2) * w * 0.3);
      c.arc(cx, cy, w * 0.3, a + 1.2, a - 1.2, true);
    }
  }
  c.stroke();
  // Eyes and whiskers.
  const head = spine[0];
  const back = dir(0);
  for (const side of [-1, 1]) {
    const a = back + (side * Math.PI) / 2;
    const ex = head.x + Math.cos(a) * size * 0.4 + Math.cos(back) * size * 0.06;
    const ey = head.y + Math.sin(a) * size * 0.4 + Math.sin(back) * size * 0.06;
    disc(c, ex, ey, size * 0.15, INK);
    disc(c, ex - size * 0.03, ey - size * 0.04, size * 0.055, '#ffffff');
    const w = back + Math.PI + side * 0.6;
    lick(c, head.x - Math.cos(back) * size * 0.4, head.y - Math.sin(back) * size * 0.4, w, size * 1.1, size * 0.13, side * size * 0.5, pal.core);
  }
}

/** A temple bell. The hanger sits at x, y and the bell swings from it. */
export function bell(c: Ctx, x: number, y: number, h: number, swing: number, pal: Palette) {
  if (h < 4) return;
  c.save();
  c.translate(x, y);
  c.rotate(swing);
  c.scale(h, h);
  const shape = () => {
    c.beginPath();
    c.moveTo(-0.05, 0.1);
    c.bezierCurveTo(-0.24, 0.1, -0.29, 0.2, -0.3, 0.36);
    c.lineTo(-0.36, 0.9);
    c.quadraticCurveTo(-0.38, 0.98, -0.43, 1);
    c.quadraticCurveTo(0, 1.09, 0.43, 1);
    c.quadraticCurveTo(0.38, 0.98, 0.36, 0.9);
    c.lineTo(0.3, 0.36);
    c.bezierCurveTo(0.29, 0.2, 0.24, 0.1, 0.05, 0.1);
    c.closePath();
  };
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 0.07;
  c.beginPath();
  c.arc(0, 0.05, 0.08, 0, TAU);
  c.stroke();
  c.strokeStyle = pal.core;
  c.lineWidth = 0.03;
  c.stroke();
  shape();
  c.strokeStyle = INK;
  c.lineWidth = 0.06;
  c.stroke();
  c.fillStyle = pal.main;
  c.fill();
  c.save();
  c.clip();
  // One hard shadow and one hard light, then the cast bands.
  poly(c, [[0.08, 0], [0.5, 0], [0.5, 1.1], [0.16, 1.1]], pal.accent);
  poly(c, [[-0.22, 0.1], [-0.14, 0.1], [-0.2, 1.1], [-0.31, 1.1]], pal.core);
  c.strokeStyle = INK;
  c.lineWidth = 0.022;
  for (const v of [0.34, 0.58, 0.64, 0.86]) {
    c.beginPath();
    c.moveTo(-0.45, v);
    c.quadraticCurveTo(0, v + 0.07, 0.45, v);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(0, 0.38);
  c.lineTo(0, 0.6);
  c.stroke();
  for (let r = 0; r < 2; r++) for (const v of [-0.22, -0.14, -0.06, 0.06, 0.14, 0.22]) disc(c, v, 0.45 + r * 0.075, 0.021, INK);
  // The striking point: a flower.
  for (let i = 0; i < 6; i++) disc(c, Math.cos((i / 6) * TAU) * 0.05, 0.76 + Math.sin((i / 6) * TAU) * 0.05, 0.034, pal.core);
  disc(c, 0, 0.76, 0.028, INK);
  c.restore();
  c.restore();
}

/** A ring with petals instead of a plain circle. This is what the bell's sound looks like. */
export function petalRing(c: Ctx, x: number, y: number, r: number, width: number, color: string, petals = 12, rot = 0) {
  if (r < 2 || width < 0.4) return;
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i < petals; i++) {
    const a = rot + (i / petals) * TAU;
    const b = rot + ((i + 1) / petals) * TAU;
    const m = (a + b) / 2;
    if (!i) c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    c.quadraticCurveTo(x + Math.cos(m) * r * 1.3, y + Math.sin(m) * r * 1.3, x + Math.cos(b) * r, y + Math.sin(b) * r);
  }
  c.closePath();
  c.stroke();
}

/** A smith's hammer. `heat` runs from cold iron at 0 to white hot at 1. The head is centred on x, y. */
export function hammer(c: Ctx, x: number, y: number, size: number, angle: number, heat: number, pal: Palette) {
  if (size < 3) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(size, size);
  const grip = [[-0.13, 0.4], [0.13, 0.4], [0.1, 2.1], [-0.1, 2.1]] as const;
  const head = [[-1.05, -0.36], [-0.86, -0.52], [0.7, -0.52], [1.12, -0.26], [1.12, 0.26], [0.7, 0.5], [-0.86, 0.5], [-1.05, 0.36]] as const;
  edge(c, grip, 0.12);
  poly(c, grip, '#8A4B2A');
  poly(c, [[0, 0.4], [0.13, 0.4], [0.1, 2.1], [0, 2.1]], '#5E2E1A');
  for (let i = 0; i < 5; i++) poly(c, [[-0.13, 1.1 + i * 0.18], [0.13, 1.02 + i * 0.18], [0.13, 1.1 + i * 0.18], [-0.13, 1.18 + i * 0.18]], pal.accent);
  edge(c, head, 0.14);
  poly(c, head, '#4A4F63');
  poly(c, [[-1.05, -0.36], [-0.86, -0.52], [0.7, -0.52], [1.12, -0.26], [0.7, -0.2], [-0.86, -0.2]], '#8089A8');
  poly(c, [[-1.05, 0.36], [-0.86, 0.12], [0.7, 0.12], [1.12, 0.26], [0.7, 0.5], [-0.86, 0.5]], '#2A2D3D');
  // Heat soaks in from the striking faces.
  c.save();
  c.beginPath();
  for (const [px, py] of head) c.lineTo(px, py);
  c.clip();
  for (const [fill, reach] of [[pal.main, 1.15], [pal.accent, 0.8], [pal.core, 0.42]] as const) {
    const d = reach * heat;
    poly(c, [[-1.2, -0.7], [-1.05 + d, -0.7], [-1.05 + d * 0.72, 0], [-1.05 + d, 0.7], [-1.2, 0.7]], fill);
    poly(c, [[1.2, -0.7], [1.12 - d, -0.7], [1.12 - d * 0.72, 0], [1.12 - d, 0.7], [1.2, 0.7]], fill);
  }
  c.restore();
  // A star stamped in the iron.
  c.fillStyle = heat > 0.5 ? '#ffffff' : pal.core;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    c.lineTo(Math.cos(a) * (i % 2 ? 0.12 : 0.3), Math.sin(a) * (i % 2 ? 0.12 : 0.3));
  }
  c.fill();
  c.restore();
}

/** A thrown blot of ink with drips and satellites. */
export function splat(c: Ctx, x: number, y: number, r: number, seed: number, fill: string) {
  const rnd = seeded(seed);
  const n = 26;
  const pts: V2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const q = r * (i % 2 ? 0.5 + rnd() * 0.12 : 0.62 + rnd() * rnd() * 0.75);
    pts.push({ x: x + Math.cos(a) * q, y: y + Math.sin(a) * q });
    if (i % 2 === 0 && rnd() < 0.6) disc(c, x + Math.cos(a) * r * (1.15 + rnd() * 0.6), y + Math.sin(a) * r * (1.15 + rnd() * 0.6), r * (0.03 + rnd() * 0.08), fill);
  }
  c.fillStyle = fill;
  c.beginPath();
  pts.forEach((p, i) => {
    const m = pts[(i + 1) % n];
    c[i ? 'quadraticCurveTo' : 'moveTo'](p.x, p.y, (p.x + m.x) / 2, (p.y + m.y) / 2);
  });
  c.closePath();
  c.fill();
}

/** One loaded sumi stroke with dry bristle marks at the end. */
export function sumi(c: Ctx, a: V2, b: V2, width: number, bend: number, seed: number, reveal: number, fill: string) {
  if (reveal <= 0) return;
  const rnd = seeded(seed);
  const nx = -(b.y - a.y);
  const ny = b.x - a.x;
  const l = Math.hypot(nx, ny) || 1;
  const pts = (off: number, from: number, to: number) => Array.from({ length: 15 }, (_, i) => {
    const u = lerp(from, to, i / 14);
    const o = off + Math.sin(u * Math.PI) * bend;
    return { x: lerp(a.x, b.x, u) + (nx / l) * o, y: lerp(a.y, b.y, u) + (ny / l) * o };
  });
  const end = Math.min(1, reveal);
  brush(c, pts(0, 0, end * 0.94), width, fill, 0.3);
  for (let i = 0; i < 7; i++) {
    const off = (i / 6 - 0.5) * width * 0.72;
    brush(c, pts(off, end * (0.3 + rnd() * 0.2), end * (0.9 + rnd() * 0.14)), width * (0.08 + rnd() * 0.1), fill, 0.2);
  }
}

/** A crescent moon. `phase` is how far the shadow has slid across, 0 full to 1 gone. */
export function crescent(c: Ctx, x: number, y: number, r: number, phase: number, angle: number, light: string, shade: string, dark: string) {
  disc(c, x, y, r, light);
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.clip();
  for (const [dx, dy, q] of [[-0.42, -0.3, 0.2], [0.2, 0.34, 0.26], [-0.2, 0.42, 0.13], [0.4, -0.36, 0.15], [-0.62, 0.16, 0.12]]) disc(c, x + dx * r, y + dy * r, q * r, shade);
  const d = lerp(2.2, 0.26, phase) * r;
  disc(c, x + Math.cos(angle) * d, y + Math.sin(angle) * d, r * 1.04, dark);
  c.restore();
}

/** A faceted stone, turning. */
export function gem(c: Ctx, x: number, y: number, r: number, t: number, pal: Palette) {
  if (r <= 1) return;
  const { main, accent, core } = pal;
  const tt = Math.floor(t * 16) / 16;
  glow(c, x, y, r * 2.8, main, 0.85);
  const n = 7;
  const rim = (k: number, off: number, rot: number) => Array.from({ length: n }, (_, i) => {
    const a = rot + ((i + off) / n) * TAU;
    return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k] as const;
  });
  // Slivers in orbit, one half behind the stone.
  const sliver = (i: number) => {
    const a = tt * 3.2 + (i / 6) * TAU;
    const px = x + Math.cos(a) * r * 1.75;
    const py = y + Math.sin(a) * r * 0.62 + Math.cos(a) * r * 0.3;
    const q = r * (0.2 + 0.06 * Math.sin(a));
    const pts = [[px, py - q * 1.7], [px + q * 0.7, py], [px, py + q * 1.7], [px - q * 0.7, py]] as const;
    edge(c, pts, r * 0.07);
    poly(c, pts, i % 2 ? core : main);
  };
  for (let i = 0; i < 6; i++) if (Math.sin(tt * 3.2 + (i / 6) * TAU) < 0) sliver(i);
  const outer = rim(1, 0, tt * 1.4);
  const inner = rim(0.56, 0.5, tt * 1.4 + 0.12);
  edge(c, outer, r * 0.13);
  outer.forEach((p, i) => {
    const q = outer[(i + 1) % n];
    const a = inner[i];
    const b = inner[(i + n - 1) % n];
    // Facets catch light by the way they face, so the stone flashes as it turns.
    const face = Math.sin(tt * 1.4 + (i / n) * TAU + 0.8);
    poly(c, [p, q, a], face < -0.35 ? core : face < 0.45 ? main : accent);
    poly(c, [p, a, b], face < -0.6 ? main : accent);
  });
  poly(c, inner, main);
  poly(c, [inner[0], inner[1], inner[2], inner[3]], core);
  for (let i = 0; i < 6; i++) if (Math.sin(tt * 3.2 + (i / 6) * TAU) >= 0) sliver(i);
  glow(c, x, y, r * 0.9, core, 0.7);
}

/** A long blade of light. The point is at the far end. */
export function needle(c: Ctx, x: number, y: number, len: number, width: number, angle: number, pal: Palette) {
  if (len < 2) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const hull = [[0, 0], [len * 0.16, -width], [len, 0], [len * 0.16, width]] as const;
  edge(c, hull, width * 0.55);
  poly(c, hull, pal.main);
  poly(c, [[0, 0], [len * 0.16, width], [len, 0]], pal.accent);
  poly(c, [[len * 0.05, -width * 0.1], [len * 0.17, -width * 0.62], [len * 0.92, -width * 0.02]], pal.core);
  c.restore();
}

/** Hot plates that float in a ring, like armour laid out around a forge. */
export function plates(c: Ctx, x: number, y: number, r: number, count: number, rot: number, heat: number, pal: Palette, flat = 1) {
  for (let i = 0; i < count; i++) {
    const a = rot + (i / count) * TAU;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r * flat;
    const w = (r * TAU) / count / 2.5;
    const h = w * 0.62;
    c.save();
    c.translate(px, py);
    c.rotate(a + Math.PI / 2);
    const hull = [[-w, h], [-w * 0.8, -h], [w * 0.8, -h], [w, h], [0, h * 1.5]] as const;
    edge(c, hull, w * 0.2);
    poly(c, hull, '#4A4F63');
    poly(c, [[0, -h], [w * 0.8, -h], [w, h], [0, h * 1.5]], '#2A2D3D');
    const q = heat * (0.75 + 0.25 * Math.sin(rot * 9 + i));
    poly(c, [[-w, h], [w, h], [0, h * 1.5]], pal.main);
    poly(c, [[-w * 0.95, h * lerp(1, -0.2, q)], [w * 0.95, h * lerp(1, -0.2, q)], [w, h], [0, h * 1.5], [-w, h]], pal.main);
    poly(c, [[-w * 0.97, h * lerp(1, 0.4, q)], [w * 0.97, h * lerp(1, 0.4, q)], [w, h], [0, h * 1.5], [-w, h]], pal.core);
    disc(c, 0, -h * 0.5, w * 0.12, INK);
    c.restore();
  }
}

/** Tall grass along the bottom edge, bent by the wind. */
export function reeds(c: Ctx, w: number, h: number, t: number, fill: string, tall: number) {
  for (let i = 0; i < 46; i++) {
    const rnd = seeded(i + 200);
    const x = (i / 45) * w * 1.06 - w * 0.03;
    const len = h * tall * (0.45 + rnd() * 0.75);
    const sway = Math.sin(t * 1.7 + x * 0.004 + rnd()) * len * 0.12 + len * 0.16;
    lick(c, x, h * 1.02, -Math.PI / 2 + 0.05, len, h * 0.02, sway, fill);
    if (i % 4 === 0) lick(c, x + sway * 0.8, h * 1.02 - len * 0.72, -Math.PI / 2 + 0.7, len * 0.42, h * 0.032, sway * 0.5, fill);
  }
}

/** Flying cranes in a tilted ring. Call it once for the birds behind the hand and once for those in front. */
export function flock(
  c: Ctx, x: number, y: number, r: number, t: number, count: number, size: number, front: boolean, pal: Palette, flat = 0.42,
) {
  for (let i = 0; i < count; i++) {
    const rnd = seeded(i + 61);
    const lane = 0.78 + rnd() * 0.5;
    const a = t * (3.1 / lane) + (i / count) * TAU + rnd() * 0.4;
    const depth = Math.sin(a);
    if (depth > 0 !== front) continue;
    const px = x + Math.cos(a) * r * lane;
    const py = y + Math.sin(a) * r * lane * flat + (rnd() - 0.5) * r * 0.75;
    const heading = Math.atan2(Math.cos(a) * flat, -Math.sin(a));
    crane(c, px, py, size * (0.8 + depth * 0.32), heading, Math.sin(t * 15 + i * 2.2), i % 4 ? '#ffffff' : pal.main, i % 4 ? pal.accent : '#0B4F86');
  }
}

/** A wave crest that curls over, as in a woodblock print. */
export function crest(c: Ctx, x: number, y: number, r: number, dir: 1 | -1, body: string, foam: string) {
  swoosh(c, x, y, r, dir > 0 ? Math.PI : 0, dir * 3.9, r * 0.62, INK, { grow: -0.42, belly: 0.3 });
  swoosh(c, x, y, r, dir > 0 ? Math.PI : 0, dir * 3.8, r * 0.46, body, { grow: -0.42, belly: 0.3 });
  swoosh(c, x, y, r * 1.04, dir > 0 ? Math.PI * 1.1 : -Math.PI * 0.1, dir * 3, r * 0.17, foam, { grow: -0.42, belly: 0.5 });
  for (let i = 0; i < 4; i++) {
    const a = (dir > 0 ? Math.PI * 1.55 : Math.PI * 1.45) + dir * i * 0.42;
    const q = r * (0.98 - i * 0.05);
    disc(c, x + Math.cos(a) * q, y + Math.sin(a) * q, r * (0.17 - i * 0.02), foam);
  }
}

/** Burst with an ink edge, a coloured body and a hot middle. */
export function spark(c: Ctx, x: number, y: number, r: number, seed: number, color: string, core: string) {
  for (const [k, fill] of [[1.12, INK], [1, color], [0.6, core]] as const) {
    c.fillStyle = fill;
    burst(c, x, y, r * k, 9, seed, 0.45);
    c.fill();
  }
}

/** A paper lantern with a flame inside. */
export function lantern(c: Ctx, x: number, y: number, r: number, sway: number, pal: Palette) {
  if (r < 2) return;
  c.save();
  c.translate(x, y);
  c.rotate(sway);
  c.scale(r, r);
  c.lineJoin = 'round';
  poly(c, [[-0.5, -1.22], [0.5, -1.22], [0.5, -0.94], [-0.5, -0.94]], INK);
  poly(c, [[-0.42, 0.94], [0.42, 0.94], [0.42, 1.16], [-0.42, 1.16]], INK);
  disc(c, 0, 0, 1.12, INK);
  disc(c, 0, 0, 1, pal.main);
  c.save();
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  c.clip();
  c.fillStyle = pal.accent;
  c.fillRect(0.42, -1, 1, 2);
  c.fillStyle = pal.core;
  c.beginPath();
  c.ellipse(-0.1, 0.12, 0.46, 0.66, 0, 0, TAU);
  c.fill();
  c.restore();
  c.strokeStyle = rgba(INK, 0.65);
  c.lineWidth = 0.055;
  c.beginPath();
  for (const v of [-0.66, -0.34, 0, 0.34, 0.66]) {
    const w = Math.sqrt(1 - v * v);
    c.moveTo(-w, v);
    c.quadraticCurveTo(0, v + 0.14, w, v);
  }
  c.stroke();
  for (const k of [-0.14, 0, 0.14]) lick(c, k, 1.1, Math.PI / 2, 0.75, 0.12, sway * 0.8, pal.accent);
  c.restore();
}

/** A diamond kite with a ribbon tail. It flies nose first along `angle`. */
export function kite(c: Ctx, x: number, y: number, size: number, angle: number, t: number, pal: Palette) {
  if (size < 2) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(size, size);
  // The tail lags behind in a wave.
  const tail = Array.from({ length: 13 }, (_, i) => ({ x: -0.9 - i * 0.2, y: Math.sin(t * 12 - i * 0.75) * 0.035 * i }));
  brush(c, tail, 0.2, INK, 0.1);
  brush(c, tail, 0.1, pal.core, 0.1);
  for (const i of [3, 6, 9, 12]) {
    const q = tail[i];
    const bow = [[q.x, q.y], [q.x - 0.13, q.y - 0.2], [q.x + 0.13, q.y - 0.2], [q.x - 0.13, q.y + 0.2], [q.x + 0.13, q.y + 0.2]] as const;
    edge(c, bow, 0.07);
    poly(c, bow, pal.accent);
  }
  const hull = [[1, 0], [0.18, -0.72], [-0.95, 0], [0.18, 0.72]] as const;
  edge(c, hull, 0.16);
  poly(c, hull, pal.main);
  poly(c, [[1, 0], [0.18, 0.72], [0.18, 0]], pal.accent);
  poly(c, [[0.18, 0], [0.18, -0.72], [-0.95, 0]], pal.core);
  c.strokeStyle = INK;
  c.lineWidth = 0.055;
  c.beginPath();
  c.moveTo(1, 0);
  c.lineTo(-0.95, 0);
  c.moveTo(0.18, -0.72);
  c.lineTo(0.18, 0.72);
  c.stroke();
  // Painted eye.
  disc(c, 0.42, 0, 0.15, '#ffffff');
  disc(c, 0.46, 0, 0.08, INK);
  c.restore();
}

/** One side of a stag's antlers, grown by `k` from 0 to 1 out of x, y. */
export function antler(c: Ctx, x: number, y: number, size: number, side: 1 | -1, k: number, fill: string, bloom: string, width = 1) {
  const branch = (pts: [number, number][], from: number, w: number) => {
    const g = (k - from) / (1 - from);
    if (g <= 0) return;
    const n = 14;
    const line = Array.from({ length: n + 1 }, (_, i) => {
      const u = (i / n) * Math.min(1, g);
      const [a, b, d] = pts;
      const v = 1 - u;
      return { x: x + side * size * (v * v * a[0] + 2 * v * u * b[0] + u * u * d[0]), y: y - size * (v * v * a[1] + 2 * v * u * b[1] + u * u * d[1]) };
    });
    brush(c, line, size * w * width, fill, 0.16);
    if (g >= 0.9 && bloom) {
      const tip = line[n];
      for (let i = 0; i < 5; i++) disc(c, tip.x + Math.cos(i * 1.257) * size * 0.036, tip.y + Math.sin(i * 1.257) * size * 0.036, size * 0.032, bloom);
      disc(c, tip.x, tip.y, size * 0.02, INK);
    }
  };
  branch([[0, 0], [0.62, 0.22], [0.86, 1.2]], 0, 0.13);
  branch([[0.24, 0.13], [0.2, 0.36], [0.34, 0.62]], 0.2, 0.08);
  branch([[0.48, 0.36], [0.4, 0.66], [0.52, 1.04]], 0.35, 0.08);
  branch([[0.6, 0.5], [0.96, 0.52], [1.2, 0.86]], 0.45, 0.08);
  branch([[0.74, 0.78], [0.68, 1], [0.7, 1.36]], 0.55, 0.06);
}

/** A stag at full gallop. `gait` is the stride phase in radians. It faces `dir`. */
export function stag(c: Ctx, x: number, y: number, size: number, dir: 1 | -1, gait: number, fill: string, rim: string) {
  c.save();
  c.translate(x, y);
  c.scale(size * dir, size);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const pass = (grow: number, color: string) => {
    c.strokeStyle = c.fillStyle = color;
    // Legs reach and gather in pairs.
    for (const [hx, hy, ph] of [[0.62, 0.1, 0], [0.5, 0.12, 0.7], [-0.62, 0.08, 2.6], [-0.74, 0.06, 3.3]] as const) {
      const s = Math.sin(gait + ph);
      const q = Math.cos(gait + ph);
      const kx = hx + s * 0.34;
      const ky = hy + 0.42 - Math.max(0, q) * 0.12;
      c.lineWidth = 0.13 + grow;
      c.beginPath();
      c.moveTo(hx, hy);
      c.lineTo(kx, ky);
      c.stroke();
      c.lineWidth = 0.075 + grow;
      c.beginPath();
      c.moveTo(kx, ky);
      c.lineTo(kx + s * 0.32 - 0.12, ky + 0.42 - Math.max(0, q) * 0.24);
      c.stroke();
    }
    c.lineWidth = grow;
    c.beginPath();
    c.moveTo(-0.95, -0.16);
    c.bezierCurveTo(-0.6, -0.4, 0.2, -0.24, 0.52, -0.34);
    c.lineTo(0.9, -0.92);
    c.lineTo(1.3, -0.82);
    c.lineTo(1.34, -0.7);
    c.lineTo(1.02, -0.6);
    c.bezierCurveTo(0.94, -0.2, 0.9, 0.14, 0.62, 0.24);
    c.bezierCurveTo(0.2, 0.16, -0.3, 0.12, -0.66, 0.24);
    c.bezierCurveTo(-1, 0.2, -1.04, 0, -0.95, -0.16);
    c.closePath();
    c.fill();
    if (grow) c.stroke();
    for (const [a, b, d, e, f, g] of [[0.94, -0.92, 0.6, -1.3, 0.72, -1.86], [0.98, -0.94, 1.16, -1.3, 1.2, -1.8], [0.72, -1.26, 0.46, -1.34, 0.36, -1.64], [1.1, -1.3, 1.36, -1.36, 1.46, -1.66], [0.67, -1.5, 0.86, -1.56, 0.9, -1.84]]) {
      c.lineWidth = 0.055 + grow;
      c.beginPath();
      c.moveTo(a, b);
      c.quadraticCurveTo(d, e, f, g);
      c.stroke();
    }
  };
  pass(0.1, rim);
  pass(0, fill);
  disc(c, 1.02, -0.8, 0.045, rim);
  c.restore();
}

/** A tall column of wind, narrow where it touches down. */
export function funnel(c: Ctx, x: number, bottom: number, top: number, wide: number, t: number, pal: Palette) {
  const n = 13;
  for (let i = 0; i < n; i++) {
    const u = (i + ((t * 2.2) % 1)) / n;
    const y = lerp(bottom, top, u);
    const r = wide * (0.1 + Math.pow(u, 1.35) * 0.95);
    const cx = x + Math.sin(u * 5 - t * 5) * wide * 0.13 * u;
    const from = t * (13 - u * 6) + i * 2.4;
    const w = wide * 0.13 * (0.5 + u);
    swoosh(c, cx, y, r, from, 3.7, w * 1.6, INK, { flat: 0.26, belly: 0.5 });
    swoosh(c, cx, y, r, from, 3.7, w, [pal.main, pal.core, pal.accent][i % 3], { flat: 0.26, belly: 0.5 });
  }
}

/** A hot rivet in flight. */
export function rivet(c: Ctx, x: number, y: number, r: number, angle: number, pal: Palette) {
  lick(c, x, y, angle + Math.PI, r * 7, r * 1.9, 0, pal.main);
  lick(c, x, y, angle + Math.PI, r * 4.4, r * 1.1, 0, pal.core);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const shaft = [[-r * 1.4, -r * 0.5], [r * 0.6, -r * 0.5], [r * 0.6, r * 0.5], [-r * 1.4, r * 0.5]] as const;
  edge(c, shaft, r * 0.4);
  poly(c, shaft, '#8089A8');
  disc(c, r * 0.6, 0, r * 1.18, INK);
  disc(c, r * 0.6, 0, r, pal.main);
  disc(c, r * 0.7, -r * 0.18, r * 0.52, pal.core);
  c.restore();
}

/** An iron shield, broad side to the viewer. */
export function shield(c: Ctx, x: number, y: number, r: number, heat: number, pal: Palette) {
  if (r < 3) return;
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  const hull = [[-0.82, -0.86], [0, -1.08], [0.82, -0.86], [0.9, 0.1], [0.5, 0.82], [0, 1.2], [-0.5, 0.82], [-0.9, 0.1]] as const;
  const inner = hull.map(([a, b]) => [a * 0.76, b * 0.76] as const);
  edge(c, hull, 0.16);
  poly(c, hull, pal.main);
  poly(c, [[0, -1.08], [0.82, -0.86], [0.9, 0.1], [0.5, 0.82], [0, 1.2]], pal.accent);
  edge(c, inner, 0.07);
  poly(c, inner, '#6D748F');
  poly(c, inner.filter(([a]) => a >= 0), '#3E4358');
  poly(c, [[-0.12, -0.82], [0.12, -0.82], [0.12, 0.88], [0, 0.92], [-0.12, 0.88]], heat > 0.4 ? pal.core : pal.main);
  poly(c, [[-0.66, -0.14], [0.66, -0.14], [0.66, 0.1], [-0.66, 0.1]], heat > 0.4 ? pal.core : pal.main);
  disc(c, 0, -0.02, 0.3, INK);
  disc(c, 0, -0.02, 0.23, pal.main);
  disc(c, -0.05, -0.08, 0.11, pal.core);
  for (const [a, b] of hull) {
    disc(c, a * 0.88, b * 0.88, 0.07, INK);
    disc(c, a * 0.88, b * 0.88, 0.045, pal.core);
  }
  c.restore();
}
