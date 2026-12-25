/**
 * Turns shaky camera readings into an aim the player can trust. Three steps: steady the hand, decide which
 * hand leads, and spread the part of the picture an arm reaches easily over the whole screen.
 * Plain numbers in and out, so a test can wave a made-up hand at it.
 */
import { palmCenter, palmSize } from '../engine/gestureClassifier';
import { clamp, lerp, smooth } from '../engine/math';
import type { Face, Hand, Pt } from '../engine/types';

export interface Dot {
  x: number;
  y: number;
}

/** How far above the palm the sight sits, as a share of the screen: just past the fingertips. */
export const SIGHT = 0.17;

/**
 * The One Euro filter (Casiez, Roussel and Vogel, 2012): a still hand is smoothed hard and a fast one hardly
 * at all, so the aim neither trembles nor trails behind.
 */
export class OneEuro {
  value: number | null = null;
  /** Change per second. */
  speed = 0;
  private raw = 0;

  constructor(private still: number, private quick: number) {}

  /** How far behind the filter runs right now, in seconds. */
  get lag() {
    return 1 / (2 * Math.PI * (this.still + this.quick * Math.abs(this.speed)));
  }

  push(v: number, dt: number): number {
    if (this.value === null) {
      this.raw = v;
      return (this.value = v);
    }
    const k = (hz: number) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
    this.speed = lerp(this.speed, (v - this.raw) / dt, k(5));
    this.raw = v;
    return (this.value = lerp(this.value, v, k(this.still + this.quick * Math.abs(this.speed))));
  }
}

const AXES = ['x', 'y', 'z'] as const;
/** Readings are this old when they arrive: the camera's exposure plus the time the model needs. */
const LATE = 0.03;
/** Smoothing of the palm in hertz: at rest, and what each unit of speed adds. Tuned on a noisy, late, 30 fps camera in `aim.test.ts`. */
const STILL = 0.8;
const QUICK = 12;
/** Slower than the first of these a hand counts as still, faster than the second as moving. */
const MOVING = [0.1, 0.3];

/** One hand, steadied. The palm and the fingers around it are filtered apart, because they move differently. */
class SteadyHand {
  private palm = AXES.map(() => new OneEuro(STILL, QUICK));
  private fingers = Array.from({ length: 21 }, () => AXES.map(() => new OneEuro(3.2, 9)));
  private at = 0;
  hand!: Hand;

  read(hand: Hand, now: number) {
    const dt = clamp((now - this.at) / 1000, 0.004, 0.2);
    this.at = now;
    this.hand = hand;
    const pts = hand.raw ?? hand.pts;
    const c = palmCenter({ ...hand, pts });
    AXES.forEach((a, i) => this.palm[i].push(c[a], dt));
    pts.forEach((p, n) => AXES.forEach((a, i) => this.fingers[n][i].push(p[a] - c[a], dt)));
  }

  /** The hand as it should be by now. A moving hand is carried on along its way, a still one is left alone. */
  show(now: number): Hand {
    const ahead = Math.min(0.045, Math.max(0, (now - this.at) / 1000)) + LATE;
    const sure = smooth(MOVING[0], MOVING[1], Math.hypot(this.palm[0].speed, this.palm[1].speed));
    const [x, y, z] = this.palm.map((f, i) => f.value! + (i < 2 ? f.speed * sure * (ahead + f.lag) : 0));
    return {
      ...this.hand,
      pts: this.fingers.map((f): Pt => ({ x: x + f[0].value!, y: y + f[1].value!, z: z + f[2].value! })),
    };
  }
}

export class SteadyHands {
  private known = new Map<number, SteadyHand>();

  /** Call once for every new camera frame. */
  read(hands: Hand[], now: number) {
    for (const id of this.known.keys()) if (!hands.some((h) => h.id === id)) this.known.delete(id);
    for (const h of hands) {
      let s = this.known.get(h.id);
      if (!s) this.known.set(h.id, (s = new SteadyHand()));
      s.read(h, now);
    }
  }
  /** Call for every frame drawn. */
  show(now: number): Hand[] {
    return [...this.known.values()].map((s) => s.show(now));
  }
  reset() {
    this.known.clear();
  }
}

/** Chooses the hand that aims. It stays the same one until the other is clearly raised instead. */
export class Lead {
  private id: number | null = null;
  private since = 0;

  pick(hands: Hand[], now: number): Hand | null {
    const top = hands.reduce<Hand | null>((a, b) => (!a || palmCenter(b).y < palmCenter(a).y ? b : a), null);
    const mine = hands.find((h) => h.id === this.id) ?? null;
    if (!mine || !top) {
      this.id = top?.id ?? null;
      this.since = now;
      return top;
    }
    const higher = top !== mine && palmCenter(mine).y - palmCenter(top).y > palmSize(mine) * 1.1;
    if (!higher) this.since = now;
    else if (now - this.since > 220) {
      this.id = top.id;
      this.since = now;
      return top;
    }
    return mine;
  }
  /** The hand that made the last sign keeps the aim. */
  keep(id: number) {
    this.id = id;
  }
}

/** A hand held at ease aims here: a little above the middle, where things happen. */
const LEVEL = 0.42;

/** The part of the camera picture that stands for the whole screen. `h` is its height; its width follows the screen. */
export interface Zone extends Dot {
  h: number;
}

/**
 * Finds that part from the player's own size and place, so it works the same near the camera and far from it.
 * Once found it holds still. Only a real change of seat moves it.
 */
export class Reach {
  zone: Zone = { x: 0.89, y: 0.56, h: 0.66 };
  private goal = this.zone;
  private moved = 0;
  private known = false;

  static of(face: Face | null, picture: number, screen: number): Zone {
    const h = face ? clamp(face.height * 2.5, 0.46, 0.7) : 0.66;
    const x = face ? face.center.x : picture / 2;
    const y = face ? face.center.y + face.height * 0.75 : 0.56;
    // Near the border of the picture part of the hand is cut off and gets lost, so keep clear of it.
    const w = Math.min(h * screen, picture * 0.86);
    return { x: clamp(x, w / 2 + picture * 0.06, picture - w / 2 - picture * 0.06), y: clamp(y, h * LEVEL + 0.07, 0.9 - h * (1 - LEVEL)), h };
  }

  update(dt: number, face: Face | null, picture: number, screen: number, busy: boolean) {
    const want = Reach.of(face, picture, screen);
    if (!this.known) {
      this.goal = want;
      this.zone = { ...want };
      this.known = !!face;
      return;
    }
    const g = this.goal;
    const off = face && (Math.hypot(want.x - g.x, want.y - g.y) > 0.17 || want.h / g.h > 1.3 || g.h / want.h > 1.3);
    this.moved = off && !busy ? this.moved + dt : 0;
    if (this.moved > 1.4) {
      this.goal = want;
      this.moved = 0;
    }
    if (busy) return;
    const k = 1 - Math.exp(-dt * 6);
    this.zone = { x: lerp(this.zone.x, this.goal.x, k), y: lerp(this.zone.y, this.goal.y, k), h: lerp(this.zone.h, this.goal.h, k) };
  }
  /** Measures the player again from their next frame. */
  forget() {
    this.known = false;
    this.moved = 0;
  }

  /** A point of the picture on the screen, both sides 0 to 1. Equal moves of the hand are equal moves of the aim, whatever their direction. */
  onScreen(p: Dot, screen: number): Dot {
    return { x: 0.5 + (p.x - this.zone.x) / (this.zone.h * screen), y: LEVEL + (p.y - this.zone.y) / this.zone.h };
  }
}

/** Hides a jump: when the aim passes from one hand to another it glides across instead. */
export class Glide {
  private off = { x: 0, y: 0 };
  private last: Dot | null = null;
  private key = '';

  follow(p: Dot, key: string, dt: number): Dot {
    if (this.last && key !== this.key) this.off = { x: this.last.x - p.x, y: this.last.y - p.y };
    this.key = key;
    const k = Math.exp(-dt * 13);
    this.off.x *= k;
    this.off.y *= k;
    this.last = { x: p.x + this.off.x, y: p.y + this.off.y };
    return this.last;
  }
  reset() {
    this.last = null;
    this.off = { x: 0, y: 0 };
  }
}

/**
 * Walking without a keyboard: lean toward the camera to go forward, back to go back, to a side to turn there.
 * Everything is measured against how the player sat when the stage began.
 */
export class Lean {
  forward = 0;
  side = 0;
  private rest: { x: number; w: number } | null = null;
  private seen = { x: 0, w: 0, time: 0 };

  update(dt: number, face: Face | null) {
    if (!face) {
      this.forward = this.side = 0;
      return;
    }
    const s = this.seen;
    const k = s.time ? 1 - Math.exp(-dt * 9) : 1;
    s.x = lerp(s.x, face.center.x, k);
    s.w = lerp(s.w, face.width, k);
    s.time += dt;
    if (!this.rest) {
      if (s.time > 0.7) this.rest = { x: s.x, w: s.w };
      return;
    }
    const near = s.w / this.rest.w - 1;
    const off = (s.x - this.rest.x) / this.rest.w;
    this.forward = near > 0 ? smooth(0.13, 0.34, near) : -smooth(0.11, 0.26, -near);
    this.side = Math.sign(off) * smooth(0.32, 0.85, Math.abs(off));
    // People sink into their chairs. Small changes become the new rest, slowly.
    if (!this.forward && !this.side) {
      const slow = 1 - Math.exp(-dt * 0.12);
      this.rest.x = lerp(this.rest.x, s.x, slow);
      this.rest.w = lerp(this.rest.w, s.w, slow);
    }
  }
  forget() {
    this.rest = null;
    this.seen.time = this.forward = this.side = 0;
  }
}
