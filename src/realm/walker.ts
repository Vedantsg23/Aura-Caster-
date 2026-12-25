/** The player's feet: walking, turning, jumping and staying inside the valley. No drawing, so it can be tested. */
import { clamp, lerp } from '../engine/math';

export interface Steps {
  /** -1 to 1: back or forward, left or right, turn left or right, look down or up. */
  forward: number;
  side: number;
  turn: number;
  tilt: number;
  run: boolean;
}
export const REST: Steps = { forward: 0, side: 0, turn: 0, tilt: 0, run: false };

export const EYE = 3.5;
/** The flat floor of the valley. Hills begin where it ends. */
export const VALLEY = { x: 0, z: -14, r: 50 };
const PACE = 7.5;
const TURN = 1.9;
/** How far down and up the head goes. */
const [LOW, HIGH] = [-0.75, 1.1];

export class Walker {
  x = 0;
  z = 6.5;
  /** 0 looks along -z. Positive turns right. */
  yaw = 0;
  pitch = 0;
  /** Height of the feet. */
  y = 0;
  /** Metres walked, for the bob of each step. */
  way = 0;
  private vx = 0;
  private vz = 0;
  private vy = 0;

  reset() {
    this.x = this.yaw = this.pitch = this.y = this.vx = this.vz = this.vy = 0;
    this.z = 6.5;
  }
  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
  get airborne() {
    return this.y > 0.02;
  }
  jump() {
    if (this.y === 0) this.vy = 9.5;
  }

  /** Turns the head at once, by angles, as when the view is dragged. */
  look(yaw: number, pitch: number) {
    this.yaw += yaw;
    this.pitch = clamp(this.pitch + pitch, LOW, HIGH);
  }

  /** `free` says how far one can go from a place in a direction before something solid is in the way. */
  update(dt: number, s: Steps, free: (x: number, z: number, dx: number, dz: number, far: number) => number) {
    this.yaw += s.turn * TURN * dt;
    this.pitch = clamp(this.pitch + s.tilt * 0.9 * dt, LOW, HIGH);
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const l = Math.max(1, Math.hypot(s.forward, s.side));
    const pace = (PACE * (s.run ? 1.75 : 1)) / l;
    const k = 1 - Math.exp(-dt * (this.airborne ? 2.5 : 9));
    this.vx = lerp(this.vx, (sin * s.forward + cos * s.side) * pace, k);
    this.vz = lerp(this.vz, (-cos * s.forward + sin * s.side) * pace, k);
    if (this.speed < 0.02) this.vx = this.vz = 0;

    // One axis at a time, so walls are slid along.
    const go = (dx: number, dz: number) => {
      const far = Math.abs(dx + dz);
      if (!far) return 0;
      const left = Math.max(0, free(this.x, this.z, Math.sign(dx), Math.sign(dz), far));
      return Math.sign(dx + dz) * Math.min(far, left);
    };
    const mx = go(this.vx * dt, 0);
    this.x += mx;
    const mz = go(0, this.vz * dt);
    this.z += mz;
    if (!mx) this.vx = 0;
    if (!mz) this.vz = 0;
    const out = Math.hypot(this.x - VALLEY.x, this.z - VALLEY.z);
    if (out > VALLEY.r) {
      this.x = VALLEY.x + ((this.x - VALLEY.x) / out) * VALLEY.r;
      this.z = VALLEY.z + ((this.z - VALLEY.z) / out) * VALLEY.r;
    }
    if (!this.airborne) this.way += Math.hypot(mx, mz);
    this.vy -= 24 * dt;
    this.y += this.vy * dt;
    if (this.y <= 0) this.y = this.vy = 0;
    // Walking on levels the eye again.
    if (!s.tilt && this.speed > 2) this.pitch *= Math.exp(-dt * 1.2);
  }
}

/**
 * Aiming at the border of the screen turns that way, harder the nearer the aim is to the edge. While a technique is
 * held the border is thinner, so that things near it can still be aimed at.
 */
export function edgeTurn(at: { x: number; y: number }, holding = false): Pick<Steps, 'turn' | 'tilt'> {
  const push = (v: number, rim: number) => {
    const off = Math.abs(v - 0.5) - (0.5 - rim);
    return off > 0 ? Math.sign(v - 0.5) * Math.min(1, off / (rim * 0.75)) ** 1.4 : 0;
  };
  return { turn: push(at.x, holding ? 0.1 : 0.18), tilt: -push(at.y, holding ? 0.06 : 0.1) };
}
