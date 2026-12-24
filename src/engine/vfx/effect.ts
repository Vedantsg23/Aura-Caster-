/**
 * The base every technique is built on. Effects are anchored to a live hand, so they follow it
 * while the sign is held. `back` draws behind the person, `front` draws over them.
 */
import { clamp } from '../math';
import type { Palette } from '../types';
import type { Ctx, V2 } from './draw';
import type { Particles } from './particles';

/** Live position of a cast, in canvas pixels. */
export interface Anchor {
  x: number;
  y: number;
  /** Palm size in pixels. */
  s: number;
  wrist: V2;
  index: V2;
  middle: V2;
  /** Root of the middle finger. From the wrist, this is the way a fist points. */
  knuckle: V2;
  /** Middle of each hand in the sign. */
  palms: V2[];
  /** Body box, estimated from the face when it is visible. */
  body: { x: number; top: number; head: number; hasFace: boolean };
}

export interface Stage {
  w: number;
  h: number;
  fx: Particles;
  shake(amount: number): void;
  /** `at` centres drawn impact frames on the hand. */
  impact(kind: ImpactKind, seconds: number, at?: { x: number; y: number; color: string }): void;
  hitstop(seconds: number): void;
  dim(amount: number): void;
  pulse(x: number, y: number, color: string, size: number): void;
}
export type ImpactKind = 'invert' | 'mono' | 'chroma' | 'white' | 'border' | 'ink';

export interface EffectOptions {
  anchor: () => Anchor;
  palette: Palette;
  /** Size multiplier, raised by a Chant Boost. */
  size: number;
  /** Beam direction: 1 fires right, -1 fires left. */
  dir: 1 | -1;
  /** The caster's own skin colour, for effects that draw more of their arm. */
  skin?: string;
}

/** Frame index at animation speed. Drawing "on twos" gives the hand-drawn flicker. */
export const step = (t: number, fps = 14) => Math.floor(t * fps);
/** Time rounded to animation frames, so whole shapes move on twos. */
export const onTwos = (t: number, fps = 14) => Math.floor(t * fps) / fps;

export const INK = '#0A0A0C';
/** The hit itself: a drawn ink frame on the hand, held for a beat. */
export function strike(s: Stage, at: V2, color: string, seconds = 0.1) {
  s.impact('ink', seconds, { x: at.x, y: at.y, color });
  s.hitstop(seconds);
}

export abstract class Effect {
  t = 0;
  dead = false;
  held = false;
  /** Seconds the effect lasts once the hand lets go. */
  protected abstract life: number;
  protected maxHold = 7;
  protected out = 0.35;
  private left = -1;

  constructor(public o: EffectOptions) {}

  protected enter(_s: Stage) {}
  protected tick(_dt: number, _s: Stage) {}
  back(_c: Ctx, _s: Stage) {}
  front(_c: Ctx, _s: Stage) {}

  update(dt: number, s: Stage) {
    if (this.left < 0) {
      this.left = this.life;
      this.enter(s);
    }
    this.t += dt;
    if (!(this.held && this.left <= this.out + 0.15 && this.t < this.maxHold)) this.left -= dt;
    if (this.left <= 0) this.dead = true;
    else this.tick(dt, s);
  }

  /** Overall opacity: quick in, eased out. */
  protected get a() {
    return clamp(this.left / this.out);
  }
  release() {
    this.held = false;
  }
  /** Ends the effect soon, for example when a newer cast replaces it. */
  cut() {
    this.held = false;
    this.left = Math.min(this.left < 0 ? this.out : this.left, this.out);
  }
}
