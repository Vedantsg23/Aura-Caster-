/**
 * Manga Panel compositor. Turns a frozen camera frame plus its VFX layer into a share card.
 * Pixel work runs on an offscreen canvas at export resolution.
 */
import { clamp } from './math';
import { burst, speedLines, type Ctx } from './vfx/draw';

export type MangaStyle = 'ink' | 'shonen';
export type MangaAspect = '16:9' | '9:16';

/** A frozen moment. It is kept so the style and aspect can be changed afterwards. */
export interface Snapshot {
  photo: HTMLCanvasElement;
  vfx: HTMLCanvasElement;
  /** Where the speed lines converge, as a share of the frame. */
  focus: { x: number; y: number };
  callout: string;
  mode: string;
  technique: string;
  power: number;
  color: string;
  at: Date;
}

const SIZE: Record<MangaAspect, [number, number]> = { '16:9': [1920, 1080], '9:16': [1080, 1920] };
const INK = '#0A0A0C';

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

/** Crops a frame to fill the panel, keeping the action point in view. */
function cover(ctx: Ctx, src: HTMLCanvasElement, w: number, h: number, focus: { x: number; y: number }) {
  const s = Math.max(w / src.width, h / src.height);
  const cw = w / s;
  const ch = h / s;
  const sx = clamp(focus.x * src.width - cw / 2, 0, src.width - cw);
  const sy = clamp(focus.y * src.height - ch / 2, 0, src.height - ch);
  ctx.drawImage(src, sx, sy, cw, ch, 0, 0, w, h);
  return { x: (focus.x * src.width - sx) * s, y: (focus.y * src.height - sy) * s };
}

/** Separable box blur on a single channel. Used for local contrast and edge detection. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += src[y * w + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / n;
      sum += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / n;
      sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

/**
 * The filter itself.
 * ink: black, white and diagonal Ben-Day dots, while the VFX layer keeps its colour.
 * shonen: posterised, saturated colour with ink outlines and a coloured rim.
 */
export function mangaFilter(img: ImageData, vfx: ImageData, style: MangaStyle, dot: number) {
  const { width: w, height: h, data } = img;
  const fx = vfx.data;
  const lum = new Float32Array(w * h);
  let lo = 255;
  let hi = 0;
  for (let i = 0; i < lum.length; i++) {
    const j = i * 4;
    const v = data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114;
    lum[i] = v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  // Auto-level, so dim rooms still print with real whites.
  const span = Math.max(40, hi - lo);
  for (let i = 0; i < lum.length; i++) lum[i] = clamp((lum[i] - lo) / span);
  const fine = blur(lum, w, h, Math.max(1, Math.round(dot / 7)));
  const wide = blur(lum, w, h, Math.round(dot * 0.8));

  const cos = Math.SQRT1_2 / dot;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const j = i * 4;
      // Difference of blurs: strongly negative along dark contours, which become ink lines.
      const edge = fine[i] - wide[i];
      const ink = clamp((-edge - 0.035) * 16);
      const tone = Math.pow(clamp(fine[i] * 1.08 + edge * 0.9), 0.85);
      const a = fx[j + 3] / 255;
      let r: number;
      let g: number;
      let b: number;
      if (style === 'ink') {
        let v = 255;
        if (tone < 0.2) v = 10;
        else if (tone < 0.72) {
          // Dots on a 45 degree lattice grow as the tone gets darker.
          const u = (x + y) * cos;
          const q = (x - y) * cos;
          const du = u - Math.round(u);
          const dq = q - Math.round(q);
          const radius = 0.72 * Math.sqrt(1 - (tone - 0.2) / 0.52);
          v = clamp((Math.hypot(du, dq) - radius * 0.72) * dot * 0.8 + 0.5) * 255;
        }
        r = g = b = Math.min(v, 255 * (1 - ink) + 10 * ink);
      } else {
        const l = lum[i] * 255 || 1;
        const band = Math.floor(clamp(tone * 1.12) * 5 + 0.5) / 5;
        const k = (band * 255) / Math.max(24, l);
        const sat = 1.55;
        const mid = band * 255;
        r = mid + (data[j] * k - mid) * sat;
        g = mid + (data[j + 1] * k - mid) * sat;
        b = mid + (data[j + 2] * k - mid) * sat;
        r *= 1 - ink;
        g *= 1 - ink;
        b *= 1 - ink;
      }
      // Selective colour: the energy layer is laid over the page at full saturation.
      const m = clamp(a * 1.25);
      data[j] = clamp(r, 0, 255) * (1 - m) + fx[j] * m;
      data[j + 1] = clamp(g, 0, 255) * (1 - m) + fx[j + 1] * m;
      data[j + 2] = clamp(b, 0, 255) * (1 - m) + fx[j + 2] * m;
      data[j + 3] = 255;
    }
  }
}

/** Stable per technique, so switching style does not reshuffle the lines. */
const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

export function renderCard(snap: Snapshot, style: MangaStyle, aspect: MangaAspect): HTMLCanvasElement {
  const [W, H] = SIZE[aspect];
  const [card, ctx] = canvas(W, H);
  const margin = Math.round(Math.min(W, H) * 0.035);
  const strip = Math.round(Math.min(W, H) * 0.062);
  const pw = W - margin * 2;
  const ph = H - margin * 2 - strip;
  const seed = hash(snap.technique);

  const [, base] = canvas(pw, ph);
  const focus = cover(base, snap.photo, pw, ph, snap.focus);
  const [, fx] = canvas(pw, ph);
  cover(fx, snap.vfx, pw, ph, snap.focus);
  const img = base.getImageData(0, 0, pw, ph);
  mangaFilter(img, fx.getImageData(0, 0, pw, ph), style, Math.min(pw, ph) / 118);
  base.putImageData(img, 0, 0);

  const inner = Math.hypot(pw, ph) * 0.34;
  speedLines(base, pw, ph, focus, { count: 120, inner: inner * 1.08, color: '#ffffff', seed: seed + 1, alpha: 1, width: 0.016 });
  speedLines(base, pw, ph, focus, { count: 130, inner, color: INK, seed: seed + 2, alpha: 1, width: 0.018 });
  if (style === 'shonen') speedLines(base, pw, ph, focus, { count: 34, inner: inner * 1.15, color: snap.color, seed: seed + 3, alpha: 0.9, width: 0.02 });

  // Page, picture and frame.
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(base.canvas, margin, margin);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 12;
  ctx.strokeRect(margin, margin, pw, ph);

  callout(ctx, snap, W, margin + ph, margin, aspect, seed, focus.x < pw * 0.45);

  // Metadata strip.
  const size = Math.round(strip * (aspect === '16:9' ? 0.33 : 0.27));
  ctx.font = `600 ${size}px "JetBrains Mono Variable", monospace`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  // Swedish formatting gives local time as 2026-01-31 18:05.
  const stamp = snap.at.toLocaleString('sv-SE').slice(0, 16);
  const parts = ['AURA CASTER', snap.mode, snap.technique.toUpperCase(), `POWER LVL: ${snap.power.toLocaleString('en-US')}`, stamp];
  const y = margin + ph + (H - margin - ph) / 2 + 4;
  ctx.fillStyle = INK;
  const line = parts.join(' // ');
  const fit = Math.min(1, pw / ctx.measureText(line).width);
  ctx.save();
  ctx.translate(margin, y);
  ctx.scale(fit, fit);
  ctx.fillText(line, 0, 0);
  ctx.restore();
  return card;
}

/** Angled action lettering on a spiked balloon. */
function callout(ctx: Ctx, snap: Snapshot, W: number, bottom: number, margin: number, aspect: MangaAspect, seed: number, right: boolean) {
  const words = snap.callout.toUpperCase().split(' ');
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last && (last + w).length < 11) lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
  }
  lines[lines.length - 1] += '!!';
  // Fit to the measured width, so long names stay on the page and off the caster's face.
  let size = 100;
  ctx.save();
  const measure = () => {
    ctx.font = `${size}px "Dela Gothic One", "Syne Variable", sans-serif`;
    return Math.max(...lines.map((l) => ctx.measureText(l).width));
  };
  const landscape = aspect === '16:9';
  size = Math.min(W * (landscape ? 0.044 : 0.092), (size * W * (landscape ? 0.23 : 0.6)) / measure());
  const wide = measure();
  const tall = lines.length * size * 1.02;
  const inset = wide * 0.56 + size * 0.9;
  ctx.translate(margin + (right ? W - margin * 2 - inset : inset), bottom - tall * 0.6 - size * 0.8);
  ctx.rotate(-0.09);
  ctx.save();
  ctx.scale(1, clamp((tall + size) / (wide + size * 1.2), 0.42, 1));
  const r = wide * 0.72 + size * 0.55;
  burst(ctx, 0, 0, r, 17, seed + 11, 0.8);
  ctx.restore();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.lineJoin = 'miter';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  lines.forEach((l, i) => {
    const y = (i - (lines.length - 1) / 2) * size * 1.02;
    ctx.strokeStyle = INK;
    ctx.lineWidth = size * 0.16;
    ctx.strokeText(l, 0, y);
    ctx.fillStyle = snap.color;
    ctx.fillText(l, 0, y);
  });
  ctx.restore();
}

export const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('The image could not be encoded.'))), 'image/png'));

export async function downloadCard(c: HTMLCanvasElement, name: string) {
  const url = URL.createObjectURL(await toBlob(c));
  const a = document.createElement('a');
  a.href = url;
  a.download = `aura-caster-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function copyCard(c: HTMLCanvasElement) {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw new Error('This browser cannot copy images. Download the PNG instead.');
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': toBlob(c) })]);
}

