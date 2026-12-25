/**
 * The player's own hands in the realm: solid gloves with every joint where the camera sees it. They stand in a
 * small scene of their own, drawn over the world, so they never sink into a wall.
 */
import * as T from 'three';
import { clamp, easeOutBack, lerp } from '../engine/math';
import { toon } from './rubble';

/** One hand ready to draw: joints on screen (0 to 1), depth in screen heights, smaller is nearer. */
export interface GloveView {
  id: number;
  joints: { x: number; y: number; z: number }[];
  /** 0 to 1: how far the sign it holds has charged. */
  charge: number;
}

const DEPTH = 3;
const FOV = 34;
const TALL = 2 * DEPTH * Math.tan((FOV * Math.PI) / 360);
const INK = '#0c0716';

/** Every bone as from, to and its thickness at both ends, in palm lengths. */
const BONES: [number, number, number, number][] = [
  [1, 2, 0.17, 0.15], [2, 3, 0.15, 0.125], [3, 4, 0.125, 0.105],
  [5, 6, 0.135, 0.12], [6, 7, 0.12, 0.107], [7, 8, 0.107, 0.09],
  [9, 10, 0.14, 0.125], [10, 11, 0.125, 0.11], [11, 12, 0.11, 0.093],
  [13, 14, 0.135, 0.12], [14, 15, 0.12, 0.105], [15, 16, 0.105, 0.088],
  [17, 18, 0.12, 0.105], [18, 19, 0.105, 0.093], [19, 20, 0.093, 0.08],
  // The rim of the palm.
  [0, 1, 0.2, 0.18], [1, 5, 0.17, 0.14], [5, 9, 0.14, 0.145], [9, 13, 0.145, 0.14], [13, 17, 0.14, 0.13], [17, 0, 0.14, 0.2],
  [0, 5, 0.17, 0.14], [0, 9, 0.18, 0.145], [0, 13, 0.18, 0.14],
];
/** The last joint of each finger is bare, so its bend is easy to read. */
const TIPS = new Set([2, 5, 8, 11, 14]);
const PALM = [0, 1, 5, 9, 13, 17];
const LINE = 0.032;

const ROUND = new T.SphereGeometry(1, 16, 12);
/** Runs from y 0 to 1. The bottom has radius 1, and the shader narrows the top. */
const limb = () => {
  const g = new T.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0);
  g.setAttribute('taper', new T.InstancedBufferAttribute(new Float32Array(BONES.length), 1));
  return g;
};
/** Narrows a limb toward its end by its own `taper`. */
const tapered = <M extends T.Material>(m: M): M => {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float taper;').replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.xz *= mix(1.0, taper, position.y);');
  };
  return m;
};

class Glove {
  readonly g = new T.Group();
  private limbs: T.InstancedMesh;
  private limbInk: T.InstancedMesh;
  private balls: T.InstancedMesh;
  private ballInk: T.InstancedMesh;
  private slab: T.Mesh;
  private cuff = new T.Group();
  private rune: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private p = Array.from({ length: 21 }, () => new T.Vector3());
  /** 0 to 1 as it comes in, back to 0 as it leaves. */
  life = 0;
  leaving = false;
  private size = 0.4;

  constructor() {
    const cloth = toon({ color: '#ffffff' });
    const ink = new T.MeshBasicMaterial({ color: INK, side: T.BackSide });
    const n = BONES.length;
    this.limbs = new T.InstancedMesh(limb(), tapered(cloth.clone()), n);
    this.limbInk = new T.InstancedMesh(limb(), tapered(ink.clone()), n);
    this.balls = new T.InstancedMesh(ROUND, cloth, n * 2);
    this.ballInk = new T.InstancedMesh(ROUND, ink, n * 2);
    const [main, bare] = [new T.Color('#6a50c8'), new T.Color('#f2c39b')];
    BONES.forEach(([, , a, b], i) => {
      for (const [m, more] of [[this.limbs, 0], [this.limbInk, LINE]] as const) (m.geometry.getAttribute('taper') as T.InstancedBufferAttribute).setX(i, (b + more) / (a + more));
      const c = TIPS.has(i) ? bare : main;
      this.limbs.setColorAt(i, c);
      this.balls.setColorAt(i * 2, TIPS.has(i) ? main : c);
      this.balls.setColorAt(i * 2 + 1, c);
    });
    const flat = new T.BufferGeometry();
    flat.setAttribute('position', new T.BufferAttribute(new Float32Array(PALM.length * 2 * 3), 3));
    const idx: number[] = [];
    for (let i = 1; i < PALM.length - 1; i++) idx.push(0, i, i + 1, 6, 6 + i + 1, 6 + i);
    flat.setIndex(idx);
    this.slab = new T.Mesh(flat, toon({ color: '#6a50c8', side: T.DoubleSide }));

    const gold = toon({ color: '#ffcf5a' });
    const sleeve = toon({ color: '#33245f' });
    const add = (r1: number, r2: number, h: number, y: number, m: T.Material) => {
      const o = new T.Mesh(new T.CylinderGeometry(r1, r2, h, 18), m);
      const line = new T.Mesh(new T.CylinderGeometry(r1 + LINE, r2 + LINE, h + LINE * 1.6, 18), ink);
      o.position.y = line.position.y = y;
      this.cuff.add(o, line);
    };
    // It points from the wrist down the arm. A forearm is wider than it is thick.
    add(0.33, 0.3, 0.16, -0.12, gold);
    add(0.43, 0.34, 0.5, -0.45, toon({ color: '#6a50c8' }));
    add(0.45, 0.45, 0.1, -0.72, gold);
    add(0.4, 0.86, 9, -5.2, sleeve);
    this.cuff.children.forEach((c) => (c.scale.z = 0.8));

    const gem = new T.BufferGeometry();
    gem.setAttribute('position', new T.Float32BufferAttribute([0, 0.26, 0, 0.15, 0, 0, 0, -0.26, 0, -0.15, 0, 0], 3));
    gem.setIndex([0, 1, 2, 0, 2, 3]);
    this.rune = new T.Mesh(gem, new T.MeshBasicMaterial({ side: T.DoubleSide }));
    this.g.add(this.limbs, this.limbInk, this.balls, this.ballInk, this.slab, this.cuff, this.rune);
    this.g.traverse((o) => (o.frustumCulled = false));
  }

  private place(m: T.InstancedMesh, i: number, at: T.Vector3, turn: T.Quaternion, x: number, y: number) {
    m.setMatrixAt(i, M.compose(at, turn, S.set(x, y, x)));
  }

  pose(v: GloveView, aspect: number, dt: number, kick: number, color: T.Color, glow: number) {
    this.life = clamp(this.life + (this.leaving ? -dt / 0.16 : dt / 0.2));
    const rise = (1 - easeOutBack(this.life)) * 0.55;
    const { p } = this;
    v.joints.forEach((j, i) => {
      // Nearer joints are pushed outward so that every one of them still sits exactly where it should on screen.
      const z = -DEPTH - j.z * TALL * 0.9 + kick * 0.35;
      const k = -z / DEPTH;
      p[i].set((j.x - 0.5) * TALL * aspect * k, (0.5 - j.y - rise + kick * 0.05) * TALL * k, z);
    });
    this.size = Math.max(0.05, p[0].distanceTo(p[9]) * 0.55 + p[5].distanceTo(p[17]) * 0.62);
    const s = this.size;

    BONES.forEach(([a, b, ra, rb], i) => {
      D.subVectors(p[b], p[a]);
      const l = D.length() || 1e-4;
      Q.setFromUnitVectors(UP, D.divideScalar(l));
      this.place(this.limbs, i, p[a], Q, ra * s, l);
      this.place(this.limbInk, i, p[a], Q, (ra + LINE) * s, l);
      for (const [n, at, r] of [[0, p[a], ra], [1, p[b], rb]] as const) {
        this.place(this.balls, i * 2 + n, at, Q, r * s, r * s);
        this.place(this.ballInk, i * 2 + n, at, Q, (r + LINE) * s, (r + LINE) * s);
      }
    });
    for (const m of [this.limbs, this.limbInk, this.balls, this.ballInk]) m.instanceMatrix.needsUpdate = true;

    // Which way the back of the hand faces, whichever hand it is.
    N.crossVectors(D.subVectors(p[5], p[0]), E.subVectors(p[17], p[0])).normalize();
    if (N.lengthSq() < 0.5) N.set(0, 0, 1);
    const pos = this.slab.geometry.getAttribute('position') as T.BufferAttribute;
    PALM.forEach((j, i) => {
      for (const side of [0, 1]) {
        D.copy(p[j]).addScaledVector(N, (side ? -1 : 1) * 0.125 * s);
        pos.setXYZ(i + side * 6, D.x, D.y, D.z);
      }
    });
    pos.needsUpdate = true;
    this.slab.geometry.computeVertexNormals();

    // The arm carries on from the palm, but hangs more and more toward the player.
    D.subVectors(p[0], p[9]).normalize().add(E.set(0, -0.55, 0.12)).normalize();
    this.cuff.position.copy(p[0]).addScaledVector(D, 0.03 * s);
    Q.setFromUnitVectors(UP, D.negate());
    this.cuff.quaternion.copy(Q);
    this.cuff.scale.setScalar(s);

    // The mark lights up as a sign takes hold.
    const front = N.z < 0 ? -1 : 1;
    D.copy(p[0]).add(p[5]).add(p[9]).add(p[13]).add(p[17]).divideScalar(5);
    this.rune.position.copy(D).addScaledVector(N, front * 0.18 * s);
    E.subVectors(p[9], p[0]).normalize();
    N.multiplyScalar(front);
    this.rune.quaternion.setFromRotationMatrix(M.makeBasis(D.crossVectors(E, N).normalize(), E.crossVectors(N, D).normalize(), N));
    const lit = Math.max(v.charge, glow);
    this.rune.scale.setScalar(s * (0.85 + lit * 0.5));
    this.rune.material.color.set('#ffe9b0').lerp(color, Math.min(1, lit * 1.5)).multiplyScalar(0.9 + lit * 1.6);
  }

  dispose() {
    this.g.removeFromParent();
    this.g.traverse((o) => {
      const m = o as T.Mesh;
      if (m.geometry && m.geometry !== ROUND) m.geometry.dispose();
      if (o instanceof T.InstancedMesh) o.dispose();
      (m.material as T.Material | undefined)?.dispose();
    });
  }
}

const UP = new T.Vector3(0, 1, 0);
const D = new T.Vector3();
const E = new T.Vector3();
const N = new T.Vector3();
const S = new T.Vector3();
const Q = new T.Quaternion();
const M = new T.Matrix4();

export class Gloves {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(FOV, 16 / 9, 0.05, 30);
  private worn = new Map<number, { glove: Glove; view: GloveView }>();
  private lamp = new T.PointLight('#fff', 0, 6, 1.4);
  private hemi = new T.HemisphereLight('#ffe2d0', '#5a4a9a', 1.7);
  private sun = new T.DirectionalLight('#ffe0b8', 2.2);
  private kick = 0;
  private kickSpeed = 0;
  private glow = 0;
  private color = new T.Color('#ffffff');

  constructor() {
    this.sun.position.set(-2.4, 3.4, 3);
    this.scene.add(this.hemi, this.sun, this.lamp);
  }

  /** The hands jolt when something leaves them. */
  punch(amount: number) {
    this.kickSpeed += amount * 9;
  }

  /** `held` is the colour of what the hands hold, or null. */
  update(real: number, views: GloveView[], held: string | null, dim: number) {
    const dt = Math.min(real, 0.05);
    this.kickSpeed += (-this.kick * 260 - this.kickSpeed * 17) * dt;
    this.kick = clamp(this.kick + this.kickSpeed * dt, -0.6, 0.6);
    this.glow = lerp(this.glow, held ? 1 : 0, 1 - Math.exp(-dt * (held ? 16 : 7)));
    if (held) this.color.set(held);
    for (const v of views) {
      let w = this.worn.get(v.id);
      if (!w) {
        w = { glove: new Glove(), view: v };
        this.scene.add(w.glove.g);
        this.worn.set(v.id, w);
      }
      w.view = v;
      w.glove.leaving = false;
    }
    let lit: T.Vector3 | null = null;
    for (const [id, w] of this.worn) {
      if (!views.some((v) => v.id === id)) w.glove.leaving = true;
      w.glove.pose(w.view, this.camera.aspect, dt, this.kick, this.color, this.glow);
      const c = w.view.joints[9];
      lit ??= new T.Vector3((c.x - 0.5) * TALL * this.camera.aspect, (0.5 - c.y) * TALL + 0.35, -DEPTH + 0.55);
      if (w.glove.leaving && w.glove.life <= 0) {
        w.glove.dispose();
        this.worn.delete(id);
      }
    }
    if (lit) this.lamp.position.copy(lit);
    this.lamp.color.copy(this.color);
    this.lamp.intensity = this.glow * 5;
    this.hemi.intensity = 1.7 * lerp(0.6, 1, dim);
    this.sun.intensity = 2.2 * lerp(0.4, 1, dim);
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
  dispose() {
    for (const w of this.worn.values()) w.glove.dispose();
    this.worn.clear();
  }
}
