/** Particles for the realm. Quads are stretched along their flight, so fast sparks read as streaks. */
import * as T from 'three';
import { rand } from '../engine/math';

const VERT = /* glsl */ `
attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iData; attribute vec3 iColor;
varying vec2 vUv; varying vec3 vColor; varying float vAlpha; varying float vShape;
void main() {
  vec4 p = modelViewMatrix * vec4(iPos, 1.0);
  vec2 v = (modelViewMatrix * vec4(iVel, 0.0)).xy;
  float speed = length(v);
  vec2 along = speed > 0.01 ? v / speed : vec2(0.0, 1.0);
  vec2 across = vec2(-along.y, along.x);
  float size = iData.x;
  p.xy += along * position.y * (size + speed * iData.z) + across * position.x * size;
  gl_Position = projectionMatrix * p;
  vUv = position.xy * 2.0; vColor = iColor; vAlpha = iData.y; vShape = iData.w;
}`;
const FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vColor; varying float vAlpha; varying float vShape;
void main() {
  float r = length(vUv);
  float a;
  vec3 c = vColor;
  if (vShape < 0.5) { a = pow(max(0.0, 1.0 - r), 1.8); c += pow(max(0.0, 1.0 - r * 1.6), 2.0); }
  else if (vShape < 1.5) { a = smoothstep(1.0, 0.35, r) * 0.55; c *= 0.82 + 0.25 * vUv.y; }
  else { a = step(abs(vUv.x) + abs(vUv.y) * 0.75, 0.8); }
  gl_FragColor = vec4(c, a * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

interface Mote {
  p: T.Vector3;
  v: T.Vector3;
  color: T.Color;
  size: number;
  grow: number;
  life: number;
  age: number;
  gravity: number;
  drag: number;
  stretch: number;
  shape: number;
  /** Pulled toward this point, for energy gathering in the hand. */
  to: (() => T.Vector3) | null;
}
export type Shape = 'glow' | 'dust' | 'chip';
const SHAPES: Shape[] = ['glow', 'dust', 'chip'];

export interface Burst {
  count: number;
  color: T.ColorRepresentation[];
  speed: number;
  size: number;
  life: number;
  shape?: Shape;
  gravity?: number;
  drag?: number;
  stretch?: number;
  grow?: number;
  /** Favoured direction, and how strongly. */
  dir?: T.Vector3;
  aim?: number;
  spread?: number;
}

class Pool {
  readonly mesh: T.Mesh;
  private live: Mote[] = [];
  private idle: Mote[] = [];
  private at: Record<'iPos' | 'iVel' | 'iData' | 'iColor', T.InstancedBufferAttribute>;
  private geo = new T.InstancedBufferGeometry();

  constructor(private max: number, additive: boolean) {
    const quad = new T.PlaneGeometry(1, 1);
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.getAttribute('position'));
    const make = (n: number) => new T.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;
    this.at = { iPos: make(3), iVel: make(3), iData: make(4), iColor: make(3) };
    for (const [k, a] of Object.entries(this.at)) this.geo.setAttribute(k, a);
    this.geo.instanceCount = 0;
    this.mesh = new T.Mesh(this.geo, new T.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: T.DoubleSide,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 6 : 4;
  }

  add(): Mote | null {
    if (this.live.length >= this.max) return null;
    const m = this.idle.pop() ?? { p: new T.Vector3(), v: new T.Vector3(), color: new T.Color(), size: 0, grow: 0, life: 1, age: 0, gravity: 0, drag: 0, stretch: 0, shape: 0, to: null };
    m.age = 0;
    m.to = null;
    this.live.push(m);
    return m;
  }

  update(dt: number) {
    const { iPos, iVel, iData, iColor } = this.at;
    let n = 0;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const m = this.live[i];
      m.age += dt;
      if (m.age >= m.life) {
        this.idle.push(m);
        this.live[i] = this.live[this.live.length - 1];
        this.live.pop();
        continue;
      }
      const k = m.age / m.life;
      if (m.to) {
        // Falls inward faster and faster while it circles.
        const goal = m.to();
        m.v.subVectors(goal, m.p).multiplyScalar(1.5 + 9 * k * k);
      }
      m.v.y -= m.gravity * dt;
      m.v.multiplyScalar(Math.exp(-m.drag * dt));
      m.p.addScaledVector(m.v, dt);
      if (m.p.y < 0.05 && m.v.y < 0 && !m.to) {
        m.p.y = 0.05;
        m.v.y *= -0.35;
        m.v.x *= 0.6;
        m.v.z *= 0.6;
      }
      m.p.toArray(iPos.array, n * 3);
      m.v.toArray(iVel.array, n * 3);
      m.color.toArray(iColor.array, n * 3);
      iData.array[n * 4] = m.size * (1 + m.grow * k);
      iData.array[n * 4 + 1] = m.shape === 1 ? Math.min(1, k * 8) * (1 - k) : m.to ? Math.min(1, k * 5) : 1 - k * k;
      iData.array[n * 4 + 2] = m.stretch;
      iData.array[n * 4 + 3] = m.shape;
      n++;
    }
    this.geo.instanceCount = n;
    for (const a of [iPos, iVel, iData, iColor]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
  clear() {
    this.idle.push(...this.live);
    this.live = [];
  }
}

export class Sparks {
  private light: Pool;
  private solid: Pool;
  /** Lowered on slow machines. */
  amount = 1;

  constructor(scene: T.Object3D) {
    this.light = new Pool(2600, true);
    this.solid = new Pool(900, false);
    scene.add(this.light.mesh, this.solid.mesh);
  }

  burst(at: T.Vector3, b: Burst) {
    const shape = b.shape ?? 'glow';
    const pool = shape === 'glow' ? this.light : this.solid;
    for (let i = Math.ceil(b.count * this.amount); i > 0; i--) {
      const m = pool.add();
      if (!m) return;
      const spread = b.spread ?? 0.2;
      m.p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread).add(at);
      m.v.randomDirection();
      if (b.dir) m.v.lerp(b.dir, b.aim ?? 0.7).normalize();
      m.v.multiplyScalar(b.speed * (0.25 + Math.random() * 0.95));
      m.color.set(b.color[Math.floor(Math.random() * b.color.length)]);
      m.size = b.size * rand(0.5, 1.3);
      m.grow = b.grow ?? (shape === 'dust' ? 1.6 : -0.6);
      m.life = b.life * rand(0.6, 1.2);
      m.gravity = b.gravity ?? (shape === 'dust' ? -0.4 : 6);
      m.drag = b.drag ?? (shape === 'dust' ? 2.4 : 1.4);
      m.stretch = b.stretch ?? (shape === 'glow' ? 0.045 : 0);
      m.shape = SHAPES.indexOf(shape);
    }
  }

  /** Energy pulled in from all around toward a moving point. */
  gather(to: () => T.Vector3, color: T.ColorRepresentation[], radius: number, count: number, size: number) {
    const c = to();
    for (let i = Math.ceil(count * this.amount); i > 0; i--) {
      const m = this.light.add();
      if (!m) return;
      m.p.randomDirection().multiplyScalar(radius * rand(0.7, 1.3)).add(c);
      m.v.set(0, 0, 0);
      m.color.set(color[Math.floor(Math.random() * color.length)]);
      m.size = size * rand(0.5, 1.2);
      m.grow = 0;
      m.life = rand(0.28, 0.5);
      m.gravity = m.drag = 0;
      m.stretch = 0.05;
      m.shape = 0;
      m.to = to;
    }
  }

  update(dt: number) {
    this.light.update(dt);
    this.solid.update(dt);
  }
  clear() {
    this.light.clear();
    this.solid.clear();
  }
}
