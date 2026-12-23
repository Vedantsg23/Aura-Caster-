/** Low-level drawing helpers shared by every effect. All coordinates are canvas pixels. */
import { TAU, rgba, seeded } from '../math';

export type Ctx = CanvasRenderingContext2D;
export interface V2 {
  x: number;
  y: number;
}

/* Soft glows are pre-rendered once per colour, because live shadowBlur is far too slow. */
const glowCache = new Map<string, HTMLCanvasElement>();
function glowSprite(color: string) {
  let c = glowCache.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, rgba(color, 1));
    grad.addColorStop(0.25, rgba(color, 0.55));
    grad.addColorStop(0.6, rgba(color, 0.14));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    glowCache.set(color, c);
  }
  return c;
}

export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1) {
  if (r <= 0 || alpha <= 0) return;
  const prevA = ctx.globalAlpha;
  const prevC = ctx.globalCompositeOperation;
  ctx.globalAlpha = Math.min(1, alpha) * prevA;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = prevA;
  ctx.globalCompositeOperation = prevC;
}

export function disc(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  ctx.fill();
}

export function ring(ctx: Ctx, x: number, y: number, r: number, width: number, stroke: string) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  ctx.stroke();
}

/** One pressed brush stroke: thin at both ends and swollen where `belly` says, like a pen line. */
export function brush(ctx: Ctx, pts: V2[], width: number, fill: string, belly = 0.45) {
  const n = pts.length;
  if (n < 3) return;
  const left: V2[] = [];
  const right: V2[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = i / (n - 1);
    const press = u < belly ? u / belly : (1 - u) / (1 - belly);
    const w = (width / 2) * Math.sin((press * Math.PI) / 2);
    const nx = (-(b.y - a.y) / l) * w;
    const ny = ((b.x - a.x) / l) * w;
    left.push({ x: pts[i].x + nx, y: pts[i].y + ny });
    right.push({ x: pts[i].x - nx, y: pts[i].y - ny });
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const p of left) ctx.lineTo(p.x, p.y);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
  ctx.fill();
}

/** A brush stroke along an ellipse. `grow` spirals it outward as it goes. */
export function swoosh(
  ctx: Ctx, x: number, y: number, r: number, from: number, sweep: number, width: number, fill: string,
  o: { flat?: number; tilt?: number; grow?: number; belly?: number } = {},
) {
  const { flat = 1, tilt = 0, grow = 0, belly = 0.7 } = o;
  const n = Math.max(6, Math.ceil(Math.abs(sweep) * 7));
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const pts: V2[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = from + sweep * u;
    const q = r * (1 + grow * u);
    const ex = Math.cos(a) * q;
    const ey = Math.sin(a) * q * flat;
    pts.push({ x: x + ex * ct - ey * st, y: y + ex * st + ey * ct });
  }
  brush(ctx, pts, width, fill, belly);
}

/** A flame lick: a fat root that whips to a point, bending with `bend`. */
export function lick(ctx: Ctx, x: number, y: number, angle: number, len: number, width: number, bend: number, fill: string) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const at = (f: number, side: number) => ({ x: x + dx * len * f - dy * side, y: y + dy * len * f + dx * side });
  const tip = at(1, bend);
  const l1 = at(0.3, -width * 0.75 - bend * 0.35);
  const l2 = at(0.72, -width * 0.2 + bend * 0.25);
  const r1 = at(0.3, width * 0.75 - bend * 0.35);
  const r2 = at(0.72, width * 0.3 + bend * 0.25);
  const a = at(0, -width * 0.5);
  const b = at(0, width * 0.5);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.bezierCurveTo(l1.x, l1.y, l2.x, l2.y, tip.x, tip.y);
  ctx.bezierCurveTo(r2.x, r2.y, r1.x, r1.y, b.x, b.y);
  ctx.closePath();
  ctx.fill();
}

/** Midpoint-displacement bolt. The same seed always gives the same bolt. */
export function boltPath(a: V2, b: V2, spread: number, seed: number): V2[] {
  const rnd = seeded(seed);
  let pts: V2[] = [a, b];
  let d = spread;
  const steps = Math.hypot(b.x - a.x, b.y - a.y) > 160 ? 5 : 4;
  for (let i = 0; i < steps; i++) {
    const next: V2[] = [];
    for (let j = 0; j < pts.length - 1; j++) {
      const p = pts[j];
      const q = pts[j + 1];
      const nx = q.y - p.y;
      const ny = p.x - q.x;
      const l = Math.hypot(nx, ny) || 1;
      const off = (rnd() - 0.5) * 2 * d;
      next.push(p, { x: (p.x + q.x) / 2 + (nx / l) * off, y: (p.y + q.y) / 2 + (ny / l) * off });
    }
    next.push(pts[pts.length - 1]);
    pts = next;
    d *= 0.52;
  }
  return pts;
}

function trace(ctx: Ctx, pts: V2[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}

/** Layered lightning with branches: soft colour, solid colour, hot core. */
export function lightning(
  ctx: Ctx, a: V2, b: V2,
  o: { spread: number; width: number; color: string; core?: string; seed: number; branches?: number; additive?: boolean; ink?: string },
) {
  const main = boltPath(a, b, o.spread, o.seed);
  const rnd = seeded(o.seed + 77);
  const paths: { pts: V2[]; w: number }[] = [{ pts: main, w: o.width }];
  for (let i = 0; i < (o.branches ?? 2); i++) {
    const k = 2 + Math.floor(rnd() * (main.length - 4));
    const s = main[k];
    const ang = Math.atan2(b.y - a.y, b.x - a.x) + (rnd() - 0.5) * 2.2;
    const len = Math.hypot(b.x - a.x, b.y - a.y) * (0.2 + rnd() * 0.3);
    paths.push({
      pts: boltPath(s, { x: s.x + Math.cos(ang) * len, y: s.y + Math.sin(ang) * len }, o.spread * 0.5, o.seed + i * 13 + 5),
      w: o.width * 0.5,
    });
  }
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'round';
  if (o.ink) {
    for (const p of paths) {
      trace(ctx, p.pts);
      ctx.strokeStyle = o.ink;
      ctx.lineWidth = p.w * 3.4;
      ctx.stroke();
    }
  }
  if (o.additive !== false) ctx.globalCompositeOperation = 'lighter';
  for (const p of paths) {
    trace(ctx, p.pts);
    ctx.strokeStyle = rgba(o.color, 0.28);
    ctx.lineWidth = p.w * 4;
    ctx.stroke();
    ctx.strokeStyle = o.color;
    ctx.lineWidth = p.w * 1.7;
    ctx.stroke();
    ctx.strokeStyle = o.core ?? '#ffffff';
    ctx.lineWidth = p.w * 0.7;
    ctx.stroke();
  }
  ctx.restore();
}

/** Tapered wedge lines that rush inward from the frame edge toward a focus point. */
export function speedLines(
  ctx: Ctx, w: number, h: number, focus: V2,
  o: { count: number; inner: number; color: string; seed: number; alpha: number; width?: number },
) {
  const rnd = seeded(o.seed);
  const far = Math.hypot(w, h);
  ctx.save();
  ctx.globalAlpha *= o.alpha;
  ctx.fillStyle = o.color;
  ctx.beginPath();
  for (let i = 0; i < o.count; i++) {
    const a = ((i + rnd() * 0.9) / o.count) * TAU;
    const inner = o.inner * (0.85 + rnd() * 0.9);
    const half = ((o.width ?? 0.012) * (0.3 + rnd())) / 2;
    ctx.moveTo(focus.x + Math.cos(a) * inner, focus.y + Math.sin(a) * inner);
    ctx.lineTo(focus.x + Math.cos(a - half) * far, focus.y + Math.sin(a - half) * far);
    ctx.lineTo(focus.x + Math.cos(a + half) * far, focus.y + Math.sin(a + half) * far);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

/** Horizontal anime wind streaks across the whole frame. */
export function windLines(ctx: Ctx, w: number, h: number, t: number, dir: number, color: string, alpha: number, count = 26) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const rnd = seeded(i + 1);
    const y = rnd() * h;
    const len = w * (0.15 + rnd() * 0.4);
    const speed = w * (2.2 + rnd() * 3);
    const span = w + len * 2;
    let x = ((rnd() * span + t * speed) % span) - len;
    if (dir < 0) x = w - x;
    const th = 1 + rnd() * h * 0.006;
    ctx.moveTo(x, y);
    ctx.lineTo(x - dir * len, y - th);
    ctx.lineTo(x - dir * len, y + th);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

/** Four-point comic sparkle. */
export function star4(ctx: Ctx, x: number, y: number, r: number, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * TAU;
    const q = i % 2 ? r * 0.2 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
}

/** Spiky burst polygon for impact badges and explosions. */
export function burst(ctx: Ctx, x: number, y: number, r: number, spikes: number, seed: number, depth = 0.55) {
  const rnd = seeded(seed);
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * TAU;
    const q = i % 2 ? r * depth * (0.85 + rnd() * 0.25) : r * (0.75 + rnd() * 0.45);
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
}

/** Regular polygon outline, used inside the seal rings. */
export function polygon(ctx: Ctx, x: number, y: number, r: number, n: number, rot: number, step = 1) {
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = rot + ((i * step) / n) * TAU;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
}

const GLYPHS = '無量空処領域展開封印呪力極限天地万象';
/** Rotating seal: tick marks, inscribed polygons and a ring of characters. */
export function seal(ctx: Ctx, x: number, y: number, r: number, rot: number, color: string, alpha: number, detail = true) {
  if (r < 4 || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.008);
  ring(ctx, x, y, r, ctx.lineWidth * 1.6, color);
  ring(ctx, x, y, r * 0.84, ctx.lineWidth, color);
  ctx.beginPath();
  for (let i = 0; i < 72; i++) {
    const a = rot + (i / 72) * TAU;
    const q = i % 6 ? 0.97 : 0.93;
    ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.lineTo(x + Math.cos(a) * r * q, y + Math.sin(a) * r * q);
  }
  ctx.stroke();
  polygon(ctx, x, y, r * 0.84, 8, -rot * 1.4, 3);
  ctx.stroke();
  if (detail && r > 60) {
    ctx.fillStyle = color;
    ctx.font = `${Math.round(r * 0.075)}px "Dela Gothic One", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < GLYPHS.length; i++) {
      const a = rot * 0.7 + (i / GLYPHS.length) * TAU;
      ctx.save();
      ctx.translate(x + Math.cos(a) * r * 0.895, y + Math.sin(a) * r * 0.895);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(GLYPHS[i], 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Layered energy beam with wavering edges. `len` may be negative-free; direction comes from `angle`. */
export function beam(
  ctx: Ctx, x: number, y: number, angle: number, len: number, r: number, t: number,
  colors: { outer: string; mid: string; core: string },
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const layer = (scale: number, fill: string, wobble: number, phase: number) => {
    const n = 26;
    const half = (k: number) => {
      const u = k / n;
      const mouth = Math.min(1, 0.55 + u * 5);
      return r * scale * mouth * (1 + Math.sin(u * 22 - t * 34 + phase) * wobble + Math.sin(u * 9 - t * 21 + phase * 2) * wobble);
    };
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, -half(0));
    for (let k = 1; k <= n; k++) ctx.lineTo((k / n) * len, -half(k));
    for (let k = n; k >= 0; k--) ctx.lineTo((k / n) * len, half(k));
    ctx.closePath();
    ctx.fill();
  };
  ctx.globalCompositeOperation = 'lighter';
  layer(1.75, rgba(colors.outer, 0.22), 0.07, 0);
  layer(1.32, rgba(colors.outer, 0.45), 0.08, 1);
  ctx.globalCompositeOperation = 'source-over';
  layer(1, colors.outer, 0.07, 2);
  layer(0.72, colors.mid, 0.08, 3);
  layer(0.44, colors.core, 0.1, 4);
  ctx.restore();
}

/** Comic lettering with a heavy outline. */
export function inkText(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string, ink = '#0A0A0C', font = '"Dela Gothic One"') {
  // Dela Gothic One has a single weight. Asking for bold makes the browser smear it.
  ctx.font = `400 ${Math.round(size)}px ${font}, "Syne Variable", sans-serif`;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = size * 0.17;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
