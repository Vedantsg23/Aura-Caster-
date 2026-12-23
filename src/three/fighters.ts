/**
 * Three original fighters, modelled entirely in code: Yoru (void), Rai (storm) and Gou (ember).
 * Each one is a small rig with toon shading, ink outlines, a painted face and its own energy.
 */
import * as THREE from 'three';
import { FIGHTERS, type FighterId, type FighterInfo } from './roster';
import { canvasTexture, inked, Ribbon, sweep, toon, v3, type P3 } from './toon';

export { FIGHTERS };
export type { FighterId, FighterInfo } from './roster';

const HEAD = new THREE.Vector3(0, 3.42, 0);
const R = 0.47;

/* -------------------------------- Face -------------------------------- */

interface FaceSpec { iris: [string, string]; brow: string; browTilt: number; mouth: 'calm' | 'grin' | 'shout'; mark?: (c: CanvasRenderingContext2D) => void }

function paintFace(c: CanvasRenderingContext2D, f: FaceSpec, closed: boolean) {
  const S = 512;
  c.clearRect(0, 0, S, S);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const ink = '#140E1C';
  for (const s of [-1, 1]) {
    c.save();
    c.translate(256 + s * 88, 292);
    c.scale(s, 1);
    if (closed) {
      c.strokeStyle = ink;
      c.lineWidth = 11;
      c.beginPath();
      c.moveTo(-40, 6);
      c.quadraticCurveTo(4, 30, 46, -2);
      c.stroke();
    } else {
      const eye = new Path2D('M -42 4 Q -30 -40 10 -42 Q 44 -40 50 -8 Q 44 34 6 40 Q -30 38 -42 4 Z');
      c.fillStyle = '#ffffff';
      c.fill(eye);
      c.save();
      c.clip(eye);
      c.fillStyle = 'rgba(60,50,90,0.28)';
      c.fillRect(-50, -46, 110, 24);
      const g = c.createLinearGradient(0, -36, 0, 40);
      g.addColorStop(0, f.iris[0]);
      g.addColorStop(1, f.iris[1]);
      c.fillStyle = ink;
      c.beginPath();
      c.ellipse(2, 0, 30, 40, 0, 0, 7);
      c.fill();
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(2, 1, 25, 35, 0, 0, 7);
      c.fill();
      c.fillStyle = ink;
      c.beginPath();
      c.ellipse(2, -3, 10, 16, 0, 0, 7);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.beginPath();
      c.ellipse(4, 23, 14, 7, 0, 0, 7);
      c.fill();
      c.restore();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(s * -10 + 2, -16, 9, 11, 0, 0, 7);
      c.fill();
      // Heavy upper lash with a wing.
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(-46, 8);
      c.quadraticCurveTo(-34, -46, 10, -50);
      c.quadraticCurveTo(48, -48, 66, -20);
      c.quadraticCurveTo(48, -28, 48, -12);
      c.quadraticCurveTo(38, -36, 8, -37);
      c.quadraticCurveTo(-26, -34, -46, 8);
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(-12, 42);
      c.quadraticCurveTo(14, 47, 36, 30);
      c.stroke();
    }
    c.strokeStyle = f.brow;
    c.lineWidth = 14;
    c.beginPath();
    c.moveTo(-38, -62 + f.browTilt);
    c.quadraticCurveTo(10, -82, 60, -72 - f.browTilt * 0.6);
    c.stroke();
    c.fillStyle = 'rgba(235,80,90,0.22)';
    c.beginPath();
    c.ellipse(26, 62, 28, 11, 0, 0, 7);
    c.fill();
    c.restore();
  }
  c.strokeStyle = '#9A5B4A';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(254, 342);
  c.lineTo(247, 354);
  c.lineTo(257, 356);
  c.stroke();
  c.strokeStyle = ink;
  c.lineWidth = 7;
  c.beginPath();
  if (f.mouth === 'calm') {
    c.moveTo(232, 396);
    c.quadraticCurveTo(258, 401, 284, 389);
    c.stroke();
  } else if (f.mouth === 'grin') {
    c.moveTo(218, 384);
    c.quadraticCurveTo(256, 400, 298, 376);
    c.quadraticCurveTo(284, 424, 252, 422);
    c.quadraticCurveTo(226, 418, 218, 384);
    c.fillStyle = '#ffffff';
    c.fill();
    c.stroke();
  } else {
    c.moveTo(212, 382);
    c.quadraticCurveTo(256, 372, 302, 380);
    c.quadraticCurveTo(300, 438, 256, 440);
    c.quadraticCurveTo(214, 438, 212, 382);
    c.fillStyle = '#7A1626';
    c.fill();
    c.stroke();
    c.fillStyle = '#ffffff';
    c.fillRect(224, 384, 66, 12);
  }
  f.mark?.(c);
}

/* -------------------------------- Parts -------------------------------- */

const SKIN = '#FFD9BF';

/** Head with a tapered jaw. */
function headGeometry(scale = 1) {
  const g = new THREE.SphereGeometry(R * scale, 40, 30);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);
    const k = Math.max(0, -y / (R * scale));
    x *= 0.94 - 0.42 * k * k;
    z *= 0.95 - 0.2 * k * k + (z > 0 ? 0.06 * k : -0.1 * k);
    y *= 1.02 + 0.13 * k;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

interface HairLock { from: P3; bend: P3; to: P3; w: number; flat?: number; color?: number }

/** One tapered lock. Coordinates are in head radii, relative to the head centre. */
function lockGeometry(l: HairLock) {
  const root = v3(l.from).multiplyScalar(0.78);
  const p = [root, v3(l.from), v3(l.bend), v3(l.to)].map((q) => q.multiplyScalar(R));
  const w = l.w * R;
  return sweep(p, [w * 0.8, w, w, w * 0.82, w * 0.55, w * 0.27, 0], { flat: l.flat ?? 0.42, face: (q) => q.clone().normalize(), segs: 16, sides: 8 });
}

type Curl = [number, number, number, number, number];
/** A hand in its own space: wrist at the origin, fingers toward -Y, palm toward +Z. */
function makeHand(curl: Curl, side: 1 | -1, crossed = false) {
  const g = new THREE.Group();
  const mat = toon(SKIN);
  const palm = new THREE.SphereGeometry(0.1, 16, 12);
  palm.scale(0.95, 1.1, 0.5);
  palm.translate(0, -0.1, 0);
  g.add(inked(palm, mat, 0.01));
  for (let i = 0; i < 4; i++) {
    const c = curl[i + 1];
    const x = (-0.068 + i * 0.045) * side;
    const lens = [0.085, 0.1, 0.09, 0.07][i];
    let a = 0;
    const pts = [new THREE.Vector3(x, -0.17, 0)];
    const lean = crossed && i < 2 ? (i === 0 ? 0.24 : -0.22) * side : (i - 1.5) * 0.1 * side * (1 - c);
    for (let j = 0; j < 3; j++) {
      a += c * 1.45;
      const p = pts[pts.length - 1];
      const l = lens * (j ? 0.72 : 1);
      pts.push(new THREE.Vector3(p.x + Math.sin(lean) * l, p.y - Math.cos(a) * l, p.z + Math.sin(a) * l + (crossed && i === 1 ? 0.012 : 0)));
    }
    g.add(inked(sweep(pts, [0.024, 0.027, 0.025, 0.022, 0.012], { segs: 10, sides: 8 }), mat, 0.008));
  }
  const t = curl[0];
  g.add(inked(sweep(
    [new THREE.Vector3(-0.07 * side, -0.05, 0.01), new THREE.Vector3((-0.13 + t * 0.03) * side, -0.12, 0.03 + t * 0.03), new THREE.Vector3((-0.16 + t * 0.15) * side, -0.19 + t * 0.03, 0.02 + t * 0.08)],
    [0.03, 0.03, 0.026, 0.012], { segs: 8, sides: 8 }), mat, 0.008));
  return g;
}

interface ArmPose { shoulder: P3; elbow: P3; hand: P3 }

/** Shoulder, elbow and wrist pivots with sleeve and forearm meshes. */
function makeArm(side: 1 | -1, o: { sleeve: string; fore: string; sleeveR?: number; foreR?: number; flare?: number }, hand: THREE.Group) {
  const shoulder = new THREE.Group();
  shoulder.position.set(0.4 * side, 2.76, 0);
  const elbow = new THREE.Group();
  elbow.position.set(0, -0.56, 0);
  const wrist = new THREE.Group();
  wrist.position.set(0, -0.52, 0);
  const s = o.sleeveR ?? 0.13;
  const f = o.foreR ?? 0.09;
  shoulder.add(inked(sweep([v3([0, 0.08, 0]), v3([0, -0.25, 0]), v3([0, -0.6, 0])], [0.05, s * 1.12, s, s * 0.92, s * 0.75, 0.03]), toon(o.sleeve)));
  elbow.add(inked(sweep([v3([0, 0.05, 0]), v3([0, -0.25, 0]), v3([0, -0.5, 0])], [0.03, f, f * 1.05, f * (1 + (o.flare ?? 0)), f * (1 + (o.flare ?? 0) * 2), 0.02], { segs: 18 }), toon(o.fore)));
  wrist.add(hand);
  elbow.add(wrist);
  shoulder.add(elbow);
  return { shoulder, elbow, wrist };
}

const setPose = (arm: ReturnType<typeof makeArm>, p: ArmPose) => {
  arm.shoulder.rotation.set(...p.shoulder);
  arm.elbow.rotation.set(...p.elbow);
  arm.wrist.rotation.set(...p.hand);
};

/* ------------------------------- Shaders ------------------------------- */

const NOISE = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }`;
const UV_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/** Stepped cel flame on a card behind the fighter. */
function flameMaterial(a: string, b: string, c: string) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, k: { value: 1 }, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, c: { value: new THREE.Color(c) } },
    vertexShader: UV_VERT,
    fragmentShader: `varying vec2 vUv; uniform float t, k; uniform vec3 a, b, c; ${NOISE}
      void main(){ vec2 p = vUv*2.-1.; float y = vUv.y;
        float tt = floor(t*14.)/14.;
        float n = fbm(vec2(p.x*3.4, y*2.6 - tt*2.4)) + .5*noise(vec2(p.x*7.5, y*4. - tt*4.6));
        float d = length(vec2(p.x*1.12, (y-.4)*1.55));
        float f = 1.02 - d + (n-.68)*(.35 + 1.15*y) - .3*smoothstep(.72, 1., y);
        f *= smoothstep(0., .16, y + n*.06);
        f *= k;
        if (f < .08) discard;
        vec3 col = f > .5 ? c : f > .27 ? b : a;
        gl_FragColor = vec4(col, f > .16 ? 1. : .85); }`,
  });
}

/** Swirling cel-shaded energy sphere. */
function orbMaterial(main: string, accent: string) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: { value: 0 }, m: { value: new THREE.Color(main) }, a: { value: new THREE.Color(accent) } },
    vertexShader: 'varying vec3 n; varying vec3 p; void main(){ n = normalize(normalMatrix*normal); p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 n; varying vec3 p; uniform float t; uniform vec3 m, a; ${NOISE}
      void main(){ float f = 1. - abs(n.z); vec3 q = normalize(p);
        float ang = atan(q.z, q.x); float s = sin(ang*3. + q.y*9. - t*9.) * .5 + .5; float s2 = sin(ang*2. - q.y*12. + t*7.) * .5 + .5;
        vec3 col = mix(m, a, step(.55, s));
        col = mix(col, vec3(1.), step(.86, s2)); col = mix(col, vec3(1.), step(.74, 1.-f)*.95); col = mix(col, vec3(1.), step(.86, f));
        gl_FragColor = vec4(col, .8 + .2*f); }`,
  });
}

const glowSprite = (color: string, size: number, opacity = 0.8) => {
  const tex = canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.3, 'rgba(255,255,255,.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
};

function sealTexture(color: string) {
  return canvasTexture(1024, 1024, (c) => {
    c.translate(512, 512);
    c.strokeStyle = c.fillStyle = color;
    const circle = (r: number, w: number) => {
      c.lineWidth = w;
      c.beginPath();
      c.arc(0, 0, r, 0, 7);
      c.stroke();
    };
    circle(500, 8);
    circle(420, 4);
    circle(410, 2);
    for (let i = 0; i < 72; i++) {
      c.save();
      c.rotate((i / 72) * Math.PI * 2);
      c.fillRect(-2, -500, 4, i % 6 ? 16 : 34);
      c.restore();
    }
    c.font = '46px "Dela Gothic One", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    [...'無量空処領域展開封印呪力極限天地万象'].forEach((ch, i, a) => {
      c.save();
      c.rotate((i / a.length) * Math.PI * 2);
      c.fillText(ch, 0, -458 + 3);
      c.restore();
    });
    c.lineWidth = 4;
    for (const [n, step] of [[8, 3], [4, 1]]) {
      c.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = ((i * step) / n) * Math.PI * 2;
        c.lineTo(Math.cos(a) * 415, Math.sin(a) * 415);
      }
      c.stroke();
    }
  });
}

/* ------------------------------- Fighter ------------------------------- */

export class Fighter {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private hair = new THREE.Group();
  private ribbons: Ribbon[] = [];
  private uniforms: THREE.ShaderMaterial[] = [];
  private spin: { o: THREE.Object3D; v: number }[] = [];
  private faces: [THREE.Texture, THREE.Texture];
  private faceMat: THREE.MeshBasicMaterial;
  private bolts: THREE.Line[] = [];
  private motes: THREE.Points | null = null;
  private arms: ReturnType<typeof makeArm>[] = [];
  private poses: ArmPose[] = [];
  /** 0 is idle, 1 is full power. Eased toward by the caller. */
  power = 0.6;
  private energy = new THREE.Group();

  constructor(readonly info: FighterInfo) {
    this.root.add(this.body, this.energy);
    this.body.add(this.head);
    this.head.position.copy(HEAD);
    this.head.add(inked(headGeometry(), toon(SKIN), 0.014));
    const spec = FACE[info.id];
    const make = (closed: boolean) => canvasTexture(512, 512, (c) => paintFace(c, spec, closed));
    this.faces = [make(false), make(true)];
    this.faceMat = new THREE.MeshBasicMaterial({ map: this.faces[0], transparent: true, depthWrite: false });
    this.head.add(new THREE.Mesh(this.faceShell(), this.faceMat));
    for (const s of [-1, 1]) {
      const ear = new THREE.SphereGeometry(0.085, 12, 10);
      ear.scale(0.45, 1, 0.7);
      ear.translate(s * R * 0.93, -0.05, 0);
      this.head.add(inked(ear, toon(SKIN), 0.01));
    }
    this.head.add(this.hair);
    this.body.add(inked(sweep([v3([0, 2.7, 0]), v3([0, 3.12, 0])], [0.12, 0.11, 0.11]), toon('#F0BFA2'), 0.01));
    BUILD[info.id](this);
  }

  /** Front half of the head with flat UVs, so the painted face wraps it without stretching. */
  private faceShell() {
    const g = headGeometry(1.004);
    const p = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (R * 2.1) + 0.5, p.getY(i) / (R * 2.3) + 0.53);
    const keep: number[] = [];
    const idx = g.index!;
    for (let i = 0; i < idx.count; i += 3) {
      const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
      if (t.every((k) => p.getZ(k) > 0.03)) keep.push(...t);
    }
    g.setIndex(keep);
    return g;
  }

  /* Builder API used by the character recipes below. */
  addHair(colors: string[], capColor: string, locks: HairLock[], capTilt = -0.55) {
    const cap = new THREE.SphereGeometry(R * 1.07, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56);
    cap.scale(0.97, 1.02, 1);
    cap.rotateX(capTilt);
    this.hair.add(inked(cap, toon(capColor), 0.012));
    const mats = colors.map((c) => toon(c));
    for (const l of locks) this.hair.add(inked(lockGeometry(l), mats[l.color ?? 0], 0.012));
  }
  add(geo: THREE.BufferGeometry, color: string, ink = 0.016, opts = {}) {
    const m = inked(geo, toon(color, opts), ink);
    this.body.add(m);
    return m;
  }
  addToHead(o: THREE.Object3D) {
    this.head.add(o);
  }
  ribbon(r: Ribbon) {
    this.ribbons.push(r);
    this.body.add(r.mesh);
  }
  arm(side: 1 | -1, style: Parameters<typeof makeArm>[1], hand: THREE.Group, pose: ArmPose) {
    const a = makeArm(side, style, hand);
    setPose(a, pose);
    this.arms.push(a);
    this.poses.push(pose);
    this.body.add(a.shoulder);
    return a;
  }
  legs(color: string, boot: string, stance: number, wide: number, cuff: number) {
    for (const s of [-1, 1]) {
      const x = 0.17 * s;
      const foot = (0.17 + stance) * s;
      this.add(sweep([v3([x, 1.75, 0]), v3([(x + foot) / 2 + 0.03 * s, 1.0, 0.05]), v3([foot, 0.3, 0])], [0.12, wide, wide * 0.98, wide * 0.86, cuff, 0.06], { segs: 18 }), color);
      this.add(sweep([v3([foot, 0.52, 0]), v3([foot, 0.12, 0]), v3([foot + 0.02 * s, 0.07, 0.12]), v3([foot + 0.05 * s, 0.06, 0.3])], [0.06, 0.115, 0.11, 0.115, 0.1, 0.075, 0], { segs: 22 }), boot);
    }
  }
  flame(a: string, b: string, c: string, w: number, h: number, y: number, z = -0.55) {
    const m = flameMaterial(a, b, c);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(0, y, z);
    this.uniforms.push(m);
    this.energy.add(mesh);
    return mesh;
  }
  orb(parent: THREE.Object3D, at: P3, r: number, main: string, accent: string) {
    const m = orbMaterial(main, accent);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), m);
    mesh.position.set(...at);
    this.uniforms.push(m);
    const g = glowSprite(main, r * 6, 0.85);
    mesh.add(g);
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r * (1.25 + i * 0.16), r * 0.035, 6, 48, 4.2), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffffff' : main }));
      t.rotation.set(i * 1.1, i * 0.8, 0);
      mesh.add(t);
      this.spin.push({ o: t, v: 5 + i * 2 });
    }
    parent.add(mesh);
    return mesh;
  }
  seals(color: string, core: string) {
    for (const [r, z, v, c, o] of [[1.75, -0.9, 0.12, core, 0.95], [2.5, -1.3, -0.08, color, 0.75], [1.05, -0.65, -0.25, color, 0.9]] as const) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: sealTexture(c), transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(0, 2.7, z);
      this.energy.add(m);
      this.spin.push({ o: m, v });
    }
    const g = glowSprite(color, 6.5, 0.55);
    g.position.set(0, 2.7, -1.6);
    this.energy.add(g);
  }
  lightningAround(color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9 * 3), 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: i % 2 ? '#ffffff' : color }));
      l.frustumCulled = false;
      this.bolts.push(l);
      this.energy.add(l);
    }
  }
  dust(color: string, n: number) {
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 4.4, Math.random() * 5, (Math.random() - 0.5) * 2.4], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.055, transparent: true, opacity: 0.95, depthWrite: false }));
    this.energy.add(this.motes);
  }
  private boltTick = -1;

  update(t: number, look: { x: number; y: number } = { x: 0, y: 0 }) {
    const breathe = Math.sin(t * 2.1);
    this.body.position.y = 0.025 * breathe;
    this.body.rotation.z = 0.008 * Math.sin(t * 1.3);
    this.head.rotation.set(look.y * 0.28 + 0.02 * breathe, look.x * 0.5, 0.03 * Math.sin(t * 1.1));
    this.hair.rotation.z = 0.015 * Math.sin(t * 3.1);
    this.hair.scale.y = 1 + 0.012 * Math.sin(t * 5.3) * (0.4 + this.power);
    this.arms.forEach((a, i) => {
      const p = this.poses[i];
      a.shoulder.rotation.set(p.shoulder[0] + 0.03 * Math.sin(t * 2.1 + i), p.shoulder[1], p.shoulder[2]);
      a.elbow.rotation.set(p.elbow[0] + 0.04 * Math.sin(t * 2.1 + i + 1), p.elbow[1], p.elbow[2]);
    });
    this.faceMat.map = t % 3.7 < 0.11 ? this.faces[1] : this.faces[0];
    this.ribbons.forEach((r) => r.update(t));
    for (const m of this.uniforms) {
      m.uniforms.t.value = t;
      if (m.uniforms.k) m.uniforms.k.value = 0.72 + 0.5 * this.power;
    }
    for (const s of this.spin) s.o.rotation.z = t * s.v;
    this.energy.scale.setScalar(0.88 + 0.12 * this.power);
    if (this.motes) {
      const p = this.motes.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setY(i, (i * 0.731 + t * (0.25 + (i % 7) * 0.09)) % 5);
      p.needsUpdate = true;
    }
    const tick = Math.floor(t * 14);
    if (tick !== this.boltTick) {
      this.boltTick = tick;
      this.bolts.forEach((l) => {
        const p = l.geometry.attributes.position as THREE.BufferAttribute;
        const a = Math.random() * 6.28;
        const r = 0.7 + Math.random() * 0.7;
        const y = 0.6 + Math.random() * 3.2;
        for (let i = 0; i < 9; i++) p.setXYZ(i, Math.cos(a + i * 0.09) * r + (Math.random() - 0.5) * 0.16, y + i * 0.11 + (Math.random() - 0.5) * 0.12, Math.sin(a + i * 0.09) * r * 0.6);
        p.needsUpdate = true;
        l.visible = Math.random() < 0.35 + this.power * 0.5;
      });
    }
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
    });
    this.faces.forEach((f) => f.dispose());
  }
}

const FACE: Record<FighterId, FaceSpec> = {
  yoru: {
    iris: ['#3B0A78', '#D08BFF'], brow: '#1A1226', browTilt: 2, mouth: 'calm',
    mark: (c) => {
      // Violet seal mark under the left eye.
      c.fillStyle = '#A855F7';
      for (const [x, y, r] of [[352, 356, 7], [366, 340, 5], [340, 372, 5]]) {
        c.beginPath();
        c.arc(x, y, r, 0, 7);
        c.fill();
      }
    },
  },
  rai: {
    iris: ['#005B8F', '#4DF3FF'], brow: '#0E3A4F', browTilt: 6, mouth: 'grin',
    mark: (c) => {
      // Storm paint: one jagged stroke across the nose.
      c.strokeStyle = '#00B8D9';
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(196, 340);
      c.lineTo(222, 330);
      c.lineTo(232, 344);
      c.lineTo(278, 326);
      c.lineTo(288, 340);
      c.lineTo(316, 328);
      c.stroke();
    },
  },
  gou: { iris: ['#8A2A00', '#FFC400'], brow: '#5A1206', browTilt: 13, mouth: 'shout' },
};

/** Open jacket shell that closes in over the shoulders. */
function jacketShell(chest: number, hem: number, bottom: number, open: number, depth: number) {
  const top = 2.93;
  const g = new THREE.CylinderGeometry(chest, hem, top - bottom, 40, 12, true, open, Math.PI * 2 - open * 2);
  g.translate(0, (top + bottom) / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = THREE.MathUtils.smoothstep(p.getY(i), top - 0.26, top);
    p.setX(i, p.getX(i) * (1 - 0.58 * k));
    p.setZ(i, p.getZ(i) * depth * (1 - 0.35 * k));
  }
  g.computeVertexNormals();
  return g;
}

const torso = (chest: number, waist: number, depth: number, top = 2.86, bottom = 1.62) =>
  sweep([v3([0, bottom, 0]), v3([0, (top + bottom) / 2, 0]), v3([0, top, 0])], [0.1, waist * 1.06, waist, chest * 0.9, chest, chest * 0.9, 0.12], { flat: depth, segs: 22, sides: 20 });

const BUILD: Record<FighterId, (f: Fighter) => void> = {
  yoru(f) {
    // Straight fringe, long back hair and violet inner locks.
    const locks: HairLock[] = [];
    for (let i = 0; i < 7; i++) {
      const u = (i / 6) * 2 - 1;
      locks.push({ from: [u * 0.45, 0.95, 0.45], bend: [u * 0.72, 0.62, 0.98], to: [u * 0.8 + 0.07, -0.02 - Math.abs(u) * 0.2 + (i % 2) * 0.16, 1.02 - Math.abs(u) * 0.24], w: 0.27, color: i === 5 ? 1 : 0 });
    }
    for (const s of [-1, 1]) {
      locks.push({ from: [s * 0.8, 0.6, 0.35], bend: [s * 1.12, -0.5, 0.42], to: [s * 0.98, -1.95, 0.5], w: 0.26 });
      locks.push({ from: [s * 0.85, 0.5, 0.1], bend: [s * 1.22, -0.9, 0.1], to: [s * 1.2, -2.7, 0.15], w: 0.3, color: 1 });
    }
    for (let i = 0; i < 8; i++) {
      const u = (i / 7) * 2 - 1;
      locks.push({ from: [u * 0.7, 0.4, -0.75], bend: [u * 1.15, -1.3, -1.0], to: [u * 1.5, -3.7 - (i % 3) * 0.35, -0.85 - (i % 2) * 0.2], w: 0.36, color: i % 3 === 1 ? 1 : 0 });
    }
    f.addHair(['#231A36', '#7C2BE0'], '#231A36', locks);
    // Paper charm earring.
    const charm = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.34), new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      map: canvasTexture(96, 272, (c) => {
        c.fillStyle = '#F5EFDF';
        c.fillRect(0, 0, 96, 272);
        c.strokeStyle = c.fillStyle = '#C4001F';
        c.lineWidth = 7;
        c.strokeRect(9, 9, 78, 254);
        c.font = '62px "Dela Gothic One", sans-serif';
        c.textAlign = 'center';
        c.fillText('封', 48, 104);
        c.fillText('夜', 48, 200);
      }),
    }));
    charm.position.set(0.5, -0.32, 0.2);
    f.addToHead(charm);
    // Long high-collared coat, open at the front over crimson lining.
    f.legs('#17121F', '#0E0B14', 0.02, 0.15, 0.13);
    f.add(torso(0.4, 0.28, 0.66), '#1C1429');
    const coat = new THREE.CylinderGeometry(0.33, 0.7, 1.62, 40, 6, true, 0.42, Math.PI * 2 - 0.84);
    coat.scale(1, 1, 0.72);
    coat.translate(0, 1.12, 0);
    f.add(coat, '#2A1B45', 0.014, { side: THREE.DoubleSide });
    const lining = new THREE.CylinderGeometry(0.315, 0.68, 1.6, 40, 1, true, 0.45, Math.PI * 2 - 0.9);
    lining.scale(1, 1, 0.7);
    lining.translate(0, 1.12, 0);
    f.add(lining, '#C4001F', 0, { side: THREE.BackSide });
    f.add(sweep([v3([0, 1.86, 0]), v3([0, 2.02, 0])], [0.24, 0.315, 0.315, 0.24], { flat: 0.72, segs: 6, sides: 20 }), '#C4001F', 0.012);
    const collar = new THREE.CylinderGeometry(0.36, 0.22, 0.46, 32, 1, true, 0.55, Math.PI * 2 - 1.1);
    collar.translate(0, 3.0, -0.03);
    f.add(collar, '#2A1B45', 0.014, { side: THREE.DoubleSide });
    for (const [y, x] of [[2.6, 0.02], [2.35, 0.02], [2.1, 0.02]]) {
      const b = new THREE.SphereGeometry(0.032, 10, 8);
      b.translate(x, y, y > 2.5 ? 0.262 : y > 2.2 ? 0.23 : 0.2);
      f.add(b, '#D08BFF', 0.006);
    }
    // One hand raised with crossed fingers, the other low and open.
    const sleeve = { sleeve: '#2A1B45', fore: '#2A1B45', sleeveR: 0.135, foreR: 0.115, flare: 0.28 };
    f.arm(-1, sleeve, makeHand([0.8, 0, 0, 1, 1], 1, true), { shoulder: [-0.75, 0.25, -0.3], elbow: [-1.95, -0.15, -0.2], hand: [0, Math.PI, 0.1] });
    f.arm(1, sleeve, makeHand([0.2, 0.25, 0.3, 0.4, 0.5], -1), { shoulder: [0.12, 0, 0.42], elbow: [-0.45, 0, 0], hand: [0, 0, 0.2] });
    f.seals('#A855F7', '#F0DCFF');
    f.dust('#E9D5FF', 70);
  },

  rai(f) {
    const locks: HairLock[] = [];
    // Windswept fringe, all pushed to one side.
    for (let i = 0; i < 6; i++) {
      const u = (i / 5) * 2 - 1;
      locks.push({ from: [u * 0.5 - 0.25, 1, 0.3], bend: [u * 0.78 - 0.02, 0.72, 1.02], to: [u * 0.8 + 0.3, -0.02 + (i % 2) * 0.2, 1.04 - Math.abs(u) * 0.32], w: 0.31, color: i === 4 ? 1 : 0 });
    }
    for (const [x, y, z, tx, ty, tz, w, c] of [
      [-0.5, 0.8, 0, -1.25, 1.2, -0.1, 0.28, 0], [-0.7, 0.45, 0.1, -1.5, 0.55, 0, 0.27, 0], [-0.78, 0.1, 0.1, -1.4, -0.2, 0.1, 0.24, 1],
      [0.4, 0.9, 0, 1.1, 1.5, -0.2, 0.28, 0], [0.7, 0.55, 0.05, 1.55, 0.85, -0.1, 0.28, 0], [0.8, 0.15, 0.1, 1.45, 0.05, 0, 0.25, 0],
      [0, 1, -0.1, 0.15, 1.72, -0.3, 0.3, 0], [-0.3, 1, -0.2, -0.6, 1.62, -0.4, 0.27, 1], [0, 0.6, -0.8, 0.3, 0.9, -1.75, 0.36, 0],
      [-0.45, 0.4, -0.8, -0.9, 0.35, -1.6, 0.34, 0], [0.45, 0.3, -0.8, 1.05, 0.2, -1.5, 0.34, 0], [0, 0, -0.95, 0, -0.45, -1.5, 0.34, 0],
      [-0.75, -0.1, 0.3, -1.02, -0.75, 0.45, 0.2, 0], [0.75, -0.1, 0.3, 1.02, -0.7, 0.45, 0.2, 0],
    ]) locks.push({ from: [x, y, z], bend: [(x + tx) / 2 + (tx > 0 ? 0.1 : -0.1), (y + ty) / 2 + 0.16, (z + tz) / 2], to: [tx, ty, tz], w, color: c });
    f.addHair(['#17607A', '#5CF2FF'], '#17607A', locks);
    f.legs('#1B2A3A', '#0F1822', 0.2, 0.165, 0.1);
    for (const s of [-1, 1]) f.add(sweep([v3([0.36 * s, 0.75, 0.01]), v3([0.37 * s, 0.4, 0])], [0.06, 0.12, 0.118, 0.115, 0.06], { segs: 8 }), '#E8EEF2', 0.012);
    f.add(torso(0.36, 0.25, 0.64), '#23384D');
    // Cropped jacket, belt and pouch.
    const vest = jacketShell(0.385, 0.335, 2.12, 0.2, 0.7);
    f.add(vest, '#155A73', 0.014, { side: THREE.DoubleSide });
    f.add(sweep([v3([0, 1.74, 0]), v3([0, 1.88, 0])], [0.24, 0.29, 0.29, 0.24], { flat: 0.72, segs: 6, sides: 20 }), '#00B8D9', 0.012);
    const pouch = new THREE.SphereGeometry(0.12, 14, 12);
    pouch.scale(0.9, 1.1, 0.7);
    pouch.translate(-0.3, 1.66, 0.1);
    f.add(pouch, '#E8EEF2', 0.012);
    // Scarf: a thick loop and two tails that stream in the wind.
    const loop = new THREE.TorusGeometry(0.21, 0.105, 14, 32);
    loop.rotateX(Math.PI / 2 - 0.12);
    loop.scale(1.08, 0.95, 1);
    loop.translate(0, 2.98, 0);
    f.add(loop, '#00CFEA', 0.014);
    for (const [y, z, ph, w] of [[3.0, -0.15, 0, 0.27], [2.9, -0.22, 1.7, 0.24]]) {
      f.ribbon(new Ribbon(30, w, 0.35, ph ? '#00A8C9' : '#00E5FF', (u, t) => [
        -0.1 - u * (ph ? 1.7 : 2.1), y + 0.26 * Math.sin(u * 6.5 - t * 5 + ph) * u + u * (ph ? 0.1 : 0.45), z - 0.25 * u + 0.22 * Math.sin(u * 7 - t * 6 + ph) * u,
      ]));
    }
    const wrap = { sleeve: SKIN, fore: '#E8EEF2', sleeveR: 0.098, foreR: 0.088 };
    f.arm(-1, wrap, makeHand([0.6, 0.9, 0.9, 0.95, 0.95], 1), { shoulder: [0.5, 0, -0.55], elbow: [-1.5, 0, 0], hand: [0, 0, 0] });
    const right = f.arm(1, wrap, makeHand([0, 0.18, 0.14, 0.18, 0.24], -1), { shoulder: [-0.95, 0, 0.72], elbow: [-0.95, 0.3, 0.1], hand: [-1.1, 0, 0] });
    f.orb(right.wrist, [0, -0.2, 0.42], 0.3, '#00E5FF', '#0091D6');
    f.lightningAround('#38E8FF', 12);
    f.dust('#BFF8FF', 40);
  },

  gou(f) {
    const locks: HairLock[] = [];
    // Furnace hair: a crown of thick locks that sweeps back like a flame, dark at the root.
    for (const [x, y, z, tx, ty, tz, w, c] of [
      [0, 1, 0.25, -0.3, 2.35, -0.35, 0.36, 0], [0.35, 0.95, 0.15, 0.75, 2.1, -0.55, 0.34, 1], [-0.38, 0.95, 0.1, -1.02, 1.95, -0.5, 0.34, 1],
      [0.62, 0.7, 0.1, 1.42, 1.5, -0.6, 0.32, 0], [-0.62, 0.7, 0.1, -1.55, 1.35, -0.55, 0.32, 0], [0.76, 0.35, 0.05, 1.62, 0.72, -0.6, 0.29, 2],
      [-0.76, 0.35, 0.05, -1.68, 0.6, -0.55, 0.29, 2], [0.12, 0.85, -0.5, 0.35, 2.05, -1.35, 0.4, 0], [-0.3, 0.6, -0.75, -0.7, 1.35, -1.8, 0.4, 2],
      [0.4, 0.4, -0.8, 1.05, 0.8, -1.8, 0.4, 0], [0, 0.1, -0.95, 0.05, 0.05, -1.95, 0.4, 2], [-0.55, 0, -0.8, -1.1, -0.2, -1.55, 0.34, 0], [0.55, 0, -0.8, 1.1, -0.25, -1.5, 0.34, 2],
    ]) locks.push({ from: [x, y, z], bend: [x * 1.35 + tx * 0.12, y * 0.8 + ty * 0.42, (z + tz) / 2 + 0.16], to: [tx, ty, tz], w, color: c });
    // Short jagged fringe and sideburns.
    for (const [x, tx, ty] of [[-0.55, -0.78, 0.1], [-0.25, -0.34, 0.02], [0.08, 0.16, 0.2], [0.35, 0.5, 0.06], [0.62, 0.84, 0.14]]) {
      locks.push({ from: [x, 0.95, 0.4], bend: [(x + tx) / 2, 0.78, 0.98], to: [tx, ty, 1.08 - Math.abs(tx) * 0.34], w: 0.29, color: tx === 0.16 ? 0 : 2 });
    }
    for (const s of [-1, 1]) locks.push({ from: [s * 0.84, 0.3, 0.3], bend: [s * 1.02, -0.05, 0.42], to: [s * 0.9, -0.5, 0.5], w: 0.17, color: 2 });
    f.addHair(['#FF5A1F', '#FFB300', '#D7261E'], '#B81D1A', locks);
    f.legs('#F4EFE6', '#8E1B12', 0.3, 0.24, 0.13);
    f.add(torso(0.5, 0.33, 0.66), '#241014');
    // Open sleeveless jacket, gold sash and shoulder guards.
    const jacket = jacketShell(0.54, 0.42, 1.8, 0.36, 0.69);
    f.add(jacket, '#F4EFE6', 0.016, { side: THREE.DoubleSide });
    f.add(sweep([v3([0, 1.68, 0]), v3([0, 1.92, 0])], [0.3, 0.385, 0.38, 0.3], { flat: 0.72, segs: 6, sides: 22 }), '#FFC400', 0.014);
    const knot = new THREE.SphereGeometry(0.1, 14, 12);
    knot.translate(0.12, 1.8, 0.28);
    f.add(knot, '#FFD84D', 0.012);
    for (const ph of [0, 1.4]) {
      f.ribbon(new Ribbon(14, 0.15, 1.3, ph ? '#E09A00' : '#FFC400', (u, t) => [0.12 + ph * 0.05 + u * 0.22 + 0.07 * Math.sin(u * 5 - t * 5 + ph) * u, 1.76 - u * 0.95, 0.31 + u * 0.12 + 0.06 * Math.sin(u * 4 - t * 4 + ph) * u], [1, 0, 0]));
    }
    for (const s of [-1, 1]) {
      const pad = new THREE.SphereGeometry(0.22, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
      pad.rotateZ(-0.55 * s);
      pad.translate(0.46 * s, 2.76, 0);
      f.add(pad, '#D7261E', 0.014, { side: THREE.DoubleSide });
    }
    const arms = { sleeve: SKIN, fore: '#D7261E', sleeveR: 0.155, foreR: 0.13 };
    const fist = (s: 1 | -1) => {
      const h = makeHand([1, 1, 1, 1, 1], s);
      h.scale.setScalar(1.25);
      return h;
    };
    f.arm(-1, arms, fist(1), { shoulder: [-0.15, 0, -0.62], elbow: [-1.75, 0, 0.5], hand: [0, 0, 0] });
    f.arm(1, arms, fist(-1), { shoulder: [-0.15, 0, 0.62], elbow: [-1.75, 0, -0.5], hand: [0, 0, 0] });
    f.flame('#FF6A00', '#FFC400', '#FFF6B8', 4.6, 6.2, 2.75);
    f.lightningAround('#FFE94D', 8);
    f.dust('#FFE27A', 60);
  },
};

/** Standard three-point light for the figures, with a coloured rim. */
export function lightRig(rim: string) {
  const g = new THREE.Group();
  const key = new THREE.DirectionalLight('#ffffff', 1.9);
  key.position.set(-3.4, 4.4, 5);
  const back = new THREE.DirectionalLight(rim, 2.6);
  back.position.set(3.5, 3, -4);
  const fill = new THREE.HemisphereLight('#cfd6ff', '#5a3a66', 0.85);
  g.add(key, back, fill);
  return { group: g, rim: back };
}
