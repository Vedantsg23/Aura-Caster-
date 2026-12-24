/** Meshes made of light: orbs, beams, shock rings, lightning, the cut line and the marks left on the ground. */
import * as T from 'three';
import { rand } from '../engine/math';

const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;
const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const BASE = { transparent: true, depthWrite: false } as const;
const glowing = { ...BASE, blending: T.AdditiveBlending } as const;

type U = Record<string, { value: unknown }>;
/** One clock for every shader, so slow motion slows them all. */
export const clock = { value: 0 };

const POSED = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec3 vView; varying vec2 vUv;
void main() {
  vP = position; vUv = uv; vN = normalize(normalMatrix * normal);
  vec4 q = modelViewMatrix * vec4(position, 1.0); vView = normalize(-q.xyz);
  gl_Position = projectionMatrix * q;
}`;
const HEAD = /* glsl */ `uniform float uT; uniform float uFade; uniform vec3 uA; uniform vec3 uB; varying vec3 vP; varying vec3 vN; varying vec3 vView; varying vec2 vUv;`;

const material = (frag: string, a: T.ColorRepresentation, b: T.ColorRepresentation, extra: U = {}, opts: T.ShaderMaterialParameters = {}) =>
  new T.ShaderMaterial({ ...glowing, vertexShader: POSED, fragmentShader: `${HEAD}${NOISE}${frag}`, uniforms: { uT: clock, uFade: { value: 1 }, uA: { value: new T.Color(a) }, uB: { value: new T.Color(b) }, ...extra }, ...opts });
export const fade = (m: T.Object3D, v: number) => m.traverse((o) => {
  const u = ((o as T.Mesh).material as T.ShaderMaterial | undefined)?.uniforms;
  if (u?.uFade) u.uFade.value = v;
});

const SPHERE = new T.IcosahedronGeometry(1, 5);
const TUBE = new T.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
/** Leaves the hand narrow and opens up on its way. */
const FLARE = new T.CylinderGeometry(1, 0.2, 1, 28, 1, true).translate(0, 0.5, 0);
const PLANE = new T.PlaneGeometry(2, 2);

/** A ball of energy: a hot core, a churning shell with streaks around the axis, and a halo. */
export class Orb extends T.Group {
  private shell: T.Mesh;
  private halo: T.Mesh;
  private core: T.Mesh;

  constructor(main: string, accent: string, core = '#ffffff', swirl = 1) {
    super();
    // Painted in flat steps, like a cel: white heart, light band, full colour at the edge.
    this.core = new T.Mesh(SPHERE, material(`uniform vec3 uC; void main(){
      float f = max(0.0, dot(vN, vView)) + (noise(vP * 3.0 + uT * 4.0) - 0.5) * 0.16;
      vec3 c = mix(uA, uB, smoothstep(0.6, 0.63, f)); c = mix(c, uC * 1.5, smoothstep(0.82, 0.85, f));
      gl_FragColor = vec4(c, uFade); ${OUT}}`, main, accent, { uC: { value: new T.Color(core) } }, { blending: T.NormalBlending }));
    this.shell = new T.Mesh(SPHERE, material(`uniform float uSwirl; void main(){
      float f = max(0.0, dot(vN, vView));
      float a = atan(vP.y, vP.x) * 2.0 + uT * 9.0 * uSwirl + length(vP.xy) * 5.0;
      float n = noise(vec3(cos(a) * 2.4, vP.z * 4.0 - uT * 2.0, sin(a) * 2.4));
      float band = smoothstep(0.58, 0.64, n);
      float rim = smoothstep(0.42, 0.3, f) * smoothstep(0.0, 0.1, f);
      gl_FragColor = vec4(mix(uA, mix(uB, vec3(1.0), 0.5), band) * 1.15, max(band * 0.85, rim * 0.7) * uFade); ${OUT}}`, main, accent, { uSwirl: { value: swirl } }, { blending: T.NormalBlending }));
    this.halo = new T.Mesh(PLANE, material(`void main(){ float r = length(vUv * 2.0 - 1.0); float g = pow(max(0.0, 1.0 - r), 2.2); gl_FragColor = vec4(uA, g * uFade * 0.75); ${OUT}}`, main, accent));
    this.core.scale.setScalar(0.8);
    this.halo.scale.setScalar(2.5);
    this.add(this.halo, this.core, this.shell);
    this.renderOrder = 5;
  }
  face(camera: T.Camera) {
    this.halo.quaternion.copy(this.getWorldQuaternion(new T.Quaternion()).invert().multiply(camera.quaternion));
    this.shell.rotation.z += 0.05;
  }
}

/** A beam along +Y, one unit long. Scale it to reach. */
export class Beam extends T.Group {
  constructor(main: string, accent: string, core = '#ffffff', flare = false) {
    super();
    const tube = flare ? FLARE : TUBE;
    // Drawn like ink: a white heart, a band of colour, and tongues of light that race along the outside.
    const flow = (frag: string, tint: string) => material(`uniform float uLen; void main(){
      float f = abs(dot(vN, vView));
      float n = noise(vec3(cos(vUv.x * 6.283) * 2.0, vP.y * uLen * 0.6 - uT * 24.0, sin(vUv.x * 6.283) * 2.0));
      ${frag} gl_FragColor.a *= uFade; ${OUT}}`, main, tint, { uLen: { value: 1 } }, { side: T.DoubleSide, blending: T.NormalBlending });
    const inner = new T.Mesh(tube, flow('gl_FragColor = vec4(mix(uA, uB, step(0.62, n)) * 1.1, 1.0);', accent));
    const heart = new T.Mesh(tube, flow('gl_FragColor = vec4(uB * 1.5, 1.0);', core));
    heart.scale.set(0.3, 1, 0.3);
    heart.renderOrder = 7;
    const outer = new T.Mesh(tube, flow('gl_FragColor = vec4(mix(uA, uB, step(0.6, n)) * 1.1, smoothstep(0.46, 0.52, n) * 0.85 + 0.22);', accent));
    inner.renderOrder = 6;
    inner.scale.set(0.55, 1, 0.55);
    this.add(outer, inner, heart);
    this.renderOrder = 5;
  }
  span(from: T.Vector3, to: T.Vector3, radius: number) {
    const d = to.clone().sub(from);
    const len = Math.max(0.01, d.length());
    this.position.copy(from);
    this.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
    this.scale.set(radius, len, radius);
    for (const m of this.children) ((m as T.Mesh).material as T.ShaderMaterial).uniforms.uLen.value = len;
  }
}
export const UP = new T.Vector3(0, 1, 0);

/** A tornado: a widening tube with bands of wind running around it. */
export const funnel = (main: string, accent: string) => {
  const g = new T.CylinderGeometry(1, 0.22, 1, 36, 14, true).translate(0, 0.5, 0);
  return new T.Mesh(g, material(`void main(){
    float n = noise(vec3(cos(vUv.x * 6.283 + uT * 7.0 - vUv.y * 5.0) * 2.0, vUv.y * 9.0 - uT * 1.4, sin(vUv.x * 6.283 + uT * 7.0 - vUv.y * 5.0) * 2.0));
    float b = smoothstep(0.42, 0.74, n);
    gl_FragColor = vec4(mix(uA, uB, b) * 1.25, b * uFade * smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.75, vUv.y)); ${OUT}}`, main, accent, {}, { side: T.DoubleSide, blending: T.NormalBlending }));
};

/** Shield of hexagons. */
export const hexShield = (main: string, core: string) =>
  new T.Mesh(new T.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, 1.1).rotateX(Math.PI / 2), material(`
    float hex(vec2 p) { p = abs(p); return max(dot(p, vec2(0.5, 0.866)), p.x); }
    void main(){
      vec2 s = vec2(1.0, 1.732); vec2 p = vP.xy * 5.0;
      vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
      vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
      float d = min(hex(h.xy), hex(h.zw));
      float line = smoothstep(0.4, 0.49, d);
      float rim = smoothstep(0.55, 0.9, length(vP.xy));
      float wave = smoothstep(0.12, 0.0, abs(fract(uT * 0.7) * 1.2 - length(vP.xy)));
      gl_FragColor = vec4(mix(uA, uB, line * 0.6 + wave * 0.4), (line * 0.75 + rim * 0.6 + 0.1 + wave * 0.4) * uFade); ${OUT}}`, main, core, {}, { side: T.DoubleSide }));

interface Passing {
  o: T.Object3D;
  age: number;
  life: number;
  step: (k: number, o: T.Object3D) => void;
}

/** Short-lived light: everything here appears, plays once and removes itself. */
export class Flashes {
  private list: Passing[] = [];
  private lamps: { l: T.PointLight; left: number; life: number; power: number }[] = [];
  private marks: T.Mesh[] = [];
  private markMap = scorch();

  constructor(private root: T.Object3D, private camera: T.Camera) {
    // A fixed set of lamps. Adding lights while playing would rebuild every shader.
    for (let i = 0; i < 4; i++) {
      const l = new T.PointLight('#fff', 0, 40, 1.6);
      root.add(l);
      this.lamps.push({ l, left: 0, life: 1, power: 0 });
    }
  }

  private play(o: T.Object3D, life: number, step: Passing['step']) {
    this.root.add(o);
    step(0, o);
    this.list.push({ o, age: 0, life, step });
  }

  lamp(at: T.Vector3, color: string, power: number, life: number) {
    const s = this.lamps.reduce((a, b) => (b.left < a.left ? b : a));
    s.l.position.copy(at);
    s.l.color.set(color);
    s.power = power;
    s.left = s.life = life;
  }

  /** A shell of light racing outward. */
  shock(at: T.Vector3, color: string, radius: number, life = 0.45) {
    const m = new T.Mesh(SPHERE, material(`void main(){ float rim = pow(1.0 - abs(dot(vN, vView)), 2.2); gl_FragColor = vec4(mix(uA, uB, smoothstep(0.75, 0.8, rim)), smoothstep(0.12, 0.5, rim) * uFade * 0.8); ${OUT}}`, color, '#ffffff', {}, { side: T.DoubleSide }));
    m.position.copy(at);
    this.play(m, life, (k) => {
      m.scale.setScalar(Math.max(0.01, radius * (1 - (1 - k) ** 3)));
      fade(m, (1 - k) ** 1.5);
    });
  }

  /** A ring along the ground, or facing the way `normal` points. */
  ring(at: T.Vector3, color: string, radius: number, life = 0.6, normal = UP, width = 0.22) {
    const m = new T.Mesh(PLANE, material(`uniform float uW; void main(){ float r = length(vUv * 2.0 - 1.0); float a = smoothstep(1.0 - uW, 1.0 - uW * 0.25, r) * smoothstep(1.0, 0.985, r); gl_FragColor = vec4(mix(uA, uB, a * a) * 1.5, a * uFade); ${OUT}}`, color, '#ffffff', { uW: { value: width } }, { side: T.DoubleSide }));
    m.position.copy(at);
    if (normal === UP) m.position.y = Math.max(0.12, at.y);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), normal);
    this.play(m, life, (k) => {
      m.scale.setScalar(Math.max(0.01, radius * (1 - (1 - k) ** 3)));
      fade(m, 1 - k);
    });
  }

  /** A painted explosion: a lumpy ball in flat colours that swells, breaks into holes and is gone. */
  boom(at: T.Vector3, color: string, radius: number, life = 0.5) {
    const seed = rand(0, 50);
    const m = new T.Mesh(SPHERE, new T.ShaderMaterial({
      ...BASE, side: T.DoubleSide,
      uniforms: { uK: { value: 0 }, uSeed: { value: seed }, uA: { value: new T.Color(color) } },
      vertexShader: `${NOISE} uniform float uK; uniform float uSeed; varying float vN2; varying vec3 vP; varying vec3 vN; varying vec3 vView;
        void main(){ float n = noise(position * 2.1 + uSeed); vP = position; vN2 = n; vec3 p = position * (0.62 + 0.62 * n);
          vN = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(p, 1.0); vView = normalize(-q.xyz); gl_Position = projectionMatrix * q; }`,
      fragmentShader: `${NOISE} uniform float uK; uniform float uSeed; uniform vec3 uA; varying float vN2; varying vec3 vP; varying vec3 vN; varying vec3 vView;
        void main(){ float n = noise(vP * 3.4 + uSeed + uK * 1.5) * 0.7 + noise(vP * 8.0 - uSeed) * 0.3;
          if (n < smoothstep(0.25, 1.0, uK) * 0.95) discard;
          float heat = abs(dot(vN, vView)) * 0.7 + vN2 * 0.6 - uK * 1.5 + 0.25;
          vec3 c = mix(uA * 0.32, uA, step(0.12, heat)); c = mix(c, mix(uA, vec3(1.0), 0.6), step(0.5, heat)); c = mix(c, vec3(1.5), step(0.8, heat));
          gl_FragColor = vec4(c, 0.96); ${OUT} }`,
    }));
    m.position.copy(at);
    m.rotation.set(rand(0, 6), rand(0, 6), 0);
    m.renderOrder = 5;
    this.play(m, life, (k) => {
      (m.material as T.ShaderMaterial).uniforms.uK.value = k;
      m.scale.setScalar(Math.max(0.01, radius * (0.35 + 0.75 * (1 - (1 - k) ** 4))));
      m.position.y += 0.012 * radius * k;
    });
  }

  /** The white-hot star at the heart of a hit. */
  star(at: T.Vector3, color: string, size: number, life = 0.22, points = 6) {
    const turn = rand(0, 6);
    const m = new T.Mesh(PLANE, material(`uniform float uN; void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
      float spike = pow(abs(cos(a * uN * 0.5)), 14.0) * 0.85 + pow(abs(sin(a * uN * 0.5 + 0.6)), 20.0) * 0.5;
      float s = smoothstep(0.1 + spike, 0.0, r); gl_FragColor = vec4(mix(uA, uB, s) * (1.0 + s * 2.0), s * uFade); ${OUT}}`, color, '#ffffff', { uN: { value: points } }, { depthTest: false }));
    m.position.copy(at);
    m.renderOrder = 8;
    this.play(m, life, (k) => {
      m.quaternion.copy(this.camera.quaternion);
      m.rotateZ(turn + k * 0.4);
      m.scale.setScalar(size * (0.6 + 0.8 * Math.sqrt(k)));
      fade(m, (1 - k) ** 1.4);
    });
  }

  /** Lightning as a jagged ribbon that faces the camera. It is redrawn a few times while it lives. */
  bolt(from: T.Vector3, to: T.Vector3, color: string, width = 0.16, life = 0.22, jag = 0.16) {
    const n = Math.max(6, Math.min(26, Math.round(from.distanceTo(to) * 1.3)));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array((n + 1) * 6), 3));
    const idx: number[] = [];
    for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ ...glowing, side: T.DoubleSide, color: new T.Color(color).lerp(new T.Color('#fff'), 0.45).multiplyScalar(2) }));
    m.frustumCulled = false;
    m.renderOrder = 6;
    const a = from.clone();
    const b = to.clone();
    const span = a.distanceTo(b);
    let drawn = -1;
    this.play(m, life, (k) => {
      (m.material as T.MeshBasicMaterial).opacity = 1 - k * k;
      const step = Math.floor(k * 4);
      if (step === drawn) return;
      drawn = step;
      const pos = g.getAttribute('position') as T.BufferAttribute;
      const along = b.clone().sub(a).normalize();
      const side = new T.Vector3();
      const p = new T.Vector3();
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const wild = Math.sin(t * Math.PI) * span * jag * 0.35;
        p.lerpVectors(a, b, t).add(new T.Vector3(rand(-wild, wild), rand(-wild, wild), rand(-wild, wild)));
        const eye = this.camera.position.clone().sub(p);
        // Thin up close, so a spark by the hand does not fill the picture.
        const near = Math.min(1, eye.length() / 9);
        side.crossVectors(along, eye).normalize().multiplyScalar(width * near * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.15) * Math.PI)));
        pos.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z);
        pos.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      }
      pos.needsUpdate = true;
    });
  }

  /** The seam of a fresh cut, glowing on the piece it belongs to until it cools. */
  seam(points: T.Vector3[], parent: T.Object3D, color: string, life = 1.3) {
    if (points.length < 3) return;
    const g = new T.BufferGeometry().setFromPoints(points);
    g.setIndex(points.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ ...glowing, side: T.DoubleSide, color: new T.Color(color).multiplyScalar(2.2), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.play(m, life, (k) => void ((m.material as T.MeshBasicMaterial).opacity = (1 - k) ** 2));
    parent.add(m);
  }

  /** A blade of light through the air between two rays from the eye. */
  blade(corners: [T.Vector3, T.Vector3, T.Vector3, T.Vector3], color: string, life = 0.5) {
    const g = new T.BufferGeometry().setFromPoints(corners);
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(12), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new T.Mesh(g, material(`uniform float uK; void main(){ float sweep = smoothstep(uK * 2.2, uK * 2.2 - 0.35, vUv.x); float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
      gl_FragColor = vec4(mix(uA, uB, 0.5) * 1.6, sweep * ends * 0.5 * uFade); ${OUT}}`, color, '#ffffff', { uK: { value: 0 } }, { side: T.DoubleSide }));
    m.frustumCulled = false;
    this.play(m, life, (k) => {
      (m.material as T.ShaderMaterial).uniforms.uK.value = k;
      fade(m, (1 - k) ** 1.5);
    });
  }

  /** Any mesh that should move for a moment and go. */
  pass(o: T.Object3D, life: number, step: Passing['step']) {
    this.play(o, life, step);
  }

  /** Burnt ground. The oldest mark goes first. */
  mark(at: T.Vector3, radius: number, color = '#120a18') {
    const m = this.marks.length < 18 ? new T.Mesh(PLANE, new T.MeshBasicMaterial({ ...BASE, map: this.markMap, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })) : this.marks.shift()!;
    (m.material as T.MeshBasicMaterial).color.set(color);
    m.rotation.set(-Math.PI / 2, 0, rand(0, 6));
    m.position.set(at.x, 0.03 + this.marks.length * 0.001, at.z);
    m.scale.setScalar(radius);
    m.renderOrder = 1;
    this.root.add(m);
    this.marks.push(m);
  }

  update(dt: number) {
    for (const s of this.lamps) {
      s.left = Math.max(0, s.left - dt);
      s.l.intensity = s.power * (s.left / s.life) ** 2;
    }
    this.list = this.list.filter((e) => {
      e.age += dt;
      if (e.age < e.life) {
        e.step(e.age / e.life, e.o);
        return true;
      }
      discard(e.o);
      return false;
    });
  }
  clear() {
    for (const e of this.list) discard(e.o);
    this.list = [];
    for (const m of this.marks) m.removeFromParent();
    this.marks = [];
    for (const s of this.lamps) s.left = s.l.intensity = 0;
  }
}

const SHARED = new Set<T.BufferGeometry>([SPHERE, TUBE, PLANE]);
/** Takes an object off the stage and frees what only it used. */
export function discard(o: T.Object3D) {
  o.removeFromParent();
  o.traverse((x) => {
    const m = x as T.Mesh;
    if (m.geometry && !SHARED.has(m.geometry)) m.geometry.dispose();
    const mat = m.material as T.Material | undefined;
    if (mat instanceof T.ShaderMaterial || mat instanceof T.MeshBasicMaterial) mat.dispose();
  });
}

function scorch() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.translate(128, 128);
  const r = g.createRadialGradient(0, 0, 10, 0, 0, 120);
  r.addColorStop(0, 'rgba(255,255,255,.85)');
  r.addColorStop(0.55, 'rgba(255,255,255,.5)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(-128, -128, 256, 256);
  g.strokeStyle = '#fff';
  for (let i = 0; i < 13; i++) {
    let a = (i / 13) * 6.28 + rand(-0.2, 0.2);
    g.lineWidth = rand(1.5, 4);
    g.beginPath();
    g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
    for (let q = 34; q < rand(80, 124); q += 18) {
      a += rand(-0.16, 0.16);
      g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    g.stroke();
  }
  return new T.CanvasTexture(c);
}
