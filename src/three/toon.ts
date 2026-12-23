/** Geometry and material helpers for the hand-built anime figures. */
import * as THREE from 'three';

let ramp: THREE.DataTexture | null = null;
/** Three hard light steps: shadow, base, lit. */
function toonRamp() {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([105, 175, 255, 255]), 4, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
}

export const toon = (color: string, opts: Partial<THREE.MeshToonMaterialParameters> = {}) =>
  new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...opts });

const outlineMaterials = new Map<number, THREE.ShaderMaterial>();
function outlineMaterial(width: number) {
  let m = outlineMaterials.get(width);
  if (!m) {
    m = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { w: { value: width } },
      vertexShader: 'uniform float w; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normalize(normal) * w, 1.0); }',
      fragmentShader: 'void main(){ gl_FragColor = vec4(0.03, 0.025, 0.045, 1.0); }',
    });
    outlineMaterials.set(width, m);
  }
  return m;
}

/** A mesh with an ink outline, made from a slightly inflated back-facing copy. */
export function inked(geo: THREE.BufferGeometry, mat: THREE.Material, width = 0.016): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat));
  if (width > 0) g.add(new THREE.Mesh(geo, outlineMaterial(width)));
  return g;
}

export type P3 = [number, number, number];
export const v3 = (p: P3) => new THREE.Vector3(...p);

/**
 * Sweeps an elliptical section along a smooth path. `radii` is sampled along the path.
 * `flat` squashes the section toward `face`, which turns a tube into a ribbon-like hair lock.
 */
export function sweep(
  path: THREE.Vector3[], radii: number[],
  o: { flat?: number; face?: (p: THREE.Vector3) => THREE.Vector3; segs?: number; sides?: number } = {},
): THREE.BufferGeometry {
  const segs = o.segs ?? 14;
  const sides = o.sides ?? 10;
  const flat = o.flat ?? 1;
  const curve = path.length > 2 ? new THREE.CatmullRomCurve3(path, false, 'centripetal') : new THREE.LineCurve3(path[0], path[1]);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const at = (u: number) => {
    const x = u * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(x));
    return radii[i] + (radii[i + 1] - radii[i]) * (x - i);
  };
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const p = curve.getPoint(u);
    const t = curve.getTangent(u).normalize();
    const n = (o.face ? o.face(p) : Math.abs(t.z) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1)).clone();
    n.addScaledVector(t, -n.dot(t)).normalize();
    const b = new THREE.Vector3().crossVectors(t, n);
    const r = Math.max(0.0008, at(u));
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const q = p.clone().addScaledVector(b, Math.cos(a) * r).addScaledVector(n, Math.sin(a) * r * flat);
      pos.push(q.x, q.y, q.z);
      uv.push(k / sides, u);
    }
  }
  const row = sides + 1;
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * row + k;
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The seam vertices are duplicated for UVs, so average their normals or the outline splits.
  const nn = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= segs; i++) {
    const a = i * row;
    const b = a + sides;
    const m = new THREE.Vector3(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize();
    nn.setXYZ(a, m.x, m.y, m.z);
    nn.setXYZ(b, m.x, m.y, m.z);
  }
  return g;
}

/** Cloth strip whose vertices are re-posed every frame. */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  constructor(
    private n: number, private width: number, private taper: number, color: string,
    private shape: (u: number, t: number) => P3, private side: P3 = [0, 1, 0],
  ) {
    const g = new THREE.PlaneGeometry(1, 1, n, 1);
    this.pos = g.attributes.position as THREE.BufferAttribute;
    this.mesh = new THREE.Mesh(g, toon(color, { side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
  }
  update(t: number) {
    for (let i = 0; i <= this.n; i++) {
      const u = i / this.n;
      const [x, y, z] = this.shape(u, t);
      const w = (this.width * (1 + (this.taper - 1) * u)) / 2;
      this.pos.setXYZ(i, x + this.side[0] * w, y + this.side[1] * w, z + this.side[2] * w);
      this.pos.setXYZ(i + this.n + 1, x - this.side[0] * w, y - this.side[1] * w, z - this.side[2] * w);
    }
    this.pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
