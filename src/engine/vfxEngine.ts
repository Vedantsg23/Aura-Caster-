/**
 * The compositor. It owns the canvas, the live effects and every screen-space flourish:
 * impact frames, RGB split, shake, speed lines, charge rings, skeleton and title cards.
 * It is driven by plain method calls once per animation frame and never touches React.
 */
import type { Projectile } from './battleEngine';
import { drawDummy, drawDummyBar, type Dummy } from './dummy';
import { HAND_BONES, palmCenter, palmSize } from './gestureClassifier';
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded } from './math';
import type { Face, Hand, Palette, Pt, VfxKind } from './types';
import { beam, burst, disc, glow, inkText, lick, lightning, ring, speedLines, swoosh, type Ctx, type V2 } from './vfx/draw';
import type { Anchor, Effect, ImpactKind, Stage } from './vfx/effect';
import { sphere } from './vfx/anime';
import { createEffect } from './vfx/effects';
import { Particles } from './vfx/particles';
import { crane, crescent, gem, hammer, kite, koi, lantern, needle, petalRing, rivet, splat, stag } from './vfx/shapes';

/** Top of the aura gauge's scale. Strong readings go past it. */
export const DIAL_MAX = 800;

/** Skin of the drawn hands in demo mode, and the fallback when the camera cannot tell. */
export const PUPPET_SKIN = '#F1C7A5';

const BARE = { skin: PUPPET_SKIN, shade: '#D99B78', cuff: '#EDEAE3' };

/** The middle one of a few sampled pixels, lifted a little because flat colour looks darker than a photo. */
export function skinTone(seen: number[][]): string {
  const lit = seen.filter((q) => q[3] > 200).sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const mid = lit[lit.length >> 1];
  // Near black means the lens is covered or the room is dark.
  if (!mid || Math.max(...mid.slice(0, 3)) < 45) return PUPPET_SKIN;
  return `#${mid.slice(0, 3).map((v) => Math.min(255, Math.round(v * 1.08 + 10)).toString(16).padStart(2, '0')).join('')}`;
}

export interface ChargeView {
  /** Hand ids that form the sign. */
  handIds: number[];
  progress: number;
  color: string;
}
export interface EyeView {
  face: Face;
  style: 'moon' | 'feather' | 'ember' | 'custom';
  color: string;
  strength: number;
}
export interface GaugeView {
  hand: Hand;
  face: Face;
  level: number;
  locked: boolean;
  t: number;
}
export interface BattleView {
  shots: Projectile[];
  clash: { balance: number; t: number; colors: [string, string] } | null;
  origin: [V2, V2];
}
export interface Scene {
  hands: Hand[];
  faces: Face[];
  charges: ChargeView[];
  eyes: EyeView[];
  gauge: GaugeView | null;
  battle: BattleView | null;
  skeleton: boolean;
  /** The computer opponent, drawn on the right side of the arena. */
  rival: { canvas: HTMLCanvasElement; x: number; hurt: number } | null;
  /** The practice dummy. `x` is its place across the frame. */
  dummy: { state: Dummy; x: number } | null;
  /** Draws synthetic hands as solid cartoon hands, for demo mode. */
  puppetHands: boolean;
  /** Demo mode's hero on a clear background, so effects can pass behind the exact outline. */
  figure: HTMLCanvasElement | null;
  /** Where the quest's next technique will land, 0 to 1. */
  sight?: { x: number; y: number; color: string; locked: boolean } | null;
  /** Arrows and tags that lead to things out of sight. */
  /** How hard the view is turning, -1 to 1. Shown as arrows at that edge. */
  turning?: number;
  guides?: { x: number; y: number; side: -1 | 0 | 1; color: string; far: number }[];
}

interface Pulse extends V2 { color: string; size: number; t: number }
interface DamageText extends V2 { text: string; color: string; t: number; big: boolean; small?: boolean }
interface TitleCard { kanji: string; name: string; palette: Palette; t: number; side: 1 | -1; boosted: boolean; life: number }

export class VfxEngine implements Stage {
  w = 1280;
  h = 720;
  fx = new Particles();
  effects: { e: Effect; owner: number }[] = [];
  /** Current shake offset in CSS pixels, applied by the page to the whole stage. */
  offset = { x: 0, y: 0, r: 0 };
  timeScale = 1;
  /** While true, only the energy itself is drawn: no dimming, lettering or HUD marks. */
  private clean = false;
  time = 0;

  private ctx: Ctx;
  private backLayer = document.createElement('canvas');
  private tmpA = document.createElement('canvas');
  private tmpB = document.createElement('canvas');
  private trauma = 0;
  private freeze = 0;
  private slowLeft = 0;
  private dimTarget = 0;
  private dimNow = 0;
  private impacts: { kind: ImpactKind; left: number; max: number; at?: { x: number; y: number; color: string } }[] = [];
  private pulses: Pulse[] = [];
  private texts: DamageText[] = [];
  private titles: TitleCard[] = [];
  private pixelScale = 1;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    readonly canvas: HTMLCanvasElement,
    /** Draws the mirrored camera frame to fill the canvas. Used only during impact frames. */
    private drawSource: (ctx: Ctx, w: number, h: number) => void,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  /* ---------------------------- Coordinates ---------------------------- */

  private scale = 720;
  private ox = 0;
  private oy = 0;

  /** Fits the camera picture to the canvas the same way CSS `object-fit: cover` does. */
  resize(cssW: number, cssH: number, videoAspect: number) {
    const dpr = Math.min(devicePixelRatio || 1, 1.5) * this.pixelScale;
    const cap = Math.min(1, 1600 / (cssW * dpr));
    const w = Math.max(2, Math.round(cssW * dpr * cap));
    const h = Math.max(2, Math.round(cssH * dpr * cap));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = this.tmpA.width = this.tmpB.width = w;
      this.canvas.height = this.tmpA.height = this.tmpB.height = h;
      this.backLayer.width = w >> 1;
      this.backLayer.height = h >> 1;
    }
    this.w = w;
    this.h = h;
    this.scale = Math.max(h, w / videoAspect);
    this.ox = (w - this.scale * videoAspect) / 2;
    this.oy = (h - this.scale) / 2;
  }
  px = (p: { x: number; y: number }): V2 => ({ x: this.ox + p.x * this.scale, y: this.oy + p.y * this.scale });
  len = (v: number) => v * this.scale;
  /** Canvas pixels back to aspect units. */
  unpx = (p: V2) => ({ x: (p.x - this.ox) / this.scale, y: (p.y - this.oy) / this.scale });

  /** Lowers the internal resolution when the device cannot keep up. */
  setQuality(scale: number) {
    this.pixelScale = scale;
  }

  anchorFor(hands: Hand[], face: Face | null, fallback?: V2): Anchor {
    const w = this.w;
    const h = this.h;
    const p = fallback ?? { x: w / 2, y: h * 0.55 };
    let a: Anchor = {
      x: p.x, y: p.y, s: h * 0.11, wrist: { x: p.x, y: p.y + h * 0.1 }, index: { x: p.x - h * 0.02, y: p.y - h * 0.1 }, middle: { x: p.x + h * 0.02, y: p.y - h * 0.11 }, knuckle: { x: p.x, y: p.y }, palms: [p],
      body: { x: p.x, top: h * 0.25, head: h * 0.3, hasFace: false },
    };
    if (hands.length) {
      const cs = hands.map((q) => this.px(palmCenter(q)));
      const s = this.len(hands.reduce((n, q) => n + palmSize(q), 0) / hands.length);
      const mean = (i: number) => {
        const pts = hands.map((q) => this.px(q.pts[i]));
        return { x: pts.reduce((n, q) => n + q.x, 0) / pts.length, y: pts.reduce((n, q) => n + q.y, 0) / pts.length };
      };
      const x = cs.reduce((n, c) => n + c.x, 0) / cs.length;
      const y = cs.reduce((n, c) => n + c.y, 0) / cs.length;
      a = {
        // A hand right up at the lens would otherwise fill the whole picture with its effect.
        x, y, s: Math.min(s, h * 0.15), wrist: mean(0), index: mean(8), middle: mean(12), knuckle: mean(9), palms: cs,
        body: { x, top: Math.max(h * 0.08, y - s * 4.4), head: s * 2.6, hasFace: false },
      };
    }
    if (face) {
      const t = this.px(face.top);
      const f = this.px(face.center);
      a.body = { x: f.x, top: t.y - this.len(face.height) * 0.12, head: this.len(face.height) * 1.12, hasFace: true };
    }
    return a;
  }

  /** Reads the colour of the hand from the camera picture, so a drawn arm matches the real one. */
  skinOf(hands: Hand[]): string {
    if (!hands.length) return PUPPET_SKIN;
    const w = 160;
    const h = Math.max(2, Math.round((w * this.h) / this.w));
    const small = document.createElement('canvas');
    small.width = w;
    small.height = h;
    const c = small.getContext('2d', { willReadFrequently: true })!;
    this.drawSource(c, w, h);
    const seen: number[][] = [];
    for (const i of [0, 5, 9, 13, 17]) {
      // Halfway from each landmark to the middle of the hand, which is always skin.
      const m = palmCenter(hands[0]);
      const q = this.px({ x: (hands[0].pts[i].x + m.x) / 2, y: (hands[0].pts[i].y + m.y) / 2 });
      const x = Math.round((q.x / this.w) * w);
      const y = Math.round((q.y / this.h) * h);
      if (x >= 0 && y >= 0 && x < w && y < h) seen.push([...c.getImageData(x, y, 1, 1).data]);
    }
    return skinTone(seen);
  }

  /* ------------------------------- Stage ------------------------------- */

  shake(amount: number) {
    this.trauma = Math.max(this.trauma, this.reduced ? amount * 0.15 : amount);
  }
  impact(kind: ImpactKind, seconds: number, at?: { x: number; y: number; color: string }) {
    // Full-frame flashes are skipped for people who ask for reduced motion.
    if (this.reduced && kind !== 'border') return;
    this.impacts.push({ kind, left: seconds, max: seconds, at });
  }
  dim(amount: number) {
    this.dimTarget = Math.max(this.dimTarget, amount);
  }
  pulse(x: number, y: number, color: string, size: number) {
    this.pulses.push({ x, y, color, size, t: 0 });
  }
  hitstop(seconds: number) {
    this.freeze = Math.max(this.freeze, seconds);
  }
  slowmo(seconds: number) {
    this.slowLeft = seconds;
  }
  damage(x: number, y: number, amount: number, color: string, big = false, small = false) {
    this.texts.push({ x, y, text: amount < 0 ? `+${-amount}` : `-${amount}`, color, t: 0, big, small });
  }
  /** A short shout over the picture. */
  word(x: number, y: number, text: string, color: string) {
    this.texts.push({ x, y, text, color, t: 0, big: false, small: true });
  }
  title(kanji: string, name: string, palette: Palette, side: 1 | -1, boosted: boolean, life = 1.25) {
    this.titles = this.titles.filter((t) => t.side !== side);
    this.titles.push({ kanji, name, palette, side, boosted, t: 0, life: boosted ? life + 0.7 : life });
  }
  shatter(color: string) {
    this.shake(40);
    this.impact('white', 0.08);
    for (let i = 0; i < 70; i++) {
      this.fx.add({
        x: rand(0, this.w), y: rand(0, this.h), vx: rand(-260, 260), vy: rand(-320, 120), gravity: 1500, drag: 0.2,
        color: rgba(color, 0.35), shape: 'glass', size: rand(12, 60), life: rand(0.8, 1.5),
      });
    }
  }

  spawn(kind: VfxKind | 'charge', o: { anchor: () => Anchor; palette: Palette; size: number; dir: 1 | -1; owner: number; skin?: string }, make?: Effect): Effect {
    const e = make ?? createEffect(kind as VfxKind, o);
    // One live effect per caster keeps the frame readable.
    for (const x of this.effects) if (x.owner === o.owner) x.e.cut();
    this.effects.push({ e, owner: o.owner });
    return e;
  }
  clear() {
    this.effects = [];
    this.fx.list = [];
    this.impacts = [];
    this.titles = [];
    this.texts = [];
    this.pulses = [];
    this.trauma = 0;
    this.freeze = 0;
    this.slowLeft = 0;
  }

  /* ------------------------------- Frame ------------------------------- */

  frame(realDt: number, scene: Scene) {
    let dt = Math.min(realDt, 0.05);
    if (this.slowLeft > 0) {
      this.slowLeft -= dt;
      dt *= 0.28;
    }
    dt *= this.timeScale;
    if (this.freeze > 0) {
      this.freeze -= realDt;
      dt = 0;
    }
    this.time += dt;
    const { ctx, w, h } = this;

    this.dimTarget = 0;
    for (const x of this.effects) x.e.update(dt, this);
    this.effects = this.effects.filter((x) => !x.e.dead);
    this.fx.update(dt);
    this.dimNow += (this.dimTarget - this.dimNow) * Math.min(1, dt * 12);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);

    const fullFrame = !this.clean && this.impacts.some((i) => i.kind !== 'white' && i.kind !== 'border');
    if (fullFrame) this.drawSource(ctx, w, h);

    if (scene.rival) this.drawRival(ctx, scene.rival);
    if (scene.dummy) this.drawDummy(ctx, scene.dummy);
    if (!this.clean && this.dimNow > 0.01) this.drawDim(ctx);
    this.drawBackLayer(ctx, scene);
    if (scene.guides && !this.clean) this.drawGuides(ctx, scene.guides);
    if (scene.turning && !this.clean) this.drawTurning(ctx, scene.turning);
    if (scene.sight && !this.clean) this.drawSight(ctx, scene.sight);
    if (scene.puppetHands) this.drawPuppets(ctx, scene.hands);
    for (const x of this.effects) x.e.front(ctx, this);
    if (scene.battle) this.drawBattle(ctx, scene.battle);
    for (const e of scene.eyes) this.drawEyes(ctx, e);
    this.fx.draw(ctx);
    if (this.clean) return;
    if (scene.skeleton) this.drawSkeleton(ctx, scene.hands);
    for (const c of scene.charges) this.drawCharge(ctx, c, scene.hands);
    if (scene.gauge) this.drawGauge(ctx, scene.gauge);
    this.drawPulses(ctx, dt);
    this.drawTitles(ctx, dt);
    this.drawTexts(ctx, dt);
    this.drawImpacts(ctx, realDt);

    // Shake decays quickly and drives the page transform.
    this.trauma = Math.max(0, this.trauma - (this.trauma * 7 + 6) * realDt);
    const q = this.trauma;
    this.offset = q > 0.3 ? { x: rand(-q, q) * 0.7, y: rand(-q, q) * 0.7, r: rand(-q, q) * 0.02 } : { x: 0, y: 0, r: 0 };
  }

  /** Freezes the current moment as separate photo and energy layers for the manga exporter. */
  freezeLayers(scene: Scene): { photo: HTMLCanvasElement; vfx: HTMLCanvasElement } {
    const layer = () => {
      const c = document.createElement('canvas');
      c.width = this.w;
      c.height = this.h;
      return c;
    };
    const photo = layer();
    this.drawSource(photo.getContext('2d')!, this.w, this.h);
    if (scene.rival) this.drawRival(photo.getContext('2d')!, scene.rival);
    if (scene.dummy) this.drawDummy(photo.getContext('2d')!, scene.dummy);
    this.clean = true;
    this.frame(0, { ...scene, rival: null, dummy: null });
    this.clean = false;
    const vfx = layer();
    vfx.getContext('2d')!.drawImage(this.canvas, 0, 0);
    return { photo, vfx };
  }

  private drawRival(ctx: Ctx, r: NonNullable<Scene['rival']>) {
    const hh = this.h * 1.02;
    const ww = (r.canvas.width / r.canvas.height) * hh;
    const jolt = r.hurt > 0 ? rand(-1, 1) * r.hurt * this.h * 0.05 : 0;
    ctx.save();
    ctx.translate(this.w * r.x + jolt, this.h - hh);
    ctx.drawImage(r.canvas, -ww / 2, 0, ww, hh);
    ctx.restore();
  }

  /** Size of the dummy, which has to fit narrow phone screens too. */
  dummyBox(x: number) {
    const H = Math.min(this.h * 0.56, this.w * 0.62);
    // The dock covers the bottom edge of the picture.
    return { x: this.w * x, ground: this.h * 0.8, H, chest: this.h * 0.8 - H * 0.55 };
  }
  private drawDummy(ctx: Ctx, d: NonNullable<Scene['dummy']>) {
    const b = this.dummyBox(d.x);
    drawDummy(ctx, d.state, b.x, b.ground, b.H);
    if (!this.clean) drawDummyBar(ctx, d.state, b.x, b.ground - b.H * 1.17, b.H * 0.52);
  }

  private drawDim(ctx: Ctx) {
    const { w, h } = this;
    const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.72);
    g.addColorStop(0, `rgba(6,4,14,${this.dimNow * 0.6})`);
    g.addColorStop(1, `rgba(4,2,10,${Math.min(0.96, this.dimNow * 1.25)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /** Effects behind the caster: drawn at half size, then the person is cut out of them. */
  private drawBackLayer(ctx: Ctx, scene: Scene) {
    if (!this.effects.length) return;
    const b = this.backLayer.getContext('2d')!;
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'source-over';
    b.clearRect(0, 0, this.backLayer.width, this.backLayer.height);
    b.setTransform(this.backLayer.width / this.w, 0, 0, this.backLayer.height / this.h, 0, 0);
    for (const x of this.effects) x.e.back(b, this);
    b.globalCompositeOperation = 'destination-out';
    // Two passes with different widths give the mask a soft edge.
    for (const [grow, alpha] of [[1.22, 0.4], [1, 0.75]] as const) {
      b.globalAlpha = alpha;
      if (!scene.figure) for (const f of scene.faces) this.maskBody(b, f, grow);
      for (const hand of scene.hands) this.maskHand(b, hand, grow);
    }
    b.globalAlpha = 1;
    if (scene.figure) {
      const { width, height } = scene.figure;
      const s = Math.max(this.w / width, this.h / height);
      b.drawImage(scene.figure, (this.w - width * s) / 2, (this.h - height * s) / 2, width * s, height * s);
    }
    ctx.drawImage(this.backLayer, 0, 0, this.w, this.h);
  }
  private maskBody(b: Ctx, f: Face, grow: number) {
    const c = this.px(f.center);
    const fw = this.len(f.width) * grow;
    const fh = this.len(f.height) * grow;
    b.save();
    b.translate(c.x, c.y);
    b.rotate(f.roll);
    b.beginPath();
    b.ellipse(0, -fh * 0.1, fw * 0.62, fh * 0.72, 0, 0, TAU);
    b.fill();
    b.restore();
    // Neck, shoulders and torso.
    const y = this.px(f.chin).y;
    b.beginPath();
    b.moveTo(c.x - fw * 0.32, y - fh * 0.25);
    b.quadraticCurveTo(c.x - fw * 0.36, y + fh * 0.22, c.x - fw * 1.05, y + fh * 0.42);
    b.quadraticCurveTo(c.x - fw * 1.45, y + fh * 0.62, c.x - fw * 1.5, this.h * 1.1);
    b.lineTo(c.x + fw * 1.5, this.h * 1.1);
    b.quadraticCurveTo(c.x + fw * 1.45, y + fh * 0.62, c.x + fw * 1.05, y + fh * 0.42);
    b.quadraticCurveTo(c.x + fw * 0.36, y + fh * 0.22, c.x + fw * 0.32, y - fh * 0.25);
    b.fill();
  }
  private maskHand(b: Ctx, hand: Hand, grow: number) {
    const s = this.len(palmSize(hand));
    b.lineCap = 'round';
    b.lineJoin = 'round';
    b.lineWidth = s * 0.26 * grow;
    b.beginPath();
    for (const [i, j] of HAND_BONES) {
      const p = this.px(hand.pts[i]);
      const q = this.px(hand.pts[j]);
      b.moveTo(p.x, p.y);
      b.lineTo(q.x, q.y);
    }
    b.stroke();
    b.beginPath();
    for (const i of [0, 1, 5, 9, 13, 17]) {
      const p = this.px(hand.pts[i]);
      b.lineTo(p.x, p.y);
    }
    b.closePath();
    b.fill();
    b.stroke();
  }

  /** Arrows at both rims, stacked when there are several, and a tag above the lantern. */
  /** Chevrons at the edge the view is turning to. */
  private drawTurning(ctx: Ctx, turning: number) {
    const side = Math.sign(turning);
    const u = this.h * 0.035;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const x = (side > 0 ? this.w : 0) - side * u * (1.3 + i * 0.95);
      ctx.beginPath();
      ctx.moveTo(x - side * u * 0.45, this.h * 0.62 - u);
      ctx.lineTo(x + side * u * 0.45, this.h * 0.62);
      ctx.lineTo(x - side * u * 0.45, this.h * 0.62 + u);
      ctx.globalAlpha = clamp(Math.abs(turning) * 3 - i * 0.7, 0, 1);
      ctx.strokeStyle = '#0A0A0C';
      ctx.lineWidth = u * 0.62;
      ctx.stroke();
      ctx.strokeStyle = '#FFD60A';
      ctx.lineWidth = u * 0.3;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGuides(ctx: Ctx, guides: NonNullable<Scene['guides']>) {
    const u = this.h * 0.02;
    const stacked = { [-1]: 0, 0: 0, 1: 0 };
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(12, u * 1.15)}px "Space Grotesk Variable", sans-serif`;
    for (const g of guides.slice().sort((a, b) => a.far - b.far)) {
      if (g.side && stacked[g.side] > 3) continue;
      const x = g.x * this.w;
      const y = g.y * this.h + (g.side ? stacked[g.side]++ * u * 3.4 : 0);
      const [dx, dy] = g.side ? [g.side, 0] : [0, 1];
      ctx.beginPath();
      ctx.moveTo(x + dx * u, y + dy * u);
      ctx.lineTo(x - dx * u * 0.6 - dy * u, y - dy * u * 0.6 - dx * u);
      ctx.lineTo(x - dx * u * 0.6 + dy * u, y - dy * u * 0.6 + dx * u);
      ctx.closePath();
      ctx.strokeStyle = '#0A0A0C';
      ctx.lineWidth = u * 0.45;
      ctx.stroke();
      ctx.fillStyle = g.color;
      ctx.fill();
      const [tx, ty] = g.side ? [x - g.side * u * 2.4, y] : [x, y - u * 1.7];
      ctx.lineWidth = 4;
      ctx.strokeText(`${g.far} m`, tx, ty);
      ctx.fillText(`${g.far} m`, tx, ty);
    }
    ctx.restore();
  }

  /** Four arcs around the point of impact. They close in and turn when a foe is caught. */
  private drawSight(ctx: Ctx, s: NonNullable<Scene['sight']>) {
    const r = this.h * (s.locked ? 0.022 : 0.03);
    ctx.save();
    ctx.translate(s.x * this.w, s.y * this.h);
    ctx.lineCap = 'round';
    for (const [width, color] of [[7, '#0A0A0C'], [3, s.color]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4 + (s.locked ? this.time * 2.4 : 0);
        ctx.moveTo(Math.cos(a - 0.45) * r, Math.sin(a - 0.45) * r);
        ctx.arc(0, 0, r, a - 0.45, a + 0.45);
      }
      ctx.moveTo(0, 0);
      ctx.lineTo(0.01, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Cartoon hands for demo mode: ink outline, flat fill, one shade. */
  private drawPuppets(ctx: Ctx, hands: Hand[]) {
    for (const hand of hands) {
      const s = this.len(palmSize(hand));
      const P = hand.pts.map(this.px);
      const chains = [[0, 1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
      // Paint the fingers that are farther from the camera first.
      const depth = (c: number[]) => c.reduce((n, i) => n + hand.pts[i].z, 0) / c.length;
      const order = chains.slice().sort((a, b) => depth(b) - depth(a));
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const palm = () => {
        ctx.beginPath();
        for (const i of [0, 1, 5, 9, 13, 17]) ctx.lineTo(P[i].x, P[i].y);
        ctx.closePath();
      };
      const wrist = () => {
        const dx = P[0].x - P[9].x;
        const dy = P[0].y - P[9].y;
        ctx.beginPath();
        ctx.moveTo(P[0].x, P[0].y);
        ctx.lineTo(P[0].x + dx * 0.7, P[0].y + dy * 0.7);
      };
      const finger = (c: number[]) => {
        ctx.beginPath();
        c.forEach((i, k) => ctx[k ? 'lineTo' : 'moveTo'](P[i].x, P[i].y));
      };
      const ink = '#0A0A0C';
      const { skin, shade, cuff } = BARE;
      wrist();
      ctx.strokeStyle = ink;
      ctx.lineWidth = s * 0.72;
      ctx.stroke();
      ctx.strokeStyle = cuff;
      ctx.lineWidth = s * 0.62;
      ctx.stroke();
      palm();
      ctx.strokeStyle = ink;
      ctx.lineWidth = s * 0.36;
      ctx.stroke();
      ctx.strokeStyle = ctx.fillStyle = skin;
      ctx.lineWidth = s * 0.26;
      ctx.stroke();
      ctx.fill();
      for (const c of order) {
        finger(c);
        ctx.strokeStyle = ink;
        ctx.lineWidth = s * 0.31;
        ctx.stroke();
        ctx.strokeStyle = shade;
        ctx.lineWidth = s * 0.22;
        ctx.stroke();
        ctx.save();
        ctx.translate(-s * 0.022, -s * 0.012);
        finger(c);
        ctx.strokeStyle = skin;
        ctx.lineWidth = s * 0.165;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  private drawSkeleton(ctx: Ctx, hands: Hand[]) {
    ctx.save();
    ctx.lineCap = 'round';
    const f = Math.max(9, this.h * 0.013);
    for (const hand of hands) {
      const P = hand.pts.map(this.px);
      for (const [width, color] of [[7, 'rgba(0,229,255,0.18)'], [1.8, 'rgba(0,229,255,0.95)']] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (const [i, j] of HAND_BONES) {
          ctx.moveTo(P[i].x, P[i].y);
          ctx.lineTo(P[j].x, P[j].y);
        }
        ctx.stroke();
      }
      ctx.font = `500 ${f}px "JetBrains Mono Variable", monospace`;
      P.forEach((p, i) => {
        disc(ctx, p.x, p.y, 3.6, '#0A0A0C');
        disc(ctx, p.x, p.y, 2.4, [4, 8, 12, 16, 20].includes(i) ? '#FFD600' : '#ffffff');
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(String(i), p.x + 7, p.y - 6);
      });
    }
    ctx.restore();
  }

  private drawCharge(ctx: Ctx, c: ChargeView, hands: Hand[]) {
    const mine = hands.filter((q) => c.handIds.includes(q.id));
    if (!mine.length || c.progress <= 0.04 || c.progress >= 1) return;
    const a = this.anchorFor(mine, null);
    const k = c.progress;
    const r = a.s * (mine.length > 1 ? 1.9 : 1.55);
    const seed = Math.floor(this.time * 14);
    ctx.save();
    // Wind-up: energy is pulled into the hand, faster and tighter as the hold completes.
    glow(ctx, a.x, a.y, r * lerp(1, 2.6, k), c.color, 0.35 + 0.5 * k);
    for (let i = 0; i < 9; i++) {
      const rnd = seeded(i * 7 + 3);
      const u = (rnd() + this.time * (1.6 + k * 1.6)) % 1;
      const q = r * lerp(3.4, 0.7, u * u);
      const from = i * 0.72 + u * 2.6;
      swoosh(ctx, a.x, a.y, q, from, 0.75, a.s * lerp(0.04, 0.2, u), i % 3 ? c.color : '#ffffff', { grow: -0.32 });
    }
    // The ring closes like one brush stroke.
    ring(ctx, a.x, a.y, r, 1.5, 'rgba(255,255,255,0.35)');
    swoosh(ctx, a.x, a.y, r, -Math.PI / 2, TAU * k, a.s * 0.34, '#0A0A0C', { belly: 0.85 });
    swoosh(ctx, a.x, a.y, r, -Math.PI / 2, TAU * k, a.s * 0.2, c.color, { belly: 0.85 });
    if (k > 0.55) {
      burst(ctx, a.x, a.y, r * lerp(0.4, 1, k), 9, seed + 1, 0.3);
      ctx.fillStyle = rgba('#ffffff', (k - 0.55) * 0.9);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawEyes(ctx: Ctx, v: EyeView) {
    const r = this.len(v.face.width) * 0.085;
    ctx.save();
    ctx.globalAlpha = clamp(v.strength);
    for (const eye of [v.face.left, v.face.right]) {
      const p = this.px(eye);
      glow(ctx, p.x, p.y, r * 5, v.color, 0.9);
      const out = eye.x < v.face.center.x ? -1 : 1;
      if (v.style === 'moon') {
        disc(ctx, p.x, p.y, r * 1.12, '#0A0A0C');
        crescent(ctx, p.x, p.y, r, 0.72, this.time * 0.8, '#ffffff', v.color, '#150A3A');
        petalRing(ctx, p.x, p.y, r * 1.7, r * 0.16, v.color, 8, this.time * 1.5);
      } else if (v.style === 'feather') {
        disc(ctx, p.x, p.y, r * 0.9, '#ffffff');
        disc(ctx, p.x, p.y, r * 0.55, v.color);
        // Three quills of wind sweep back from the corner of the eye.
        for (let i = 0; i < 3; i++) {
          const a = (out > 0 ? 0 : Math.PI) + out * (-0.75 + i * 0.42);
          needle(ctx, p.x + Math.cos(a) * r * 1.5, p.y + Math.sin(a) * r * 1.5, r * (3.4 - i * 0.5 + 0.3 * Math.sin(this.time * 12 + i)), r * 0.7, a, { main: v.color, accent: '#0A6FBF', core: '#ffffff' });
        }
      } else if (v.style === 'ember') {
        ctx.save();
        ctx.translate(p.x, p.y);
        for (const [g, fill] of [[1.45, '#0A0A0C'], [1.15, v.color], [0.62, '#FFF3B0']] as const) {
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(-r * 1.5 * g, 0);
          ctx.quadraticCurveTo(0, -r * 1.05 * g, r * 1.5 * g, 0);
          ctx.quadraticCurveTo(0, r * 1.05 * g, -r * 1.5 * g, 0);
          ctx.fill();
        }
        ctx.fillStyle = '#0A0A0C';
        ctx.fillRect(-r * 0.12, -r * 0.6, r * 0.24, r * 1.2);
        ctx.restore();
        for (let i = 0; i < 3; i++) lick(ctx, p.x + (i - 1) * r, p.y - r * 0.6, -Math.PI / 2 + out * 0.3, r * (2.2 + 0.7 * Math.sin(this.time * 15 + i * 2)), r * 0.9, out * r * 0.5, i % 2 ? '#FFD600' : v.color);
        continue;
      } else {
        disc(ctx, p.x, p.y, r * 0.95, rgba(v.color, 0.85));
        disc(ctx, p.x, p.y, r * 0.6, '#ffffff');
        disc(ctx, p.x, p.y, r * 0.22, '#0A0A0C');
        ring(ctx, p.x, p.y, r * 1.35, 1.6, '#ffffff');
      }
      const seed = Math.floor(this.time * 14);
      lightning(ctx, p, { x: p.x + out * r * 7, y: p.y - r * 2.4 }, { spread: r * 1.3, width: 1.8, color: v.color, seed: seed + out + 3, branches: 1 });
    }
    ctx.restore();
  }

  /** A brass dial that hangs beside the head. The needle climbs, shakes, and can leave the scale. */
  private drawGauge(ctx: Ctx, s: GaugeView) {
    const { w, h } = this;
    const c = this.px(s.face.center);
    const fw = this.len(s.face.width);
    const R = Math.min(h * 0.21, w * 0.2);
    const right = c.x < w * 0.52;
    const x = clamp(c.x + (right ? 1 : -1) * (fw * 0.75 + R * 1.25), R * 1.2, w - R * 1.2);
    const y = clamp(c.y - R * 0.1, R * 1.4, h * 0.6);
    const pop = easeOutBack(s.t / 0.3);
    const k = s.level / DIAL_MAX;
    const over = k > 1;
    const ink = '#0A0A0C';
    ctx.save();
    // Petals of light open around the face while it listens.
    for (let i = 0; i < 3; i++) {
      const u = (this.time * 0.7 + i / 3) % 1;
      petalRing(ctx, c.x, c.y, fw * lerp(1.5, 0.75, u), fw * 0.035 * u, s.locked ? '#FFD600' : '#FF9100', 14, i + this.time * 0.4);
    }
    // A cord ties the dial to the raised hand.
    const from = this.px(s.hand.pts[8]);
    ctx.strokeStyle = ink;
    ctx.lineWidth = R * 0.07;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo((from.x + x) / 2, Math.max(from.y, y) + R * 0.8, x, y + R * 0.9);
    ctx.stroke();
    ctx.strokeStyle = '#C8324B';
    ctx.lineWidth = R * 0.035;
    ctx.stroke();

    ctx.translate(x, y);
    ctx.scale(pop, pop);
    if (over) ctx.rotate(Math.sin(this.time * 60) * 0.02);
    glow(ctx, 0, 0, R * 2.4, over ? '#FF3D00' : '#FFB300', 0.35 + clamp(k) * 0.6);
    disc(ctx, 0, 0, R * 1.14, ink);
    disc(ctx, 0, 0, R * 1.07, '#C98A2B');
    disc(ctx, 0, 0, R * 0.97, ink);
    disc(ctx, 0, 0, R * 0.93, '#FFF4DC');
    const at = (v: number) => Math.PI * 0.8 + clamp(v, 0, 1.16) * Math.PI * 1.4;
    // The scale runs from straw to red.
    for (const [a, b, color] of [[0, 0.45, '#8BC34A'], [0.45, 0.78, '#FFB300'], [0.78, 1, '#E53935']] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = R * 0.12;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.78, at(a), at(b));
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(8, R * 0.1)}px "JetBrains Mono Variable", monospace`;
    for (let i = 0; i <= 16; i++) {
      const a = at(i / 16);
      const long = i % 4 === 0;
      ctx.strokeStyle = ink;
      ctx.lineWidth = R * (long ? 0.035 : 0.018);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86);
      ctx.lineTo(Math.cos(a) * R * (long ? 0.68 : 0.76), Math.sin(a) * R * (long ? 0.68 : 0.76));
      ctx.stroke();
      ctx.fillStyle = ink;
      if (long) ctx.fillText(String((i / 16) * DIAL_MAX), Math.cos(a) * R * 0.54, Math.sin(a) * R * 0.54);
    }
    const shake = s.locked ? (over ? 0.03 : 0.004) : 0.02;
    const a = at(k) + Math.sin(this.time * 47) * shake;
    for (const [grow, fill] of [[1.7, ink], [1, '#C8324B']] as const) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * (0.8 + (grow - 1) * 0.05), Math.sin(a) * R * (0.8 + (grow - 1) * 0.05));
      ctx.lineTo(Math.cos(a + 1.57) * R * 0.045 * grow, Math.sin(a + 1.57) * R * 0.045 * grow);
      ctx.lineTo(-Math.cos(a) * R * 0.2, -Math.sin(a) * R * 0.2);
      ctx.lineTo(Math.cos(a - 1.57) * R * 0.045 * grow, Math.sin(a - 1.57) * R * 0.045 * grow);
      ctx.fill();
    }
    disc(ctx, 0, 0, R * 0.09, ink);
    disc(ctx, 0, 0, R * 0.055, '#C98A2B');
    if (over && s.locked) {
      // The glass gives way.
      ctx.strokeStyle = ink;
      ctx.lineWidth = R * 0.02;
      for (let i = 0; i < 7; i++) {
        const rnd = seeded(i + 21);
        const b = at(1.05) + (rnd() - 0.5) * 2.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(at(1.05)) * R * 0.8, Math.sin(at(1.05)) * R * 0.8);
        ctx.lineTo(Math.cos(b) * R * rnd() * 0.6, Math.sin(b) * R * 0.5 * rnd());
        ctx.lineTo(Math.cos(b) * R * 0.9, Math.sin(b) * R * 0.9);
        ctx.stroke();
      }
    }
    ctx.textBaseline = 'alphabetic';
    inkText(ctx, String(Math.round(s.level)), 0, R * 0.72, R * (s.locked ? 0.46 : 0.34), s.locked ? '#FFD600' : '#ffffff');
    ctx.restore();
  }

  /** What an attack looks like on its way across. */
  private drawShot(ctx: Ctx, s: Projectile, x: number, y: number, r: number, a: number, from: V2) {
    const t = this.time;
    const pal = s.palette;
    const dir = s.from === 0 ? 1 : -1;
    switch (s.vfx) {
      case 'cranes': case 'cyclone':
        return sphere(ctx, x, y, r * 1.5, t, pal);
      case 'pistol': case 'gatling': case 'bazooka': case 'redhawk':
        // The stretched arm is drawn by the effect itself. Only the rush of air travels.
        for (let i = 0; i < 3; i++) swoosh(ctx, x - dir * i * r * 1.4, y, r * (2.2 - i * 0.4), a - 1.3, 2.6, r * 0.3, i ? pal.main : pal.core, { flat: 0.5, tilt: a + Math.PI / 2 });
        return;
      case 'migration': case 'wave': case 'feathers':
        for (let i = 0; i < 5; i++) crane(ctx, x - dir * r * (i % 3) * 1.3, y + (i - 2) * r * 0.7, r * 1.15, a, Math.sin(t * 16 + i * 2), '#ffffff', pal.main);
        return;
      case 'loom': case 'comet':
        for (let i = -1; i <= 1; i++) needle(ctx, x - dir * Math.abs(i) * r * 1.6, y + i * r * 0.9, r * 6, r * 0.8, a, pal);
        return;
      case 'ascend': case 'serpent':
        return koi(ctx, Array.from({ length: 23 }, (_, i) => ({ x: x - Math.cos(a) * i * r * 0.36, y: y - Math.sin(a) * i * r * 0.36 + Math.sin(t * 14 - i * 0.4) * r * 0.3 * (i / 14) })), r * 0.85, t, pal);
      case 'inktide':
        for (let i = 3; i >= 0; i--) splat(ctx, x - dir * i * r * 1.1, y, r * (1.2 - i * 0.22), i + 3, i ? '#0A0A0C' : pal.main);
        return;
      case 'toll':
        for (let i = 0; i < 3; i++) petalRing(ctx, x - dir * i * r * 1.1, y, r * (1.7 - i * 0.35), r * 0.3, i ? pal.main : pal.core, 10, t * 3 + i);
        return;
      case 'anvils': case 'colossus':
        return hammer(ctx, x, y, r * 1.9, t * 11 * dir, 1, pal);
      case 'kites': case 'festival': case 'typhoon':
        for (let i = -1; i <= 1; i++) kite(ctx, x - dir * Math.abs(i) * r * 1.5, y + i * r * 1.5, r * 1.4, a, t + i, pal);
        return;
      case 'stag': case 'hunt': case 'antlers':
        return stag(ctx, x, y, r * 2.1, dir, t * 15, '#1D1140', pal.main);
      case 'lantern': case 'tide': case 'papermoon': case 'dragon':
        for (let i = 0; i < 4; i++) {
          const q = { x: x - dir * i * r * 1.5, y: y + Math.sin(t * 6 + i * 1.5) * r * 0.9 };
          glow(ctx, q.x, q.y, r * 3, pal.main, 0.7);
          lantern(ctx, q.x, q.y, r * 0.95, Math.sin(t * 8 + i) * 0.3, pal);
        }
        return;
      case 'rivets': case 'gears': case 'fireworks':
        for (let i = 0; i < 6; i++) rivet(ctx, x - dir * i * r * 1.2, y + ((i * 7) % 5 - 2) * r * 0.45, r * 0.55, a, pal);
        return;
      case 'eclipse': case 'nightfall': case 'moonfall': case 'daynight': case 'stars': case 'screens':
        glow(ctx, x, y, r * 4.5, pal.main, 1);
        disc(ctx, x, y, r * 1.5, '#0A0A0C');
        return crescent(ctx, x, y, r * 1.38, 0.7, t * 3, pal.core, pal.main, '#12062B');
      case 'bell':
        glow(ctx, x, y, r * 5, pal.main, 1);
        disc(ctx, x, y, r * 1.75, '#0A0A0C');
        return sphere(ctx, x, y, r * 1.5, t * 1.4, { main: pal.main, accent: '#5B13B8', core: pal.core });
      case 'hammer':
        glow(ctx, x, y, r * 6, pal.main, 1);
        return sphere(ctx, x, y, r * 2.3, t * 0.4, { main: pal.main, accent: '#0B6FD6', core: pal.core });
      case 'inkbreak':
        glow(ctx, x, y, r * 4, pal.main, 1);
        for (let i = 0; i < 4; i++) lightning(ctx, { x: x - dir * r * (5 + i), y: y + (i - 1.5) * r * 0.7 }, { x, y }, { spread: r * 1.1, width: 6, color: i % 2 ? pal.main : '#0A0A0C', core: i % 2 ? '#ffffff' : '#0A0A0C', additive: i % 2 === 1, seed: Math.floor(t * 20) * 4 + i, branches: 2 });
        burst(ctx, x, y, r * 1.6, 10, Math.floor(t * 16), 0.5);
        ctx.fillStyle = '#0A0A0C';
        return ctx.fill();
      case 'river': case 'molten': case 'beam':
        beam(ctx, from.x, from.y, a, Math.hypot(x - from.x, y - from.y), r * 0.7, t, { outer: pal.main, mid: pal.accent, core: pal.core });
        glow(ctx, x, y, r * 4, pal.main, 1);
        return s.vfx === 'beam' ? gem(ctx, x, y, r * 0.9, t * 3, pal) : sphere(ctx, x, y, r * 1.2, t, pal);
      case 'needle': case 'lightning':
        lightning(ctx, { x: x - dir * r * 5, y }, { x, y }, { spread: r, width: 5, color: pal.main, seed: Math.floor(t * 20) + 1, branches: 4 });
        return glow(ctx, x, y, r * 4, pal.main, 1);
      case 'koi': case 'fire': case 'eruption': case 'spire': case 'fortress':
        glow(ctx, x, y, r * 4, pal.main, 0.9);
        for (let i = 0; i < 7; i++) lick(ctx, x, y, a + Math.PI + (i - 3) * 0.32, r * (3.4 - Math.abs(i - 3) * 0.5), r * 1.3, Math.sin(t * 16 + i) * r * 0.5, i % 2 ? pal.main : pal.accent);
        disc(ctx, x, y, r * 1.02, '#0A0A0C');
        return disc(ctx, x, y, r * 0.85, pal.core);
      default:
        glow(ctx, x, y, r * 3.5, pal.main, 0.9);
        gem(ctx, x, y, r * 1.2, t * 3, pal);
    }
  }

  private drawBattle(ctx: Ctx, b: BattleView) {
    const { w, h } = this;
    for (const s of b.shots) {
      const from = b.origin[s.from];
      const to = b.origin[s.from === 0 ? 1 : 0];
      const wait = Math.min(0.3, s.travel * 0.3);
      const k = clamp((s.age - wait) / (s.travel - wait));
      if (k <= 0) continue;
      const dir = s.from === 0 ? 1 : -1;
      const e = k * k * (3 - 2 * k);
      const place = (v: number) => ({ x: lerp(from.x, to.x, v), y: lerp(from.y, to.y, v) - Math.sin(v * Math.PI) * h * 0.06 });
      const p = place(e);
      const q = place(Math.max(0, e - 0.03));
      const r = h * (s.ultimate ? 0.062 : 0.038) * Math.min(1.5, s.boost);
      this.drawShot(ctx, s, p.x, p.y, r, e > 0.03 ? Math.atan2(p.y - q.y, p.x - q.x) : dir > 0 ? 0 : Math.PI, from);
      if (Math.random() < 0.9) this.fx.add({ x: p.x, y: p.y, vx: -dir * rand(200, 700), vy: rand(-120, 120), color: s.color, shape: 'streak', size: r * 0.3, life: 0.4 });
    }
    if (b.clash) {
      const c = b.clash;
      const x = w * (0.5 + clamp(c.balance, -1, 1) * 0.34);
      const y = (b.origin[0].y + b.origin[1].y) / 2;
      const R = h * (0.1 + Math.min(c.t, 2) * 0.07);
      const seed = Math.floor(this.time * 18);
      [0, 1].forEach((i) => {
        const o = b.origin[i];
        beam(ctx, o.x, o.y, Math.atan2(y - o.y, x - o.x), Math.hypot(x - o.x, y - o.y), h * 0.045, this.time * (i ? 1 : 1.1), { outer: c.colors[i], mid: rgba('#ffffff', 0.55), core: '#ffffff' });
      });
      speedLines(ctx, w, h, { x, y }, { count: 100, inner: h * 0.46, color: '#ffffff', seed, alpha: 0.6, width: 0.02 });
      glow(ctx, x - R * 0.4, y, R * 3.4, c.colors[0], 1);
      glow(ctx, x + R * 0.4, y, R * 3.4, c.colors[1], 1);
      for (let i = 0; i < 10; i++) {
        const rnd = seeded(seed * 7 + i);
        const a = (i / 10) * TAU + rnd();
        lightning(ctx, { x, y }, { x: x + Math.cos(a) * R * 3, y: y + Math.sin(a) * R * 3 }, { spread: R * 0.6, width: 4, color: c.colors[Math.cos(a) > 0 ? 1 : 0], seed: seed * 7 + i });
      }
      burst(ctx, x, y, R * 1.5, 14, seed, 0.55);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      for (let i = 0; i < 4; i++) {
        const a = rand(0, TAU);
        this.fx.add({ x, y, vx: Math.cos(a) * h * 1.6, vy: Math.sin(a) * h * 1.6, color: c.colors[i % 2], shape: 'streak', size: 13, life: 0.5, drag: 1.5 });
      }
    }
  }

  private drawPulses(ctx: Ctx, dt: number) {
    for (const p of this.pulses) {
      p.t += dt;
      const k = p.t / 0.5;
      const r = this.h * 0.11 * p.size * easeOut(k);
      ring(ctx, p.x, p.y, r, lerp(this.h * 0.03, 1, clamp(k)), rgba(p.color, 1 - clamp(k)));
      ring(ctx, p.x, p.y, r * 0.86, 2, `rgba(255,255,255,${1 - clamp(k)})`);
    }
    this.pulses = this.pulses.filter((p) => p.t < 0.5);
  }

  private drawTexts(ctx: Ctx, dt: number) {
    for (const d of this.texts) {
      d.t += dt;
      const k = easeOutBack(d.t / 0.18);
      ctx.save();
      ctx.globalAlpha = clamp((1.1 - d.t) / 0.3);
      ctx.translate(d.x, d.y - easeOut(d.t / 1.1) * this.h * 0.12);
      ctx.rotate(-0.08);
      ctx.scale(k, k);
      ctx.textAlign = 'center';
      inkText(ctx, d.text, 0, 0, this.h * (d.big ? 0.15 : d.small ? 0.055 : 0.1), d.color);
      ctx.restore();
    }
    this.texts = this.texts.filter((d) => d.t < 1.1);
  }

  /** Technique lettering: vertical characters on one side, or a full-width slam for a Chant Boost. */
  private drawTitles(ctx: Ctx, dt: number) {
    const { w, h } = this;
    for (const t of this.titles) {
      t.t += dt;
      const fade = clamp((t.life - t.t) / 0.25);
      const chars = [...t.kanji];
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (t.boosted) {
        const size = Math.min(h * 0.27, (w * 0.86) / chars.length);
        const slide = 1 - easeOut(t.t / 0.2);
        ctx.translate(w / 2, h * 0.5);
        ctx.rotate(-0.07);
        ctx.fillStyle = '#0A0A0C';
        ctx.fillRect(-w * (1 - slide) * 0.7, -size * 0.66, w * 1.4 * (1 - slide), size * 1.32);
        ctx.fillStyle = t.palette.main;
        ctx.fillRect(-w * 0.7 - slide * w, -size * 0.78, w * 1.4, size * 0.08);
        ctx.fillRect(-w * 0.7 + slide * w, size * 0.7, w * 1.4, size * 0.08);
        chars.forEach((ch, i) => {
          const k = easeOutBack((t.t - i * 0.045) / 0.2);
          if (k <= 0) return;
          ctx.save();
          ctx.translate((i - (chars.length - 1) / 2) * size * 0.98, 0);
          ctx.scale(lerp(2.4, 1, clamp(k)), lerp(2.4, 1, clamp(k)));
          inkText(ctx, ch, 0, 0, size * 0.92, i % 2 ? '#ffffff' : t.palette.main);
          ctx.restore();
        });
        ctx.font = `700 ${h * 0.03}px "JetBrains Mono Variable", monospace`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`CHANT BOOST ×1.5 // ${t.name.toUpperCase()}`, 0, size * 0.98);
      } else {
        const size = Math.min(h * 0.12, (h * 0.68) / chars.length);
        const x = t.side > 0 ? w - size * 1.15 : size * 1.15;
        const top = h * 0.5 - ((chars.length - 1) / 2) * size * 1.02;
        chars.forEach((ch, i) => {
          const k = easeOutBack((t.t - i * 0.035) / 0.18);
          if (k <= 0) return;
          ctx.save();
          ctx.translate(x, top + i * size * 1.02);
          const s = lerp(2.1, 1, clamp(k));
          ctx.scale(s, s);
          if ('ー〜・'.includes(ch)) ctx.rotate(Math.PI / 2);
          inkText(ctx, ch, 0, 0, size, '#ffffff', i % 2 ? '#0A0A0C' : t.palette.main);
          ctx.restore();
        });
      }
      ctx.restore();
    }
    this.titles = this.titles.filter((t) => t.t < t.life);
  }

  /** The drawn impact frame: ink wedges on white, then the same frame flipped to black and colour. */
  private drawInkFrame(ctx: Ctx, k: number, at: { x: number; y: number; color: string }) {
    const { w, h } = this;
    const flip = k < 0.5;
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = flip ? 'multiply' : 'color-dodge';
    ctx.fillStyle = flip ? '#3a3a3a' : '#c4c4c4';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    const seed = flip ? 31 : 12;
    speedLines(ctx, w, h, at, { count: 46, inner: h * 0.3, color: flip ? at.color : '#0A0A0C', seed, alpha: 1, width: 0.075 });
    speedLines(ctx, w, h, at, { count: 90, inner: h * 0.2, color: flip ? '#ffffff' : '#0A0A0C', seed: seed + 5, alpha: 1, width: 0.012 });
    burst(ctx, at.x, at.y, h * 0.3, 13, seed, 0.42);
    ctx.fillStyle = flip ? at.color : '#0A0A0C';
    ctx.fill();
    burst(ctx, at.x, at.y, h * 0.23, 13, seed, 0.42);
    ctx.fillStyle = flip ? '#0A0A0C' : '#ffffff';
    ctx.fill();
  }

  private drawImpacts(ctx: Ctx, dt: number) {
    if (!this.impacts.length) return;
    const { w, h } = this;
    for (const i of this.impacts) {
      const k = i.left / i.max;
      ctx.save();
      if (i.kind === 'white') {
        ctx.globalAlpha = 0.85 * k;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      } else if (i.kind === 'invert' || i.kind === 'mono') {
        // Drop colour, crush contrast, then flip it for the inverted frame.
        ctx.globalCompositeOperation = 'saturation';
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'color-dodge';
        ctx.fillStyle = '#8a8a8a';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'color-burn';
        ctx.fillStyle = '#6a6a6a';
        ctx.fillRect(0, 0, w, h);
        if (i.kind === 'invert') {
          ctx.globalCompositeOperation = 'difference';
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
        }
      } else if (i.kind === 'ink') {
        this.drawInkFrame(ctx, k, i.at ?? { x: w / 2, y: h / 2, color: '#ffffff' });
      } else if (i.kind === 'chroma') {
        const d = w * 0.014 * (0.4 + k);
        for (const [c, tint] of [[this.tmpA, '#ff0030'], [this.tmpB, '#00ffcf']] as const) {
          const g = c.getContext('2d')!;
          g.globalCompositeOperation = 'copy';
          g.drawImage(this.canvas, 0, 0);
          g.globalCompositeOperation = 'multiply';
          g.fillStyle = tint;
          g.fillRect(0, 0, w, h);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(this.tmpA, -d, 0);
        ctx.drawImage(this.tmpB, d, 0);
      } else {
        // Comic border: jagged black teeth around the frame.
        const rnd = seeded(Math.floor(i.left * 30) + 5);
        ctx.fillStyle = '#0A0A0C';
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        const n = 44;
        for (let j = n; j >= 0; j--) {
          const a = (j / n) * TAU;
          const q = j % 2 ? 0.8 : 0.98 + rnd() * 0.12;
          ctx.lineTo(w / 2 + Math.cos(a) * w * 0.6 * q, h / 2 + Math.sin(a) * h * 0.6 * q);
        }
        ctx.fill('evenodd');
      }
      ctx.restore();
      i.left -= dt;
    }
    this.impacts = this.impacts.filter((i) => i.left > 0);
  }
}

export const toPt = (x: number, y: number, z = 0): Pt => ({ x, y, z });
