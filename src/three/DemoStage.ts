/** Demo mode's stand-in for a webcam: a painted arena with a 3D fighter in front of it. */
import * as THREE from 'three';
import type { Face, Franchise } from '../engine/types';
import { Fighter, FIGHTERS, lightRig } from './fighters';

const W = 1280;
const H = 720;

/** Renders one fighter, framed from the waist up, on a transparent canvas. */
class Portrait {
  readonly canvas = document.createElement('canvas');
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1.6, 0.1, 50);
  private fighters: Fighter[];
  private rig = lightRig('#ffffff');
  private current = 0;

  constructor(first: number, private turn: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
    this.renderer.setSize(1152, 720, false);
    this.fighters = FIGHTERS.map((f) => new Fighter(f));
    this.fighters.forEach((f) => this.scene.add(f.root));
    this.scene.add(this.rig.group);
    this.camera.position.set(0, 3.0, 7.6);
    this.camera.lookAt(0, 2.72, 0);
    this.current = first;
  }
  render(t: number, franchise: Franchise | null) {
    const i = FIGHTERS.findIndex((f) => f.franchise === franchise);
    if (i >= 0) this.current = i;
    this.fighters.forEach((f, k) => (f.root.visible = k === this.current));
    const f = this.fighters[this.current];
    this.rig.rim.color.set(f.info.color);
    f.power += ((franchise ? 1 : 0.15) - f.power) * 0.08;
    f.root.rotation.y = this.turn;
    f.update(t);
    this.renderer.render(this.scene, this.camera);
  }
  get deep() {
    return FIGHTERS[this.current];
  }
  dispose() {
    this.fighters.forEach((f) => f.dispose());
    this.renderer.dispose();
  }
}

export class DemoStage {
  private ctx: CanvasRenderingContext2D;
  private hero = new Portrait(1, 0);
  private rival: Portrait | null = null;
  private backdrop: { id: string; canvas: HTMLCanvasElement } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = W;
    canvas.height = H;
    this.ctx = canvas.getContext('2d')!;
  }

  get rivalCanvas() {
    return (this.rival ??= new Portrait(2, -0.35)).canvas;
  }
  renderRival(t: number, franchise: Franchise | null) {
    void this.rivalCanvas;
    this.rival!.render(t + 1.7, franchise);
  }

  /** `at` is where the fighter stands, as a share of the frame width. */
  render(t: number, at: number, franchise: Franchise | null) {
    this.hero.render(t, franchise);
    const id = this.hero.deep.id;
    if (this.backdrop?.id !== id) this.backdrop = { id, canvas: paintBackdrop(this.hero.deep) };
    this.ctx.drawImage(this.backdrop.canvas, 0, 0);
    const w = (this.hero.canvas.width / this.hero.canvas.height) * H * 1.02;
    const x = W * at - w / 2;
    this.ctx.drawImage(this.hero.canvas, x, H - H * 1.02, w, H * 1.02);
  }

  /** The fighter's head position, in the same units the face tracker uses. */
  face(at: number): Face {
    const cx = (16 / 9) * at;
    const p = (x: number, y: number) => ({ x: cx + x, y, z: 0 });
    return { left: p(-0.047, 0.316), right: p(0.047, 0.316), top: p(0, 0.17), chin: p(0, 0.412), center: p(0, 0.29), width: 0.235, height: 0.242, roll: 0 };
  }

  dispose() {
    this.hero.dispose();
    this.rival?.dispose();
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
