/** Builds the things there are to break, out of separate stones, beams and roofs. */
import * as T from 'three';
import { seeded } from '../engine/math';
import type { House, Rubble, Stuff } from './rubble';
import { box, frustum, massOf, prism, type Solid } from './solid';

const STONE = ['#8b83a8', '#7a7299', '#9a92b4', '#6e678c'];
const RED = '#d2452f';
const PLANK = '#7a4a3a';
const ROOF = ['#1f5f73', '#2a4f86', '#6b2f6a'];
const LEAF = ['#ff7a3c', '#ff5a4a', '#ffb03c', '#e8456e'];

class Builder {
  house: House;
  private rnd: () => number;

  constructor(private r: Rubble, name: string, private x: number, private z: number, private turn: number, goal = false) {
    this.rnd = seeded(Math.round(x * 31 + z * 17 + 900));
    this.house = { name, blocks: new Set(), volume: 0, at: new T.Vector3(x, 0, z), height: 0, goal, down: false, still: true };
    r.houses.push(this.house);
  }
  put(s: Solid, stuff: Stuff, color: string, x: number, y: number, z: number, turn = 0) {
    const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), this.turn + turn);
    const p = new T.Vector3(x, 0, z).applyAxisAngle(new T.Vector3(0, 1, 0), this.turn);
    const tone = new T.Color(color).multiplyScalar(0.93 + this.rnd() * 0.14);
    this.r.add(s, p.add(new T.Vector3(this.x, y, this.z)), { stuff, color: `#${tone.getHexString()}`, turn: q, house: this.house });
    this.house.volume += massOf(s).volume;
    this.house.height = Math.max(this.house.height, y);
  }
  pick<X>(list: readonly X[]) {
    return list[Math.floor(this.rnd() * list.length)];
  }
}

/** Courses of stone, laid crosswise like a child's blocks, then lit storeys under wide roofs. */
export function tower(r: Rubble, x: number, z: number, o: { courses?: number; storeys?: number; roof?: number; turn?: number; goal?: boolean } = {}) {
  const { courses = 5, storeys = 2, roof = 0, turn = 0, goal = true } = o;
  const b = new Builder(r, 'tower', x, z, turn, goal);
  let y = 0;
  let w = 3.4;
  for (let i = 0; i < courses; i++) {
    const h = 0.78;
    for (const s of [-1, 1]) {
      const long = box(i % 2 ? w : w / 2 - 0.01, h, i % 2 ? w / 2 - 0.01 : w);
      b.put(long, 'stone', b.pick(STONE), i % 2 ? 0 : (s * w) / 4, y + h / 2, i % 2 ? (s * w) / 4 : 0);
    }
    y += h;
    w -= 0.13;
  }
  let size = w - 0.7;
  for (let k = 0; k < storeys; k++) {
    b.put(box(size + 1.1, 0.24, size + 1.1), 'wood', PLANK, 0, y + 0.12, 0);
    y += 0.24;
    const h = 1.5 - k * 0.25;
    b.put(box(size - 0.5, h, size - 0.5), 'lit', '#ffd08a', 0, y + h / 2, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.put(box(0.24, h, 0.24), 'wood', RED, (sx * size) / 2, y + h / 2, (sz * size) / 2);
    y += h;
    const last = k === storeys - 1;
    const e = size + 1.9;
    if (last) {
      b.put(prism(4, e * Math.SQRT1_2, 0, 1.7, Math.PI / 4), 'tile', ROOF[roof % 3], 0, y + 0.85, 0);
      y += 1.7;
    } else {
      b.put(frustum(e, e, 0.62, size - 0.2, size - 0.2), 'tile', ROOF[roof % 3], 0, y + 0.31, 0);
      y += 0.62;
    }
    size -= 0.55;
  }
  return b.house;
}

/** Two posts and two beams across the path. */
export function gate(r: Rubble, x: number, z: number, turn = 0) {
  const b = new Builder(r, 'gate', x, z, turn);
  for (const s of [-1, 1]) {
    b.put(box(0.95, 0.5, 0.95), 'stone', STONE[1], s * 2.5, 0.25, 0);
    b.put(prism(8, 0.36, 0.32, 4), 'wood', RED, s * 2.5, 2.5, 0);
  }
  b.put(box(6.4, 0.42, 0.6), 'wood', RED, 0, 4.71, 0);
  b.put(frustum(6.8, 0.8, 0.4, 7.8, 1), 'tile', '#3a2f4a', 0, 5.12, 0);
  return b.house;
}

export function cottage(r: Rubble, x: number, z: number, turn = 0, roof = 1) {
  const b = new Builder(r, 'cottage', x, z, turn);
  for (const s of [-1, 1]) {
    b.put(box(0.4, 1.9, 3.2), 'wood', '#e9d3b4', s * 1.9, 0.95, 0);
    b.put(box(1.3, 1.9, 0.35), 'wood', '#e9d3b4', s * 1.05, 0.95, 1.42);
  }
  b.put(box(3.4, 1.9, 0.35), 'wood', '#e9d3b4', 0, 0.95, -1.42);
  b.put(box(2.2, 1.5, 1.9), 'lit', '#ffcb7d', 0, 0.75, -0.1);
  b.put(box(4.6, 0.22, 3.7), 'wood', PLANK, 0, 2.01, 0);
  b.put(frustum(5.4, 4.4, 1.5, 3, 0.4), 'tile', ROOF[roof % 3], 0, 2.87, 0);
  return b.house;
}

/** Crates and barrels, for the joy of it. */
export function pile(r: Rubble, x: number, z: number, rows = 3) {
  const b = new Builder(r, 'pile', x, z, 0.3);
  for (let row = 0; row < rows; row++) {
    const n = rows - row;
    for (let i = 0; i < n; i++) {
      const px = (i - (n - 1) / 2) * 1.12;
      if ((i + row) % 3 === 2) b.put(prism(10, 0.46, 0.46, 0.98), 'wood', '#a5623a', px, row + 0.49, 0);
      else b.put(box(0.98, 0.98, 0.98), 'wood', '#c98a4a', px, row + 0.49, 0, 0);
    }
  }
  return b.house;
}

export function tree(r: Rubble, x: number, z: number, scale = 1) {
  const b = new Builder(r, 'tree', x, z, x * 3);
  const s = scale;
  b.put(prism(6, 0.34 * s, 0.24 * s, 2.2 * s), 'wood', '#5b3a48', 0, 1.1 * s, 0);
  const color = b.pick(LEAF);
  let y = 2.2 * s;
  for (const [low, top, h] of [[1.7, 1.25, 1], [1.45, 0.95, 0.95], [1.05, 0.25, 0.95]]) {
    b.put(prism(7, low * s, top * s, h * s, y), 'leaf', color, 0, y + (h * s) / 2, 0);
    y += h * s;
  }
  return b.house;
}

export function wall(r: Rubble, x: number, z: number, length: number, turn = 0) {
  const b = new Builder(r, 'wall', x, z, turn);
  for (let row = 0; row < 2; row++) {
    const w = 1.5;
    const n = Math.floor(length / w);
    for (let i = 0; i < n - row; i++) b.put(box(w - 0.02, 0.7, 0.8), 'stone', b.pick(STONE), (i - (n - 1 - row) / 2) * w, row * 0.7 + 0.35, 0);
  }
  return b.house;
}
