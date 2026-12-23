/** Drawing tools for the illustrated heroes: inked cel shapes, hair, faces and hands on a plain 2D canvas. */
import { TAU, lerp } from '../engine/math';
import { disc, glow, type Ctx, type V2 } from '../engine/vfx/draw';

export const INK = '#0A0A0C';

const paths = new Map<string, Path2D>();
/** SVG path data, parsed once. */
export function path(d: string) {
  let p = paths.get(d);
  if (!p) paths.set(d, (p = new Path2D(d)));
  return p;
}

/** A flat shape with hard shadow shapes clipped inside it and a pen line around it. */
export function cel(c: Ctx, d: string, fill: string, shades: [string, string][] = [], ink = 7) {
  const p = path(d);
  c.fillStyle = fill;
  c.fill(p);
  if (shades.length) {
    c.save();
    c.clip(p);
    for (const [s, color] of shades) {
      c.fillStyle = color;
      c.fill(path(s));
    }
    c.restore();
  }
  if (ink) line(c, d, ink);
}

export function line(c: Ctx, d: string, width: number, color = INK) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.stroke(path(d));
}

/** Runs the same drawing on both sides of the body. `side` is 1 on the right of the picture. */
export function mirror(c: Ctx, draw: (side: 1 | -1) => void) {
  for (const side of [-1, 1] as const) {
    c.save();
    c.scale(side, 1);
    draw(side);
    c.restore();
  }
}

/* --------------------------------- Hair --------------------------------- */

/** Root start x, y, root end x, y, tip x, y, bend, and how far the tip sways. */
export type Lock = [number, number, number, number, number, number, number, number?];
export interface HairColors { base: string; shade: string; shine: string }

function lockShape([ax, ay, bx, by, tx, ty, bend, sway = 10]: Lock, t: number, i: number) {
  const x = tx + Math.sin(t * 2.1 + i * 0.7) * sway;
  const y = ty + Math.cos(t * 1.7 + i) * sway * 0.4;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const l = Math.hypot(x - mx, y - my) || 1;
  const nx = (-(y - my) / l) * bend;
  const ny = ((x - mx) / l) * bend;
  const ctl = (px: number, py: number, u: number): V2 => ({ x: lerp(px, x, u) + nx, y: lerp(py, y, u) + ny });
  return { a: { x: ax, y: ay }, b: { x: bx, y: by }, m: { x: mx, y: my }, tip: { x, y }, ca: ctl(ax, ay, 0.5), cb: ctl(bx, by, 0.5), cm: ctl(mx, my, 0.5) };
}

export function hair(c: Ctx, locks: Lock[], col: HairColors, t: number, ink = 7) {
  const shapes = locks.map((l, i) => lockShape(l, t, i));
  const trace = (s: (typeof shapes)[number]) => {
    c.beginPath();
    c.moveTo(s.a.x, s.a.y);
    c.quadraticCurveTo(s.ca.x, s.ca.y, s.tip.x, s.tip.y);
    c.quadraticCurveTo(s.cb.x, s.cb.y, s.b.x, s.b.y);
    c.closePath();
  };
  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const s of shapes) {
    // Each lock overlaps the previous one, so inner lines show only where hair separates.
    trace(s);
    c.strokeStyle = INK;
    c.lineWidth = ink * 2;
    c.stroke();
  }
  for (const s of shapes) {
    trace(s);
    c.strokeStyle = INK;
    c.lineWidth = ink * 0.8;
    c.stroke();
    c.fillStyle = col.base;
    c.fill();
    c.fillStyle = col.shade;
    c.beginPath();
    c.moveTo(s.m.x, s.m.y);
    c.quadraticCurveTo(s.cm.x, s.cm.y, s.tip.x, s.tip.y);
    c.quadraticCurveTo(s.cb.x, s.cb.y, s.b.x, s.b.y);
    c.closePath();
    c.fill();
    c.fillStyle = col.shine;
    const q = (u: number, k: number): V2 => {
      const e = (p: V2, m: V2, z: V2) => ({ x: (1 - u) ** 2 * p.x + 2 * u * (1 - u) * m.x + u * u * z.x, y: (1 - u) ** 2 * p.y + 2 * u * (1 - u) * m.y + u * u * z.y });
      const p = e(s.a, s.ca, s.tip);
      const r = e(s.m, s.cm, s.tip);
      return { x: lerp(p.x, r.x, k), y: lerp(p.y, r.y, k) };
    };
    const pts = [q(0.24, 0.25), q(0.5, 0.2), q(0.42, 0.75), q(0.28, 0.8)];
    c.beginPath();
    pts.forEach((p) => c.lineTo(p.x, p.y));
    c.fill();
  }
}

/** Filled outline of a lock group. Used for the shadow that a fringe casts on the face. */
export function hairShadow(c: Ctx, locks: Lock[], color: string, t: number, dx: number, dy: number) {
  c.save();
  c.translate(dx, dy);
  c.fillStyle = color;
  locks.forEach((l, i) => {
    const s = lockShape(l, t, i);
    c.beginPath();
    c.moveTo(s.a.x, s.a.y);
    c.quadraticCurveTo(s.ca.x, s.ca.y, s.tip.x, s.tip.y);
    c.quadraticCurveTo(s.cb.x, s.cb.y, s.b.x, s.b.y);
    c.fill();
  });
  c.restore();
}

/* --------------------------------- Face --------------------------------- */

export interface FaceStyle {
  skin: string;
  shade: string;
  blush: string;
  iris: string;
  irisDark: string;
  brow: string;
  /** Eye height. Rounder eyes look younger. */
  open: number;
  /** Extra tilt of the brows, in pixels. Higher is angrier. */
  scowl: number;
  mouth: 'smile' | 'grin' | 'shout';
  lashes: boolean;
}

export const HEAD = 'M-112,-40 C-118,20 -110,62 -92,92 C-74,122 -34,160 0,170 C34,160 74,122 92,92 C110,62 118,20 112,-40 C108,-120 60,-160 0,-160 C-60,-160 -108,-120 -112,-40 Z';

export function blinkAt(t: number) {
  const k = (t % 4.3) - 4.1;
  return k > 0 ? Math.sin((k / 0.2) * Math.PI) : 0;
}

/** Head, eyes, brows, nose and mouth. Features slide with `look`, which turns the face. */
export function face(c: Ctx, f: FaceStyle, t: number, look: V2, fringe: Lock[], power: number) {
  cel(c, HEAD, f.skin, [], 7);
  c.save();
  c.clip(path(HEAD));
  // One-sided shade: cheek, jaw and under the fringe.
  c.fillStyle = f.shade;
  c.fill(path('M130,-160 L130,180 L-10,180 C46,150 74,110 82,70 C92,20 84,-20 96,-60 Z'));
  hairShadow(c, fringe, f.shade, t, 6 + look.x * 6, 22);
  c.restore();

  c.save();
  c.translate(look.x * 12, look.y * 7);
  c.fillStyle = f.blush;
  c.globalAlpha = 0.55;
  mirror(c, () => {
    c.beginPath();
    c.ellipse(66, 66, 24, 10, -0.1, 0, TAU);
    c.fill();
  });
  c.globalAlpha = 1;
  c.lineCap = 'round';
  c.strokeStyle = rgbaInk(0.5);
  c.lineWidth = 3;
  mirror(c, () => {
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(58 + i * 9, 62);
      c.lineTo(53 + i * 9, 72);
      c.stroke();
    }
  });

  const shut = blinkAt(t);
  mirror(c, (side) => {
    c.save();
    c.translate(52, 20);
    // The far eye narrows a little as the head turns.
    c.scale(1 - look.x * side * 0.09, 1);
    const open = f.open * (1 - shut);
    c.save();
    c.scale(1, Math.max(0.06, open));
    const eye = path('M-31,12 C-26,-14 -8,-30 12,-29 C30,-27 37,-10 36,2 C33,22 16,31 0,30 C-16,29 -27,22 -31,12 Z');
    c.fillStyle = '#ffffff';
    c.fill(eye);
    c.clip(eye);
    c.fillStyle = '#C9C6DA';
    c.fillRect(-40, -40, 90, 24);
    const ix = 4 + look.x * side * 7;
    const iy = 0 + look.y * 5;
    c.fillStyle = INK;
    c.beginPath();
    c.ellipse(ix, iy, 21.5, 28, 0, 0, TAU);
    c.fill();
    c.fillStyle = f.irisDark;
    c.beginPath();
    c.ellipse(ix, iy, 18, 25, 0, 0, TAU);
    c.fill();
    c.fillStyle = f.iris;
    c.beginPath();
    c.ellipse(ix, iy + 9, 15, 16, 0, 0, TAU);
    c.fill();
    c.fillStyle = INK;
    c.beginPath();
    c.ellipse(ix, iy - 1, 7, 11, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(ix - side * 8, iy - 12, 6.5, 8, 0, 0, TAU);
    c.ellipse(ix + side * 7, iy + 13, 3.4, 4, 0, 0, TAU);
    c.fill();
    c.restore();
    if (power > 0.3 && shut < 0.3) glow(c, 4, 4, 52, f.iris, 0.35 * power);
    // Lids move with the blink.
    c.save();
    c.translate(0, shut * 26);
    c.scale(1, f.open * (1 - shut * 0.75));
    c.fillStyle = INK;
    c.fill(path('M-37,16 C-30,-20 -10,-38 14,-37 C36,-35 45,-14 45,-2 L54,-10 C52,2 44,10 37,12 C37,-6 30,-22 12,-24 C-6,-25 -22,-10 -31,14 Z'));
    if (f.lashes) c.fill(path('M36,-24 L58,-34 L43,-14 Z M44,-10 L64,-16 L45,0 Z'));
    c.restore();
    c.strokeStyle = INK;
    c.lineWidth = 3.4;
    c.stroke(path('M-12,34 C2,38 16,37 26,29'));
    c.lineWidth = 2.6;
    c.stroke(path('M-18,-42 C-4,-52 16,-52 30,-44'));
    // Brows.
    c.save();
    c.translate(0, -8 - power * 2);
    c.rotate((f.scowl * Math.PI) / 180);
    c.fillStyle = f.brow;
    c.fill(path('M-36,-44 C-14,-60 18,-68 48,-56 C22,-58 -8,-48 -34,-31 Z'));
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.stroke(path('M-36,-44 C-14,-60 18,-68 48,-56 C22,-58 -8,-48 -34,-31 Z'));
    c.restore();
    c.restore();
  });

  // Nose: one flick and its shadow.
  c.fillStyle = f.shade;
  c.fill(path('M2,58 L16,80 L-2,84 Z'));
  line(c, 'M-4,80 L6,84', 4);
  if (f.mouth === 'smile') {
    line(c, 'M-30,116 C-10,124 16,122 36,106', 5);
    line(c, 'M36,106 L42,100', 4);
    line(c, 'M-6,136 L10,135', 3);
  } else if (f.mouth === 'grin') {
    cel(c, 'M-38,104 C-12,114 20,112 46,96 C44,126 20,140 -2,139 C-22,138 -36,124 -38,104 Z', '#ffffff', [['M-40,126 L60,118 L60,150 L-40,150 Z', '#D8D4E4']], 5);
    line(c, 'M-34,120 C-10,128 20,126 40,114', 2.6);
  } else {
    const o = 1 + 0.06 * Math.sin(t * 9) + power * 0.05;
    c.save();
    c.translate(0, 96);
    c.scale(1, o);
    cel(c, 'M-40,2 C-16,10 18,10 44,-4 C46,34 26,56 2,56 C-22,56 -40,32 -40,2 Z', '#5A1020', [['M-40,-6 L50,-10 L42,12 C18,20 -16,20 -38,14 Z', '#ffffff'], ['M-26,44 C-10,28 16,28 32,42 L20,70 L-20,70 Z', '#E8536A']], 5);
    c.restore();
  }
  c.restore();
}

const rgbaInk = (a: number) => `rgba(120,30,40,${a})`;

export function ear(c: Ctx, f: FaceStyle) {
  cel(c, 'M104,-6 C126,-26 142,-10 136,20 C132,46 116,62 100,54 Z', f.skin, [['M116,-4 C126,4 124,26 112,40 L104,20 Z', f.shade]], 6);
}

/* --------------------------------- Limbs --------------------------------- */

/** Tapered limb through points `[x, y, radius]`, outlined, with a shadow down one side. */
export function tube(c: Ctx, pts: [number, number, number][], fill: string, shade: string, ink = 6, shadeSide = 1) {
  const body = (grow: number, dx: number, dy: number, squeeze: number) => {
    // Joints and spans are filled one by one: in a single path, opposite windings would cut holes.
    for (let i = 0; i < pts.length; i++) {
      const [x, y, r0] = pts[i];
      const r = Math.max(0.5, r0 * squeeze + grow);
      c.beginPath();
      c.arc(x + dx * r0, y + dy * r0, r, 0, TAU);
      c.fill();
      if (!i) continue;
      const [px, py, pr0] = pts[i - 1];
      const pr = Math.max(0.5, pr0 * squeeze + grow);
      const a = Math.atan2(y - py, x - px) + Math.PI / 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      c.beginPath();
      c.moveTo(px + dx * pr0 + ca * pr, py + dy * pr0 + sa * pr);
      c.lineTo(x + dx * r0 + ca * r, y + dy * r0 + sa * r);
      c.lineTo(x + dx * r0 - ca * r, y + dy * r0 - sa * r);
      c.lineTo(px + dx * pr0 - ca * pr, py + dy * pr0 - sa * pr);
      c.closePath();
      c.fill();
    }
  };
  if (ink) {
    c.fillStyle = INK;
    body(ink, 0, 0, 1);
  }
  c.fillStyle = shade;
  body(0, 0, 0, 1);
  c.fillStyle = fill;
  body(0, -0.17 * shadeSide, -0.1, 0.8);
}

export interface Skin { skin: string; shade: string }

/** Upright hand with the middle finger crossed over the index. Origin at the centre of the palm. */
export function crossedHand(c: Ctx, s: Skin) {
  tube(c, [[4, 120, 46], [4, 60, 52]], s.skin, s.shade);
  cel(c, 'M-62,-24 C-66,20 -58,66 -40,92 L46,92 C66,60 70,20 64,-20 C40,-40 -36,-44 -62,-24 Z', s.skin, [['M20,-50 C34,10 26,70 10,100 L90,100 L90,-50 Z', s.shade]], 7);
  tube(c, [[-34, -22, 21], [-22, -92, 19], [4, -160, 16], [12, -196, 13]], s.skin, s.shade);
  tube(c, [[6, -26, 22], [2, -100, 20], [-10, -172, 17], [-22, -222, 14]], s.skin, s.shade);
  line(c, 'M-16,-108 L16,-104', 3.4);
  line(c, 'M-24,-172 L4,-168', 3);
  // Ring and little fingers are folded, held down by the thumb.
  tube(c, [[40, -18, 20], [46, -52, 20], [36, -34, 18], [28, 6, 17]], s.skin, s.shade);
  tube(c, [[66, -4, 17], [72, -32, 17], [62, -16, 15], [52, 18, 14]], s.skin, s.shade);
  tube(c, [[-56, 46, 24], [-34, 26, 21], [4, 12, 18], [30, 10, 15]], s.skin, s.shade);
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.beginPath();
  c.ellipse(28, 4, 8, 6, 0.1, 0, TAU);
  c.fill();
}

/** Open hand pushed at the viewer: big palm, spread fingers. */
export function openHand(c: Ctx, s: Skin) {
  const f = (p: [number, number, number][]) => tube(c, p, s.skin, s.shade, 7);
  f([[70, 0, 30], [120, -36, 27], [158, -86, 23], [172, -118, 19]]);
  f([[-66, -52, 25], [-104, -120, 23], [-128, -176, 19], [-138, -204, 16]]);
  f([[-26, -72, 28], [-42, -156, 26], [-50, -222, 21], [-52, -254, 18]]);
  f([[18, -72, 29], [22, -164, 26], [26, -232, 22], [28, -264, 18]]);
  f([[54, -56, 28], [82, -138, 25], [102, -196, 21], [110, -224, 17]]);
  cel(c, 'M-94,-46 C-60,-92 50,-94 84,-50 C104,-10 100,40 74,82 C48,112 -40,116 -66,86 C-100,44 -108,0 -94,-46 Z', s.skin, [['M96,-70 C76,-20 72,40 20,120 L120,120 L120,-70 Z', s.shade], ['M-80,60 C-40,40 -10,60 0,110 L-70,110 Z', s.shade]], 7);
  line(c, 'M-70,-22 C-30,-2 20,-10 58,-34', 4, '#7A3A2A');
  line(c, 'M-76,14 C-36,18 10,14 34,-6', 4, '#7A3A2A');
  line(c, 'M62,-24 C22,0 14,44 26,86', 4, '#7A3A2A');
}

/** Fist seen from the front, knuckles toward the viewer. */
export function fist(c: Ctx, s: Skin) {
  cel(c, 'M-104,-46 C-86,-84 74,-92 100,-52 C116,-10 112,50 88,84 C50,106 -58,106 -88,80 C-116,44 -118,-8 -104,-46 Z', s.skin, [['M60,-100 C84,-20 70,60 10,120 L130,120 L130,-100 Z', s.shade]], 8);
  for (let i = 0; i < 4; i++) {
    const x = -76 + i * 50;
    const y = -40 - Math.sin(((i + 0.6) / 4) * Math.PI) * 16;
    tube(c, [[x, y, 26], [x + 1, y + 34, 26], [x + 2, y + 66, 22]], s.skin, s.shade, 6);
    line(c, `M${x - 12},${y + 20} Q${x},${y + 27} ${x + 14},${y + 20}`, 3.4);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath();
    c.ellipse(x - 6, y - 12, 10, 6, -0.3, 0, TAU);
    c.fill();
  }
  tube(c, [[-98, 30, 27], [-64, 62, 26], [-14, 66, 23], [18, 58, 19]], s.skin, s.shade, 7);
}

/** Cloth or belt end that streams in the wind. */
export function streamer(c: Ctx, x: number, y: number, len: number, width: number, angle: number, t: number, fill: string, shade: string, wave = 26) {
  const n = 16;
  const top: V2[] = [];
  const low: V2[] = [];
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const w = Math.sin(u * 7 - t * 6) * wave * u;
    const half = (width / 2) * (0.55 + u * 0.6 + 0.12 * Math.sin(u * 9 - t * 6));
    const px = x + dx * len * u - dy * w;
    const py = y + dy * len * u + dx * w;
    top.push({ x: px + dy * half, y: py - dx * half });
    low.push({ x: px - dy * half, y: py + dx * half });
  }
  const tail = { x: (top[n].x + low[n].x) / 2 - dx * width * 0.5, y: (top[n].y + low[n].y) / 2 - dy * width * 0.5 };
  const trace = () => {
    c.beginPath();
    top.forEach((p) => c.lineTo(p.x, p.y));
    c.lineTo(tail.x, tail.y);
    for (let i = n; i >= 0; i--) c.lineTo(low[i].x, low[i].y);
    c.closePath();
  };
  trace();
  c.strokeStyle = INK;
  c.lineWidth = 13;
  c.lineJoin = 'round';
  c.stroke();
  c.fillStyle = fill;
  c.fill();
  c.fillStyle = shade;
  c.beginPath();
  for (let i = 0; i <= n; i++) c.lineTo(lerp(top[i].x, low[i].x, 0.55 + 0.2 * Math.sin(i * 0.9 - t * 6)), lerp(top[i].y, low[i].y, 0.55 + 0.2 * Math.sin(i * 0.9 - t * 6)));
  for (let i = n; i >= 0; i--) c.lineTo(low[i].x, low[i].y);
  c.closePath();
  c.fill();
}

export { disc, glow };
