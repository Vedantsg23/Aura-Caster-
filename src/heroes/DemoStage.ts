/** Demo mode's stand-in for a webcam: a painted arena with one of the heroes in front of it. */
import type { Face, School } from '../engine/types';
import { drawHero } from './draw';
import { HEROES } from './roster';

const W = 1280;
const H = 720;
/** Hero units to frame pixels, and the height of the head's centre. */
const K = 0.6;
const HEAD_Y = 0.3;

/** One hero, framed from the waist up. Changes with the family of the last technique. */
class Portrait {
  current: number;
  private power = 0.15;

  constructor(first: number, private lookX: number) {
    this.current = first;
  }
  draw(c: CanvasRenderingContext2D, x: number, t: number, school: School | null) {
    const i = HEROES.findIndex((h) => h.school === school);
    if (i >= 0) this.current = i;
    this.power += ((school ? 1 : 0.15) - this.power) * 0.08;
    c.save();
    c.translate(x, H * HEAD_Y);
    c.scale(K, K);
    drawHero(c, HEROES[this.current].id, { t, power: this.power, look: { x: this.lookX, y: 0 }, pose: 'rest' });
    c.restore();
  }
}

export class DemoStage {
  private ctx: CanvasRenderingContext2D;
  private hero = new Portrait(1, 0);
  private rival = new Portrait(2, -0.8);
  private backdrop: { id: string; canvas: HTMLCanvasElement } | null = null;
  readonly rivalCanvas = document.createElement('canvas');
  /** The hero alone, at the size of the demo frame. */
  readonly figure = document.createElement('canvas');

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = W;
    canvas.height = H;
    this.rivalCanvas.width = 900;
    this.rivalCanvas.height = H;
    this.figure.width = W;
    this.figure.height = H;
    this.ctx = canvas.getContext('2d')!;
  }

  renderRival(t: number, school: School | null) {
    const c = this.rivalCanvas.getContext('2d')!;
    c.clearRect(0, 0, this.rivalCanvas.width, H);
    this.rival.draw(c, this.rivalCanvas.width / 2, t + 1.7, school);
  }

  /** `at` is where the hero stands, as a share of the frame width. */
  render(t: number, at: number, school: School | null) {
    const info = HEROES[this.hero.current];
    if (this.backdrop?.id !== info.id) this.backdrop = { id: info.id, canvas: paintBackdrop(info) };
    this.ctx.drawImage(this.backdrop.canvas, 0, 0);
    const f = this.figure.getContext('2d')!;
    f.clearRect(0, 0, W, H);
    this.hero.draw(f, W * at, t, school);
    this.ctx.drawImage(this.figure, 0, 0);
  }

  /** The hero's head position, in the same units the face tracker uses. */
  face(at: number): Face {
    const cx = (16 / 9) * at;
    const u = K / H;
    const p = (x: number, y: number) => ({ x: cx + x * u, y: HEAD_Y + y * u, z: 0 });
    return { left: p(-54, 20), right: p(54, 20), top: p(0, -160), chin: p(0, 170), center: p(0, 5), width: 224 * u, height: 330 * u, roll: 0 };
  }
}

/** A flat, printed-looking sky: colour steps, a halftone sun and broken towers. */
function paintBackdrop(f: { color: string; deep: string; glow: string }) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0A0A0C');
  sky.addColorStop(0.55, f.deep);
  sky.addColorStop(1, f.glow);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = f.color;
  g.globalAlpha = 0.9;
  g.beginPath();
  g.arc(W / 2, H * 0.52, H * 0.38, 0, 7);
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = f.deep;
  for (let y = 0; y < H; y += 13) {
    for (let x = (y / 13) % 2 ? 6.5 : 0; x < W; x += 13) {
      const d = Math.hypot(x - W / 2, y - H * 0.52);
      if (d > H * 0.38) continue;
      g.beginPath();
      g.arc(x, y, Math.max(0, (y / H - 0.3) * 9), 0, 7);
      g.fill();
    }
  }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [tone, base, count] of [[0.55, 0.66, 15], [0.85, 0.78, 12]] as const) {
    g.fillStyle = `rgba(10,10,14,${tone})`;
    for (let i = 0; i < count; i++) {
      const x = (i / count) * W * 1.05 - 20;
      const w = W / count * (0.6 + rnd() * 0.5);
      const top = H * (base - rnd() * 0.3);
      g.beginPath();
      g.moveTo(x, H);
      g.lineTo(x, top + rnd() * 26);
      g.lineTo(x + w * 0.4, top);
      g.lineTo(x + w * 0.6, top + 22);
      g.lineTo(x + w, top + rnd() * 34);
      g.lineTo(x + w, H);
      g.fill();
    }
  }
  return c;
}
