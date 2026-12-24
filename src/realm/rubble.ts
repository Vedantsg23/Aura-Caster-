/** Everything that can be knocked over, thrown or cut: physics bodies, the meshes that follow them, and the buildings they make up. */
import RAPIER from '@dimforge/rapier3d-compat';
import * as T from 'three';
import { massOf, recentre, slice, type Solid, type V3 } from './solid';

export type Stuff = 'stone' | 'wood' | 'tile' | 'lit' | 'leaf' | 'straw';
const DENSITY: Record<Stuff, number> = { stone: 2, wood: 0.8, tile: 1.1, lit: 0.6, leaf: 0.12, straw: 0.4 };

export interface Block {
  rb: RAPIER.RigidBody;
  mesh: T.Mesh;
  solid: Solid;
  stuff: Stuff;
  color: string;
  volume: number;
  radius: number;
  /** Where this piece stood when its building was whole. */
  home: T.Vector3;
  house: House | null;
  /** Loose pieces are swept away first when there are too many. */
  loose: boolean;
  born: number;
  gone: boolean;
}
export interface House {
  name: string;
  blocks: Set<Block>;
  volume: number;
  at: T.Vector3;
  height: number;
  /** It counts toward the goal of the stage. */
  goal: boolean;
  down: boolean;
  /** Untouched buildings stand like rock and cost nothing until something hits them. */
  still: boolean;
}

const MAX_BLOCKS = 380;
const SMALLEST = 0.012;

/** Three flat steps of light, like cel paint. */
const RAMP = (() => {
  const t = new T.DataTexture(new Uint8Array([105, 170, 225, 255]), 4, 1, T.RedFormat);
  t.minFilter = t.magFilter = T.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
export const toon = (o: T.MeshToonMaterialParameters = {}) => new T.MeshToonMaterial({ gradientMap: RAMP, ...o });

/** Flat-shaded geometry with paint baked into its corners. Cut faces show the paler inside. */
export function meshOf(s: Solid, color: string, inside?: string): T.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const skin = new T.Color(color);
  const flesh = new T.Color(inside ?? color);
  if (!inside) flesh.lerp(new T.Color('#fff'), 0.35);
  const ys = s.verts.map((v) => v[1]);
  const lo = Math.min(...ys);
  const span = Math.max(...ys) - lo || 1;
  const a = new T.Vector3();
  const b = new T.Vector3();
  const c = new T.Vector3();
  for (const f of s.faces) {
    for (let i = 1; i < f.loop.length - 1; i++) {
      const tri = [f.loop[0], f.loop[i], f.loop[i + 1]].map((k) => s.verts[k]);
      a.fromArray(tri[0]);
      b.fromArray(tri[1]).sub(a);
      c.fromArray(tri[2]).sub(a);
      b.cross(c).normalize();
      for (const v of tri) {
        pos.push(...v);
        nor.push(b.x, b.y, b.z);
        const shade = f.cut ? 1 : 0.84 + 0.16 * ((v[1] - lo) / span);
        const k = f.cut ? flesh : skin;
        col.push(k.r * shade, k.g * shade, k.b * shade);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

export class Rubble {
  world: RAPIER.World;
  blocks: Block[] = [];
  houses: House[] = [];
  private paint: Record<Stuff, T.Material>;
  private bodies = new Map<number, Block>();
  private age = 0;

  static async load() {
    await RAPIER.init();
  }

  constructor(private scene: T.Object3D) {
    const plain = toon({ vertexColors: true });
    const lit = toon({ vertexColors: true, emissive: '#ff9a3c', emissiveIntensity: 0.75 });
    this.paint = { stone: plain, wood: plain, tile: plain, leaf: plain, straw: plain, lit };
    this.world = new RAPIER.World({ x: 0, y: -14, z: 0 });
    this.world.integrationParameters.numSolverIterations = 8;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(140, 5, 140).setTranslation(0, -5, 0).setFriction(0.9));
  }

  /** A moving solid that pushes things but is not pushed back, for the giant. */
  puppet(s: Solid) {
    const rb = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(s.verts.flat()));
    if (desc) this.world.createCollider(desc, rb);
    return rb;
  }

  add(s: Solid, at: T.Vector3, o: { stuff: Stuff; color: string; turn?: T.Quaternion; house?: House | null; loose?: boolean; home?: T.Vector3 }): Block | null {
    const { volume } = massOf(s);
    if (volume < SMALLEST) return null;
    const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(s.verts.flat()));
    if (!desc) return null;
    const q = o.turn ?? new T.Quaternion();
    const rb = this.world.createRigidBody(
      (o.house?.still ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic()).setTranslation(at.x, at.y, at.z).setRotation(q).setLinearDamping(0.05).setAngularDamping(0.35),
    );
    this.world.createCollider(desc.setDensity(DENSITY[o.stuff]).setFriction(0.85).setRestitution(0.02), rb);
    const mesh = new T.Mesh(meshOf(s, o.color), this.paint[o.stuff]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.copy(at);
    mesh.quaternion.copy(q);
    this.scene.add(mesh);
    const b: Block = {
      rb, mesh, solid: s, stuff: o.stuff, color: o.color, volume, radius: mesh.geometry.boundingSphere!.radius,
      home: (o.home ?? at).clone(), house: o.house ?? null, loose: !!o.loose, born: this.age, gone: false,
    };
    b.house?.blocks.add(b);
    this.blocks.push(b);
    this.bodies.set(rb.handle, b);
    return b;
  }

  remove(b: Block) {
    if (b.gone) return;
    b.gone = true;
    this.bodies.delete(b.rb.handle);
    this.world.removeRigidBody(b.rb);
    b.mesh.removeFromParent();
    b.mesh.geometry.dispose();
    b.house?.blocks.delete(b);
    this.blocks = this.blocks.filter((x) => x !== b);
  }

  clear() {
    for (const b of this.blocks.slice()) this.remove(b);
    this.houses = [];
  }

  /** What a line from the eye runs into. */
  ray(from: T.Vector3, dir: T.Vector3, reach: number) {
    const hit = this.world.castRay(new RAPIER.Ray(from, dir), reach, true);
    return hit ? { distance: hit.timeOfImpact, block: this.bodies.get(hit.collider.parent()?.handle ?? -1) ?? null } : null;
  }

  near(at: T.Vector3, radius: number) {
    return this.blocks.filter((b) => b.mesh.position.distanceTo(at) < radius + b.radius * 0.6);
  }

  /** Throws everything near a point outward, more when it is close. */
  blast(at: T.Vector3, radius: number, speed: number, dir?: T.Vector3) {
    let moved = 0;
    const v = new T.Vector3();
    for (const b of this.near(at, radius)) {
      v.subVectors(b.mesh.position, at);
      const k = 1 - Math.min(1, v.length() / (radius + b.radius)) * 0.75;
      v.normalize();
      if (dir) v.lerp(dir, 0.65).normalize();
      v.y += 0.45;
      this.push(b, v.multiplyScalar(speed * k), 6 * k);
      moved++;
    }
    return moved;
  }

  /** Lets a building fall by its own weight from now on. */
  wake(h: House) {
    if (!h.still) return;
    h.still = false;
    for (const b of h.blocks) b.rb.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  }
  /** Debris that flies into an untouched building brings it to life. */
  private touch() {
    const still = this.houses.filter((h) => h.still);
    if (!still.length) return;
    for (const b of this.blocks) {
      if (b.house?.still || b.rb.isSleeping() || b.volume < 0.05) continue;
      const v = b.rb.linvel();
      if (v.x * v.x + v.y * v.y + v.z * v.z < 9) continue;
      const p = b.mesh.position;
      for (const h of still) {
        if (!h.still || Math.hypot(p.x - h.at.x, p.z - h.at.z) > 5 + b.radius || p.y > h.height + 3) continue;
        for (const q of h.blocks) {
          if (q.mesh.position.distanceTo(p) > (q.radius + b.radius) * 0.8) continue;
          this.wake(h);
          break;
        }
      }
    }
  }

  push(b: Block, v: T.Vector3, spin = 0) {
    if (b.house) this.wake(b.house);
    const old = b.rb.linvel();
    b.rb.setLinvel({ x: old.x * 0.3 + v.x, y: old.y * 0.3 + v.y, z: old.z * 0.3 + v.z }, true);
    if (spin) b.rb.setAngvel({ x: (Math.random() - 0.5) * spin, y: (Math.random() - 0.5) * spin, z: (Math.random() - 0.5) * spin }, true);
  }

  /** Cuts one block along a world plane. The two halves stay where they were. */
  split(b: Block, n: T.Vector3, d: number): { above: Block | null; below: Block | null; seam: T.Vector3[] } | null {
    const p = b.mesh.position;
    const local = n.clone().applyQuaternion(b.mesh.quaternion.clone().invert());
    if (b.house) this.wake(b.house);
    const cut = slice(b.solid, { n: local.toArray() as V3, d: d - n.dot(p) });
    if (!cut) return null;
    const { linvel, angvel } = { linvel: b.rb.linvel(), angvel: b.rb.angvel() };
    const turn = b.mesh.quaternion.clone();
    const half = (s: Solid) => {
      const { solid, shift } = recentre(s);
      const off = new T.Vector3(...shift);
      const piece = this.add(solid, off.clone().applyQuaternion(turn).add(p), { stuff: b.stuff, color: b.color, turn, house: b.house, loose: b.loose, home: b.home.clone().add(off) });
      piece?.rb.setLinvel(linvel, true);
      piece?.rb.setAngvel(angvel, true);
      return { piece, seam: cut.seam.map((q) => new T.Vector3(...q).sub(off)) };
    };
    const above = half(cut.above);
    const below = half(cut.below);
    this.remove(b);
    return { above: above.piece, below: below.piece, seam: below.seam };
  }

  step(dt: number) {
    this.age += dt;
    if (dt <= 0) return;
    const parts = dt > 0.02 ? 2 : 1;
    this.world.timestep = Math.min(1 / 30, dt) / parts;
    for (let i = 0; i < parts; i++) this.world.step();
    this.touch();
    for (const b of this.blocks) {
      if (b.house?.still || b.rb.isSleeping()) continue;
      const t = b.rb.translation();
      b.mesh.position.set(t.x, t.y, t.z);
      const r = b.rb.rotation();
      b.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
    for (const b of this.blocks) if (b.mesh.position.y < -20 || Math.abs(b.mesh.position.x) > 90 || Math.abs(b.mesh.position.z) > 110) this.remove(b);
    if (this.blocks.length > MAX_BLOCKS) {
      const spare = this.blocks.filter((b) => b.loose || b.volume < 0.15).sort((a, b) => a.volume - b.volume || a.born - b.born);
      for (const b of spare.slice(0, this.blocks.length - MAX_BLOCKS)) this.remove(b);
    }
  }

  /** How much of a building has left its place, from 0 to 1. */
  ruin(h: House) {
    let standing = 0;
    for (const b of h.blocks) if (b.mesh.position.distanceTo(b.home) < 1.1) standing += b.volume;
    return 1 - standing / h.volume;
  }
}

export { RAPIER };
