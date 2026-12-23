/**
 * The compositor. It owns the canvas, the live effects and every screen-space flourish:
 * impact frames, RGB split, shake, speed lines, charge rings, skeleton and title cards.
 * It is driven by plain method calls once per animation frame and never touches React.
 */
import type { Projectile } from './battleEngine';
import { TRAVEL } from './battleEngine';
import { HAND_BONES, palmCenter, palmSize } from './gestureClassifier';
import { TAU, clamp, easeOut, easeOutBack, lerp, rand, rgba, seeded } from './math';
import type { Face, Hand, Palette, Pt, VfxKind } from './types';
import { beam, burst, disc, glow, inkText, lightning, polygon, ring, speedLines, swoosh, type Ctx, type V2 } from './vfx/draw';
import { createEffect, sphere, type Anchor, type Effect, type ImpactKind, type Stage } from './vfx/effects';
import { Particles } from './vfx/particles';

export interface ChargeView {
  /** Hand ids that form the sign. */
  handIds: number[];
  progress: number;
  color: string;
}
export interface EyeView {
  face: Face;
  style: 'six' | 'tomoe' | 'ki' | 'custom';
  color: string;
  strength: number;
}
export interface ScouterView {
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
  scouter: ScouterView | null;
  battle: BattleView | null;
  skeleton: boolean;
  /** The computer opponent, drawn on the right side of the arena. */
  rival: { canvas: HTMLCanvasElement; x: number; hurt: number } | null;
  /** Draws synthetic hands as solid cartoon hands, for demo mode. */
  puppetHands: boolean;
}

interface Pulse extends V2 { color: string; size: number; t: number }
interface DamageText extends V2 { text: string; color: string; t: number; big: boolean }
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
      x: p.x, y: p.y, s: h * 0.11, wrist: { x: p.x, y: p.y + h * 0.1 }, index: { x: p.x - h * 0.02, y: p.y - h * 0.1 }, middle: { x: p.x + h * 0.02, y: p.y - h * 0.11 },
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
        x, y, s: Math.min(s, h * 0.15), wrist: mean(0), index: mean(8), middle: mean(12),
        body: { x, top: Math.max(h * 0.08, y - s * 4.4), head: s * 2.6, hasFace: false },
      };
    }
    if (face) {
      const t = this.px(face.top);
      const f = this.px(face.center);
      const chin = this.px(face.chin);
      a.mouth = { x: lerp(f.x, chin.x, 0.5), y: lerp(f.y, chin.y, 0.5) };
      a.body = { x: f.x, top: t.y - this.len(face.height) * 0.12, head: this.len(face.height) * 1.12, hasFace: true };
    }
    return a;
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
  damage(x: number, y: number, amount: number, color: string, big = false) {
    this.texts.push({ x, y, text: `-${amount}`, color, t: 0, big });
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

  spawn(kind: VfxKind | 'charge', o: { anchor: () => Anchor; palette: Palette; size: number; dir: 1 | -1; owner: number }, make?: Effect): Effect {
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
    if (!this.clean && this.dimNow > 0.01) this.drawDim(ctx);
    this.drawBackLayer(ctx, scene);
    if (scene.puppetHands) this.drawPuppets(ctx, scene.hands);
    for (const x of this.effects) x.e.front(ctx, this);
    if (scene.battle) this.drawBattle(ctx, scene.battle);
    for (const e of scene.eyes) this.drawEyes(ctx, e);
    this.fx.draw(ctx);
    if (this.clean) return;
    if (scene.skeleton) this.drawSkeleton(ctx, scene.hands);
    for (const c of scene.charges) this.drawCharge(ctx, c, scene.hands);
    if (scene.scouter) this.drawScouter(ctx, scene.scouter);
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
    this.clean = true;
    this.frame(0, { ...scene, rival: null });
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
      for (const f of scene.faces) this.maskBody(b, f, grow);
      for (const hand of scene.hands) this.maskHand(b, hand, grow);
    }
    b.globalAlpha = 1;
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

  /** Cartoon glove hands for demo mode: ink outline, flat fill, one shade. */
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
      const skin = '#F1C7A5';
      wrist();
      ctx.strokeStyle = ink;
      ctx.lineWidth = s * 0.72;
      ctx.stroke();
      ctx.strokeStyle = '#EDEAE3';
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
        ctx.strokeStyle = '#D99B78';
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
      if (v.style === 'tomoe') {
        disc(ctx, p.x, p.y, r, '#0A0A0C');
        disc(ctx, p.x, p.y, r * 0.9, '#E1062C');
        ring(ctx, p.x, p.y, r * 0.55, r * 0.08, '#0A0A0C');
        disc(ctx, p.x, p.y, r * 0.24, '#0A0A0C');
        for (let i = 0; i < 3; i++) {
          const a = this.time * 5 + (i / 3) * TAU;
          disc(ctx, p.x + Math.cos(a) * r * 0.55, p.y + Math.sin(a) * r * 0.55, r * 0.17, '#0A0A0C');
          ctx.strokeStyle = '#0A0A0C';
          ctx.lineWidth = r * 0.12;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.62, a, a + 0.55);
          ctx.stroke();
        }
      } else {
        disc(ctx, p.x, p.y, r * 0.95, rgba(v.color, 0.85));
        disc(ctx, p.x, p.y, r * 0.6, '#ffffff');
        disc(ctx, p.x, p.y, r * 0.22, '#0A0A0C');
        ring(ctx, p.x, p.y, r * 1.35, 1.6, '#ffffff');
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        polygon(ctx, p.x, p.y, r * 1.35, 6, this.time * 2, 2);
        ctx.stroke();
      }
      const seed = Math.floor(this.time * 14);
      const out = eye.x < v.face.center.x ? -1 : 1;
      lightning(ctx, p, { x: p.x + out * r * 7, y: p.y - r * 2.4 }, { spread: r * 1.3, width: 1.8, color: v.color, seed: seed + out + 3, branches: 1 });
    }
    ctx.restore();
  }

  private drawScouter(ctx: Ctx, s: ScouterView) {
    const green = '#3DFFB0';
    const { w, h } = this;
    const eye = this.px(Math.abs(s.hand.pts[8].x - s.face.left.x) < Math.abs(s.hand.pts[8].x - s.face.right.x) ? s.face.left : s.face.right);
    const R = this.len(s.face.width) * 0.34;
    const f = Math.max(10, h * 0.016);
    ctx.save();
    // Tinted lens over the eye.
    ctx.fillStyle = rgba(green, 0.22);
    ctx.strokeStyle = green;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(eye.x - R, eye.y - R * 0.72, R * 2, R * 1.44, R * 0.3);
    ctx.fill();
    ctx.stroke();
    ring(ctx, eye.x, eye.y, R * (0.5 + 0.05 * Math.sin(this.time * 8)), 2, green);
    ctx.setLineDash([6, 6]);
    ring(ctx, eye.x, eye.y, R * 1.5, 1.5, rgba(green, 0.8));
    ctx.setLineDash([]);
    // Full-frame target reticle with a sweeping scan line.
    const c = this.px(s.face.center);
    const q = this.len(s.face.height) * lerp(1.7, 1.05, easeOut(s.t / 1.6));
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.moveTo(c.x + sx * q, c.y + sy * q * 0.62);
      ctx.lineTo(c.x + sx * q, c.y + sy * q);
      ctx.lineTo(c.x + sx * q * 0.62, c.y + sy * q);
    }
    ctx.stroke();
    if (!s.locked) {
      const y = c.y - q + ((this.time * 0.9) % 1) * q * 2;
      ctx.fillStyle = rgba(green, 0.5);
      ctx.fillRect(c.x - q, y, q * 2, 2);
      ctx.fillStyle = rgba(green, 0.08);
      ctx.fillRect(c.x - q, y - q * 0.3, q * 2, q * 0.3);
    }
    ctx.font = `600 ${f}px "JetBrains Mono Variable", monospace`;
    ctx.textBaseline = 'middle';
    const lx = Math.min(c.x + q + 14, w - f * 13);
    ctx.fillStyle = green;
    ['AURA SCAN', s.locked ? 'LOCKED' : 'READING…', 'LEVEL'].forEach((line, i) => ctx.fillText(line, lx, c.y - q + f + i * f * 1.5));
    ctx.textBaseline = 'alphabetic';
    inkText(ctx, Math.round(s.level).toLocaleString('en-US'), lx, c.y - q + f * 8, f * (s.locked ? 3.6 : 2.6), s.locked ? '#FFD600' : green);
    ctx.restore();
  }

  private drawBattle(ctx: Ctx, b: BattleView) {
    const { w, h } = this;
    for (const s of b.shots) {
      const from = b.origin[s.from];
      const to = b.origin[s.from === 0 ? 1 : 0];
      const k = clamp((s.age - 0.3) / (TRAVEL - 0.3));
      if (k <= 0) continue;
      const dir = s.from === 0 ? 1 : -1;
      const e = k * k * (3 - 2 * k);
      const x = lerp(from.x, to.x, e);
      const y = lerp(from.y, to.y, e) - Math.sin(e * Math.PI) * h * 0.06;
      const r = h * (s.ultimate ? 0.1 : 0.055) * Math.min(1.5, s.boost);
      const pal = { main: s.color, accent: s.color, core: '#ffffff' };
      if (s.type.startsWith('BEAM') || s.ultimate) {
        beam(ctx, from.x, from.y, Math.atan2(y - from.y, x - from.x), Math.hypot(x - from.x, y - from.y), r * 0.7, this.time, { outer: s.color, mid: rgba('#ffffff', 0.6), core: '#ffffff' });
      }
      if (s.type === 'PIERCE' || s.type === 'STRIKE') {
        lightning(ctx, { x: x - dir * w * 0.16, y }, { x, y }, { spread: r, width: 5, color: s.color, seed: Math.floor(this.time * 20) + 1, branches: 4 });
        glow(ctx, x, y, r * 4, s.color, 1);
        burst(ctx, x, y, r * 1.3, 9, Math.floor(this.time * 18), 0.45);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      } else sphere(ctx, x, y, r, this.time * 1.5, pal);
      if (Math.random() < 0.9) this.fx.add({ x, y, vx: -dir * rand(200, 700), vy: rand(-120, 120), color: s.color, shape: 'streak', size: r * 0.25, life: 0.4 });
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
      inkText(ctx, d.text, 0, 0, this.h * (d.big ? 0.15 : 0.1), d.color);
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
