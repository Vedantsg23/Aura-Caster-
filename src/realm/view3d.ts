/** The eye of the realm: renderer, dusk sky, ground, light, camera feel and the final picture. */
import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { clamp, lerp, seeded } from '../engine/math';
import { clock } from './glow';
import { meshOf, toon } from './rubble';
import { prism } from './solid';

const SUN = new T.Vector3(-0.55, 0.62, 0.56).normalize();
const HAZE = '#c98aa8';

const FINAL = {
  uniforms: {
    tDiffuse: { value: null }, uSplit: { value: 0 }, uRush: { value: 0 }, uAt: { value: new T.Vector2(0.5, 0.5) },
    uEdge: { value: new T.Color('#1a0b2e') }, uEdgeAmount: { value: 0.35 }, uInvert: { value: 0 }, uGrey: { value: 0 }, uWhite: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uSplit; uniform float uRush; uniform vec2 uAt; uniform vec3 uEdge; uniform float uEdgeAmount; uniform float uInvert; uniform float uGrey; uniform float uWhite;
    varying vec2 vUv;
    void main() {
      vec2 out2 = vUv - uAt;
      vec3 c;
      if (uRush > 0.002) {
        c = vec3(0.0);
        for (int i = 0; i < 6; i++) c += texture2D(tDiffuse, vUv - out2 * uRush * float(i) / 6.0).rgb;
        c /= 6.0;
      } else c = texture2D(tDiffuse, vUv).rgb;
      if (uSplit > 0.0002) { vec2 o = out2 * uSplit; c.r = texture2D(tDiffuse, vUv - o).r; c.b = texture2D(tDiffuse, vUv + o).b; }
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      float g = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));
      vec3 ink = vec3(smoothstep(0.38, 0.5, g));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, ink, uGrey);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0 - smoothstep(0.5, 0.6, g)), uInvert);
      float v = smoothstep(0.45, 1.05, length(vUv - 0.5) * 1.5);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, uEdge, v * uEdgeAmount);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), uWhite);
    }`,
};

export class View3d {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(56, 16 / 9, 0.1, 420);
  readonly renderer: T.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private final: ShaderPass;
  private sky: T.ShaderMaterial;
  private sun: T.DirectionalLight;
  private hemi: T.HemisphereLight;
  private grass!: T.InstancedMesh;
  private gust = { value: new T.Vector4(0, 0, 0, 9) };
  /** 2 is full quality, 0 is for slow machines. */
  quality = 2;

  /** Where the camera rests, and what it looks at. */
  home = new T.Vector3(0, 3.5, 6.5);
  look = new T.Vector3(0, 3.6, -16);
  private lean = new T.Vector2();
  private trauma = 0;
  private kick = 0;
  private kickSpeed = 0;
  private lunge = 0;
  private squeeze = 0;
  private flash = { split: 0, rush: 0, invert: 0, grey: 0, white: 0, edge: 0 };
  /** 0 is dusk, 1 is the inside of the Infinite Void. */
  night = 0;
  nightGoal = 0;
  private dark = 0;
  darkGoal = 0;
  glowEdge = { color: '#FFD600', amount: 0 };
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.scene.fog = new T.Fog(HAZE, 34, 150);

    this.hemi = new T.HemisphereLight('#ffd9c4', '#5a4a8a', 1.5);
    this.sun = new T.DirectionalLight('#ffd2a0', 2.6);
    this.sun.position.copy(SUN).multiplyScalar(60).add(new T.Vector3(0, 0, -15));
    this.sun.target.position.set(0, 0, -15);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -30;
    c.right = c.top = 30;
    c.near = 10;
    c.far = 120;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.sky = this.makeSky();
    this.makeLand();
    this.makeGrass();

    const target = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new T.Vector2(2, 2), 0.34, 0.35, 0.95);
    this.composer.addPass(this.bloom);
    this.final = new ShaderPass(FINAL);
    this.composer.addPass(this.final);
  }

  resize(w: number, h: number) {
    const ratio = Math.min(devicePixelRatio || 1, [0.7, 1, 1.35][this.quality], 1920 / Math.max(1, w));
    const size = this.renderer.getSize(new T.Vector2());
    if (size.x === Math.round(w) && size.y === Math.round(h) && this.renderer.getPixelRatio() === ratio) return;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(Math.round(w), Math.round(h), false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(Math.round(w), Math.round(h));
    this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  lower() {
    if (this.quality === 0) return false;
    this.quality--;
    this.sun.shadow.mapSize.setScalar(1024);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.grass.count = this.quality ? 3000 : 900;
    if (!this.quality) {
      this.bloom.enabled = false;
      this.renderer.shadowMap.autoUpdate = false;
    }
    return true;
  }

  /* ------------------------------ Camera feel ------------------------------ */

  shake(amount: number) {
    this.trauma = Math.min(1.4, Math.max(this.trauma, amount * (this.calm ? 0.2 : 1)));
  }
  /** Kicks the lens wide, like recoil. It springs back. */
  recoil(amount: number) {
    this.kickSpeed += amount * (this.calm ? 0.3 : 1) * 60;
  }
  /** Draws the lens in while power gathers. */
  tighten(amount: number) {
    this.squeeze = Math.max(this.squeeze, amount);
  }
  /** Throws the eye forward for a dash. */
  dash(distance: number) {
    this.lunge = Math.max(this.lunge, distance);
  }
  impact(kind: 'split' | 'rush' | 'invert' | 'grey' | 'white', amount: number, at?: { x: number; y: number }) {
    if (this.calm && kind !== 'split') return;
    this.flash[kind] = Math.max(this.flash[kind], amount);
    if (at) this.final.uniforms.uAt.value.set(clamp(at.x), 1 - clamp(at.y));
  }
  /** Red at the edges of the picture. */
  hurt() {
    this.flash.edge = 1;
  }
  /** Lays the grass flat around a blast. */
  blow(at: T.Vector3, strength: number) {
    this.gust.value.set(at.x, at.z, strength, 0);
  }

  /** `aim` is where the hand is on screen. The eye leans a little toward it. */
  update(dt: number, real: number, aim: { x: number; y: number } | null) {
    clock.value += dt;
    this.gust.value.w += dt;
    const k = 1 - Math.exp(-real * 3);
    this.lean.x = lerp(this.lean.x, aim ? (clamp(aim.x) - 0.5) * 2 : 0, k);
    this.lean.y = lerp(this.lean.y, aim ? (clamp(aim.y) - 0.5) * 2 : 0, k);
    this.kickSpeed += (-this.kick * 190 - this.kickSpeed * 17) * Math.min(real, 0.04);
    this.kick += this.kickSpeed * Math.min(real, 0.04);
    this.squeeze *= Math.exp(-real * 7);
    this.lunge *= Math.exp(-real * 4.5);
    this.trauma = Math.max(0, this.trauma - real * (1.1 + this.trauma * 1.4));
    this.night = lerp(this.night, this.nightGoal, 1 - Math.exp(-real * 7));
    this.dark = lerp(this.dark, this.darkGoal, 1 - Math.exp(-real * 9));

    const cam = this.camera;
    const portrait = cam.aspect < 1;
    cam.fov = clamp((portrait ? 74 : 56) + this.kick - this.squeeze * 7, 30, 105);
    cam.position.copy(this.home);
    cam.position.x += this.lean.x * 1.7;
    cam.position.y -= this.lean.y * 0.5;
    cam.position.z -= this.lunge;
    cam.position.y += Math.sin(clock.value * 0.9) * 0.05;
    cam.lookAt(this.look.x + this.lean.x * 2.6, this.look.y - this.lean.y * 0.9, this.look.z);
    const q = this.trauma * this.trauma;
    if (q > 0.001) {
      const t = performance.now() / 1000;
      const n = (s: number) => Math.sin(t * 47 + s * 9) * 0.6 + Math.sin(t * 83 + s * 5) * 0.4;
      cam.position.add(new T.Vector3(n(1), n(2), 0).multiplyScalar(q * 0.42));
      cam.rotateZ(n(3) * q * 0.05);
      cam.rotateX(n(4) * q * 0.025);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    const u = this.final.uniforms;
    const f = this.flash;
    u.uSplit.value = f.split * 0.02;
    u.uRush.value = f.rush * 0.22;
    u.uInvert.value = f.invert > 0.5 ? 1 : 0;
    u.uGrey.value = f.grey > 0.5 ? 1 : 0;
    u.uWhite.value = Math.min(0.85, f.white);
    f.split *= Math.exp(-real * 7);
    f.rush *= Math.exp(-real * 6);
    f.invert *= Math.exp(-real * 9);
    f.grey *= Math.exp(-real * 9);
    f.white *= Math.exp(-real * 8);
    f.edge = Math.max(0, f.edge - real * 1.6);
    if (f.edge > 0.02) {
      u.uEdge.value.set('#ff1030');
      u.uEdgeAmount.value = 0.35 + f.edge * 0.65;
    } else if (this.glowEdge.amount > 0.02) {
      u.uEdge.value.set(this.glowEdge.color);
      u.uEdgeAmount.value = this.glowEdge.amount * (0.6 + 0.15 * Math.sin(clock.value * 13));
    } else {
      u.uEdge.value.set('#1a0b2e');
      u.uEdgeAmount.value = 0.4 + this.dark * 0.4;
    }

    const dim = 1 - this.dark * 0.74;
    this.sky.uniforms.uNight.value = this.night;
    this.sky.uniforms.uDim.value = dim;
    this.hemi.intensity = lerp(1.5, 1.1, this.night) * dim;
    this.sun.intensity = lerp(2.6, 0.5, this.night) * dim;
    this.sun.color.set('#ffd2a0').lerp(new T.Color('#a98aff'), this.night);
    (this.scene.fog as T.Fog).color.set(HAZE).multiplyScalar(dim).lerp(new T.Color('#0a0418'), this.night);
  }

  render() {
    if (this.quality) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.composer.dispose();
    this.renderer.dispose();
  }

  /* ------------------------------ Landscape ------------------------------ */

  private makeSky() {
    const m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: { uT: clock, uNight: { value: 0 }, uDim: { value: 1 } },
      vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uT; uniform float uNight; uniform float uDim; varying vec3 vD;
        float h(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){
          vec3 d = normalize(vD); float y = max(0.0, d.y);
          vec3 c = mix(vec3(1.0, 0.56, 0.42), vec3(0.72, 0.28, 0.5), smoothstep(0.0, 0.22, y));
          c = mix(c, vec3(0.13, 0.1, 0.36), smoothstep(0.16, 0.7, y));
          // The low moon, with a printed edge.
          vec3 moon = normalize(vec3(0.34, 0.27, -1.0)); float m = distance(d, moon);
          c = mix(c, vec3(1.0, 0.86, 0.66), smoothstep(0.152, 0.148, m));
          c += vec3(1.0, 0.55, 0.4) * 0.35 * exp(-m * 5.0);
          // Long clouds in two flat tones.
          float cl = n(vec3(d.x * 3.2 + uT * 0.012, d.y * 15.0, d.z * 3.2)) * 0.65 + n(vec3(d.x * 8.0 + uT * 0.02, d.y * 34.0, d.z * 8.0)) * 0.35;
          float band = smoothstep(0.02, 0.1, y) * smoothstep(0.62, 0.2, y);
          c = mix(c, vec3(0.98, 0.62, 0.56), smoothstep(0.54, 0.57, cl) * band * 0.75);
          c = mix(c, vec3(1.0, 0.82, 0.68), smoothstep(0.64, 0.66, cl) * band * 0.8);
          float s = h(floor(d * 210.0)); float star = step(0.9965, s) * smoothstep(0.3, 0.7, y);
          c += star * 0.8;
          // Inside the void: deep violet, crowded stars and a turning ring of light.
          vec3 v = mix(vec3(0.02, 0.0, 0.07), vec3(0.16, 0.03, 0.36), n(d * 3.0 + uT * 0.05));
          v += step(0.988, h(floor(d * 150.0))) * vec3(0.8, 0.85, 1.0) * (0.5 + 0.5 * sin(uT * 3.0 + s * 40.0));
          float e = distance(d, normalize(vec3(0.0, 0.42, -1.0))); float a = atan(d.y - 0.4, d.x);
          v += vec3(0.75, 0.5, 1.0) * smoothstep(0.06, 0.0, abs(e - 0.34)) * (0.8 + 1.2 * n(vec3(cos(a + uT * 0.8) * 4.0, sin(a + uT * 0.8) * 4.0, uT)));
          v *= smoothstep(0.29, 0.31, e) * 0.98 + 0.02;
          gl_FragColor = vec4(mix(c * uDim, v, uNight), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const s = new T.Mesh(new T.SphereGeometry(300, 40, 24), m);
    s.renderOrder = -1;
    this.scene.add(s);
    return m;
  }

  private makeLand() {
    const rnd = seeded(77);
    const ground = new T.PlaneGeometry(260, 260, 90, 90).rotateX(-Math.PI / 2);
    const p = ground.getAttribute('position') as T.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const c = new T.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      // Flat where the game is played, rolling hills beyond.
      const far = clamp((Math.hypot(x, z + 14) - 44) / 60);
      p.setY(i, far * far * (9 + 7 * Math.sin(x * 0.07) + 6 * Math.cos(z * 0.06 + x * 0.03)) - 0.01);
      const path = Math.abs(x - Math.sin(z * 0.09) * 1.8) < 2.2 && z > -60;
      const patch = Math.sin(x * 0.31 + z * 0.17) + Math.sin(z * 0.43 - x * 0.21);
      c.set(path ? '#d8a07a' : patch > 0.5 ? '#c9923f' : patch < -0.7 ? '#7f9a4c' : '#a9a04a');
      c.multiplyScalar(0.92 + rnd() * 0.12);
      c.toArray(col, i * 3);
    }
    ground.setAttribute('color', new T.BufferAttribute(col, 3));
    const flat = ground.toNonIndexed();
    flat.computeVertexNormals();
    const land = new T.Mesh(flat, toon({ vertexColors: true }));
    land.receiveShadow = true;
    this.scene.add(land);

    // Distant peaks, and islands that hang in the air.
    const rock = toon({ vertexColors: true });
    for (let i = 0; i < 15; i++) {
      const a = -Math.PI * (0.08 + (i / 14) * 0.84);
      const d = 118 + rnd() * 20;
      const h = 20 + rnd() * 34;
      const m = new T.Mesh(meshOf(prism(6, 13 + rnd() * 10, 1 + rnd() * 2, h, rnd() * 3), i % 2 ? '#8a5a8f' : '#a0648c'), rock);
      m.position.set(Math.cos(a) * d, h / 2 - 2, Math.sin(a) * d);
      this.scene.add(m);
    }
    for (const [x, y, z, s] of [[-34, 21, -66, 5], [30, 27, -84, 7], [-11, 33, -104, 6], [52, 17, -62, 4]]) {
      const isle = new T.Group();
      const top = new T.Mesh(meshOf(prism(8, s, s * 1.04, s * 0.25), '#b9a04c'), rock);
      const under = new T.Mesh(meshOf(prism(8, s * 0.12, s, s * 1.3), '#8c5f86'), rock);
      under.position.y = -s * 0.77;
      const hut = new T.Mesh(meshOf(prism(4, s * 0.5, 0, s * 0.6, 0.6), '#d2452f'), rock);
      hut.position.y = s * 0.42;
      isle.add(top, under, hut);
      isle.position.set(x, y, z);
      this.scene.add(isle);
    }
  }

  private makeGrass() {
    const blade = new T.BufferGeometry();
    blade.setAttribute('position', new T.Float32BufferAttribute([-0.05, 0, 0, 0.05, 0, 0, 0, 1, 0], 3));
    blade.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    const mat = new T.MeshLambertMaterial({ side: T.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uT = clock;
      s.uniforms.uGust = this.gust;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; uniform vec4 uGust;').replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = position;
        vec3 root = instanceMatrix[3].xyz;
        float tip = position.y * position.y;
        vec2 wind = vec2(sin(uT * 1.7 + root.x * 0.4 + root.z * 0.3), cos(uT * 1.3 + root.z * 0.5)) * 0.16;
        vec2 away = root.xz - uGust.xy; float far = length(away) + 0.01;
        float wave = smoothstep(5.0, 0.0, abs(far - uGust.w * 26.0)) * exp(-uGust.w * 1.6) * uGust.z;
        wind += away / far * wave;
        transformed.xz += wind * tip; transformed.y *= 1.0 - min(0.7, wave * 0.5) * tip;`);
    };
    const rnd = seeded(5);
    const n = 7000;
    this.grass = new T.InstancedMesh(blade, mat, n);
    const m = new T.Matrix4();
    const q = new T.Quaternion();
    const c = new T.Color();
    for (let i = 0; i < n; i++) {
      let x = 0;
      let z = 0;
      do {
        x = (rnd() - 0.5) * 70;
        z = 5 - rnd() ** 1.4 * 62;
      } while (Math.abs(x - Math.sin(z * 0.09) * 1.8) < 2.1);
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), rnd() * 6);
      const s = 0.3 + rnd() * 0.5;
      m.compose(new T.Vector3(x, 0, z), q, new T.Vector3(1.3, s, 1));
      this.grass.setMatrixAt(i, m);
      this.grass.setColorAt(i, c.set(['#d9a441', '#c98a35', '#a8a84c', '#e2b85a', '#d0645a'][Math.floor(rnd() * 5)]));
    }
    this.grass.frustumCulled = false;
    this.grass.receiveShadow = true;
    this.scene.add(this.grass);
  }

  /** A point on screen, 0 to 1, as a direction from the eye. */
  toward(p: { x: number; y: number }) {
    return new T.Vector3(p.x * 2 - 1, 1 - p.y * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
  }
  /** A place in the world as a point on screen. `z` is negative behind the eye. */
  onScreen(p: T.Vector3) {
    const q = p.clone().project(this.camera);
    return { x: (q.x + 1) / 2, y: (1 - q.y) / 2, seen: q.z < 1 && Math.abs(q.x) < 1.3 && Math.abs(q.y) < 1.3 };
  }
}
