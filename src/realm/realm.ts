/**
 * The 3D world of the quest. It takes plain input (where the hand is, which technique was cast, which line
 * was drawn), runs the game and tells the page what happened. The page never touches three.js.
 */
import * as T from 'three';
import type { AudioEngine } from '../engine/audioEngine';
import { clamp, lerp, rand } from '../engine/math';
import type { ComboStyle, Palette, VfxKind } from '../engine/types';
import { Dondaru, Inkling, type Foe } from './foes';
import { Flashes, hexShield, fade, discard } from './glow';
import type { Dot } from './pinch';
import { Quest, type QuestView, type StageId } from './quest';
import { Rubble, type Block } from './rubble';
import { Sparks } from './sparks';
import { makeSpell, type Spell } from './spells';
import { View3d } from './view3d';
import { cottage, gate, pile, tower, tree, wall } from './village';

export interface Cast {
  id: string;
  vfx: VfxKind;
  palette: Palette;
  power: number;
  boost: number;
  ultimate: boolean;
  style?: ComboStyle;
  hits: number;
}
export type RealmEvent =
  | { type: 'damage'; amount: number; at: Dot; color: string; big: boolean }
  | { type: 'score'; gain: number; word: string; at: Dot }
  | { type: 'say'; text: string; sub: string; color: string; ms: number }
  | { type: 'end'; won: boolean };

export interface Strike {
  radius: number;
  speed: number;
  damage: number;
  color: string;
  /** 0 to 2: how much of the screen, the speakers and the ground it takes. */
  weight: number;
  dir?: T.Vector3;
  mark?: boolean;
  quiet?: boolean;
}

/** How far above the hand the sight sits, as a share of the screen. */
export const SIGHT = 0.2;

export class Realm {
  readonly view: View3d;
  readonly rubble: Rubble;
  readonly sparks: Sparks;
  readonly flashes: Flashes;
  readonly quest: Quest;
  private spells: Spell[] = [];
  private foes: Foe[] = [];
  private giant: Dondaru | null = null;
  private timers: { left: number; run: () => void }[] = [];

  /** Where the hand is on screen, 0 to 1. */
  aim: Dot = { x: 0.5, y: 0.5 };
  private hand = new T.Vector3();
  /** While true, real time runs slowly so the player can place a cut. */
  drawing = false;
  private line: { mesh: T.Mesh; age: number } | null = null;
  private stop = 0;
  private slow = { left: 0, to: 1 };
  private pace = 1;
  private shield: { mesh: T.Mesh; left: number } | null = null;
  private aura = 0;
  private check = 0;
  private wave = 0;

  static async create(canvas: HTMLCanvasElement, audio: AudioEngine, tell: (e: RealmEvent) => void, store: Storage | null) {
    await Rubble.load();
    return new Realm(canvas, audio, tell, store);
  }

  private constructor(canvas: HTMLCanvasElement, readonly audio: AudioEngine, private tell: (e: RealmEvent) => void, store: Storage | null) {
    this.view = new View3d(canvas);
    this.rubble = new Rubble(this.view.scene);
    this.sparks = new Sparks(this.view.scene);
    this.flashes = new Flashes(this.view.scene, this.view.camera);
    this.quest = new Quest(store);
    this.scenery('towers');
    this.view.update(0, 0.016, null);
  }

  /* ------------------------------ Stages ------------------------------ */

  start(stage: StageId) {
    this.quest.start(stage);
    this.scenery(stage);
    this.wave = 0;
    if (stage === 'giant') {
      this.giant = new Dondaru(this);
    }
  }
  menu() {
    this.quest.leave();
    this.scenery('towers');
  }
  /** Puts every stone back, for the playground. */
  rebuild() {
    this.scenery(this.quest.stage);
    this.sparks.burst(new T.Vector3(0, 2, -16), { count: 80, color: ['#ffd9a0', '#ffffff', '#ff8ad0'], speed: 14, size: 0.6, life: 1, spread: 9, gravity: -2 });
    this.audio.land('light', 0.8);
  }

  private sweep() {
    this.spells.forEach((s) => s.end());
    this.foes.forEach((f) => f.leave());
    this.giant?.leave();
    if (this.shield) discard(this.shield.mesh);
    this.shield = null;
    this.giant = null;
    this.spells = [];
    this.foes = [];
    this.timers = [];
    this.aura = this.stop = 0;
    this.slow.left = 0;
    this.view.nightGoal = this.view.darkGoal = 0;
    this.rubble.world.gravity = { x: 0, y: -14, z: 0 };
    this.rubble.clear();
    this.flashes.clear();
    this.sparks.clear();
  }

  private scenery(stage: StageId) {
    this.sweep();
    const r = this.rubble;
    if (stage === 'towers') {
      tower(r, -8.5, -15, { roof: 0, courses: 4 });
      tower(r, 0.6, -21, { roof: 1, courses: 6, storeys: 3 });
      tower(r, 9.2, -16, { roof: 2, courses: 4 });
      pile(r, -3.4, -9.5, 3);
      pile(r, 4.8, -10.5, 3);
      gate(r, 0, -13.5);
    } else if (stage === 'imps') {
      gate(r, 0, -17);
      cottage(r, -8, -17, 0.4, 0);
      cottage(r, 8.4, -18, -0.4, 1);
      tower(r, 0, -26, { roof: 2, courses: 4, goal: false });
      pile(r, -4, -11, 3);
      pile(r, 4.4, -11.5, 3);
    } else if (stage === 'giant') {
      gate(r, -9.5, -15, 0.5);
      gate(r, 9.5, -15, -0.5);
      wall(r, -7.5, -10.5, 6, 0.25);
      wall(r, 7.5, -10.5, 6, -0.25);
      tower(r, -13, -27, { roof: 0, goal: false });
      tower(r, 13, -27, { roof: 2, goal: false });
    } else {
      tower(r, -9, -17, { roof: 0, goal: false });
      tower(r, 9.5, -18, { roof: 1, goal: false });
      tower(r, 0, -28, { roof: 2, courses: 7, storeys: 3, goal: false });
      cottage(r, -3.6, -17, 0.5, 2);
      cottage(r, 3.6, -14, -0.4, 0);
      pile(r, -5.2, -9.5, 4);
      pile(r, 5.6, -9.5, 4);
      gate(r, 0, -11);
    }
    for (const [x, z, s] of [[-13.5, -13, 1.25], [-15, -21, 1.5], [14, -13, 1.3], [16, -22, 1.5], [-5.4, -26, 1.3], [6.4, -27, 1.4], [-11.5, -8, 1], [12, -8.5, 1]]) tree(r, x, z, s);
    // Woods too far off to break.
    this.far ??= this.woods();
  }
  private far: T.Object3D | null = null;
  private woods() {
    const g = new T.Group();
    const cone = new T.ConeGeometry(2.4, 6, 7).translate(0, 4, 0);
    const m = new T.InstancedMesh(cone, new T.MeshLambertMaterial({ flatShading: true }), 90);
    const q = new T.Matrix4();
    const colors = ['#d9643f', '#c24a55', '#e09a3e', '#a84a68'];
    for (let i = 0; i < 90; i++) {
      const side = i % 2 ? 1 : -1;
      const z = rand(-75, -6);
      q.makeScale(rand(0.8, 1.6), rand(0.8, 1.7), rand(0.8, 1.6)).setPosition(i % 5 ? side * rand(21, 46) : rand(-40, 40), 0, i % 5 ? z : rand(-80, -44));
      m.setMatrixAt(i, q);
      m.setColorAt(i, new T.Color(colors[i % 4]));
    }
    g.add(m);
    this.view.scene.add(g);
    return g;
  }

  get fighting() {
    return this.quest.phase === 'playing' && this.quest.stage !== 'playground';
  }
  addFoe(f: Foe) {
    this.foes.push(f);
  }

  /* ------------------------------ What the player does ------------------------------ */

  /** Starts a technique in the hand. It answers on this very frame, then grows until it is let go. */
  cast(c: Cast): Spell {
    for (const s of this.spells) s.release();
    const s = makeSpell(this, { ...c, boost: c.boost * (this.aura > 0 && c.power ? 1.4 : 1) });
    this.spells.push(s);
    s.update(0.0001);
    return s;
  }

  /** A streak of light on the glass from one point on screen to another, thin at both ends. */
  private ribbon(a: Dot, b: Dot, width: number) {
    const steps = 24;
    const pos: number[] = [];
    const idx: number[] = [];
    const eye = this.view.camera.position;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (-(b.y - a.y) / len) * width;
    const ny = ((b.x - a.x) / len) * width * this.view.camera.aspect;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const w = Math.sin(k * Math.PI) ** 0.6;
      for (const s of [-1, 1]) {
        const p = this.view.toward({ x: lerp(a.x, b.x, k) + nx * w * s, y: lerp(a.y, b.y, k) + ny * w * s }).multiplyScalar(1.2).add(eye);
        pos.push(p.x, p.y, p.z);
      }
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color('#d8fbff').multiplyScalar(2.4), side: T.DoubleSide, depthTest: false, transparent: true, blending: T.AdditiveBlending }));
    m.renderOrder = 9;
    m.frustumCulled = false;
    return m;
  }

  /** Shows the line while it is drawn. Points are on screen, 0 to 1. */
  draw(path: Dot[] | null) {
    if (this.line) {
      discard(this.line.mesh);
      this.line = null;
    }
    this.drawing = !!path && path.length > 1;
    if (!path || path.length < 2) return;
    const a = path[0];
    const b = path[path.length - 1];
    const eye = this.view.camera.position;
    const m = this.ribbon(a, b, 0.007);
    this.view.scene.add(m);
    this.line = { mesh: m, age: 0 };
    const tip = this.view.toward(b).multiplyScalar(1.6).add(eye);
    this.sparks.burst(tip, { count: 2, color: ['#ffffff', '#7df6ff'], speed: 1.4, size: 0.05, life: 0.3, spread: 0.02 });
  }

  /** Cuts everything along the line, near and far. */
  cut(a: Dot, b: Dot): number {
    this.draw(null);
    const eye = this.view.camera.position.clone();
    const da = this.view.toward(a);
    const db = this.view.toward(b);
    const n = new T.Vector3().crossVectors(da, db).normalize();
    if (n.lengthSq() < 0.5) return 0;
    if (n.y < 0 || (Math.abs(n.y) < 0.05 && n.x < 0)) n.negate();
    const along = db.clone().sub(da).normalize();
    const reach = 46;
    this.flashes.blade([eye.clone().addScaledVector(da, 1.4), eye.clone().addScaledVector(db, 1.4), eye.clone().addScaledVector(db, reach), eye.clone().addScaledVector(da, reach)], '#9ff4ff');
    const hits = this.slash(n, n.dot(eye), along, (p, r) => this.onLine(p, r, a, b));
    // The stroke itself: it overshoots the hand and closes like an eye.
    const over = (p: Dot, q: Dot): Dot => ({ x: p.x + (p.x - q.x) * 0.35, y: p.y + (p.y - q.y) * 0.35 });
    for (const [width, life, color] of [[0.03, 0.26, '#35d8ff'], [0.014, 0.32, '#ffffff']] as const) {
      const wide = this.ribbon(over(a, b), over(b, a), width);
      const thin = this.ribbon(over(a, b), over(b, a), 0.0004).geometry.getAttribute('position');
      const now = wide.geometry.getAttribute('position') as T.BufferAttribute;
      const full = Float32Array.from(now.array);
      wide.material.color.set(color).multiplyScalar(1.6);
      this.flashes.pass(wide, life, (k) => {
        for (let i = 0; i < full.length; i++) now.array[i] = lerp(full[i], thin.array[i], k * k);
        now.needsUpdate = true;
        wide.material.opacity = 1 - k ** 3;
      });
    }
    this.audio.slash(hits > 0);
    this.view.impact('split', hits ? 1 : 0.4);
    if (hits) {
      // The world holds its breath before the pieces come apart.
      this.freeze(0.2);
      this.view.impact('white', 0.28);
      this.view.shake(0.45);
      const mid = this.view.onScreen(eye.clone().addScaledVector(da.clone().add(db).normalize(), 18));
      this.scoreAt(20 * Math.min(hits, 12), mid, hits > 7 ? 'CLEAN CUT' : 'CUT');
    }
    return hits;
  }

  /** True when something of radius `r` at `p` is covered by the drawn line on screen. */
  private onLine(p: T.Vector3, r: number, a: Dot, b: Dot) {
    const s = this.view.onScreen(p);
    if (!s.seen) return false;
    const aspect = this.view.camera.aspect;
    const size = r / (p.distanceTo(this.view.camera.position) * 2 * Math.tan((this.view.camera.fov * Math.PI) / 360));
    const [ax, bx, px] = [a.x * aspect, b.x * aspect, s.x * aspect];
    const [dx, dy] = [bx - ax, b.y - a.y];
    const l2 = dx * dx + dy * dy || 1;
    const k = ((px - ax) * dx + (s.y - a.y) * dy) / l2;
    const over = (size + 0.03) / Math.sqrt(l2);
    if (k < -over || k > 1 + over) return false;
    return Math.abs((px - ax) * dy - (s.y - a.y) * dx) / Math.sqrt(l2) < size * 1.05;
  }

  /** Cuts blocks and foes by a plane, wherever `touches` says so. */
  slash(n: T.Vector3, d: number, along: T.Vector3, touches: (p: T.Vector3, r: number) => boolean, color = '#8ff2ff'): number {
    let hits = 0;
    for (const f of this.foes.slice()) {
      if (f.dead || !touches(f.pos, f.r)) continue;
      f.cut(n, d, along);
      hits++;
    }
    const houses = new Set<Block['house']>();
    const split: { above: Block; below: Block }[] = [];
    for (const b of this.rubble.blocks.slice()) {
      if (b.gone || hits > 90 || Math.abs(n.dot(b.mesh.position) - d) > b.radius || !touches(b.mesh.position, b.radius)) continue;
      const two = this.rubble.split(b, n, d);
      if (!two) continue;
      hits++;
      if (two.below) this.flashes.seam(two.seam, two.below.mesh, color);
      if (two.above && two.below) split.push({ above: two.above, below: two.below });
      if (two.below?.house) houses.add(two.below.house);
      if (hits < 14) this.sparks.burst(b.mesh.position, { count: 7, color: ['#ffffff', color, '#ffd9a0'], speed: 9, size: 0.16, life: 0.4, dir: along, aim: 0.6 });
    }
    // The whole part above the line slides off as one, downhill along the cut.
    const slide = new T.Vector3(0, -1, 0).addScaledVector(n, n.y);
    if (slide.length() < 0.22) slide.copy(along).setY(0);
    slide.normalize().multiplyScalar(3.4).addScaledVector(n, 1.7);
    const lift = (b: Block) => this.rubble.push(b, slide);
    for (const h of houses) for (const b of h!.blocks) if (n.dot(b.mesh.position) - d > 0.01 && !split.some((s) => s.below === b)) lift(b);
    for (const s of split) if (!s.above.house) lift(s.above);
    return hits;
  }

  /* ------------------------------ What spells need ------------------------------ */

  /** Where the hand is in the world. `lift` raises it off the palm, as a share of the screen. */
  palm(depth = 3, lift = 0): T.Vector3 {
    return this.view.toward({ x: this.aim.x, y: this.aim.y - lift }).multiplyScalar(depth).add(this.view.camera.position);
  }
  /** Where on screen a technique will land: a little above the hand, so the hand never hides it. */
  get sight(): Dot {
    return { x: this.aim.x, y: Math.max(0.06, this.aim.y - SIGHT) };
  }
  get handAt() {
    return this.hand;
  }

  /** What a point on screen, normally the sight, points at: a foe close to the line of sight first, then whatever is there. */
  target(on: Dot = this.sight): { at: T.Vector3; foe: Foe | null } {
    const eye = this.view.camera.position;
    const dir = this.view.toward(on);
    let best: Foe | null = null;
    let least = 0.16;
    for (const f of this.foes) {
      if (f.dead || f.hidden) continue;
      const to = f.pos.clone().sub(eye);
      const far = to.length();
      const off = Math.max(0, to.angleTo(dir) - Math.atan(f.r / far) * 0.7) + far * 0.0006;
      if (off < least) {
        least = off;
        best = f;
      }
    }
    if (best) return { at: best.pos.clone(), foe: best };
    const hit = this.rubble.ray(eye.clone().addScaledVector(dir, 2.5), dir, 70);
    return { at: eye.clone().addScaledVector(dir, hit ? hit.distance + 2.5 : 46), foe: null };
  }
  foesNear(at: T.Vector3, radius: number) {
    return this.foes.filter((f) => !f.dead && f.pos.distanceTo(at) < radius + f.r).sort((a, b) => a.pos.distanceTo(at) - b.pos.distanceTo(at));
  }

  /** The one place where force, damage, light, sound and camera come together. */
  strike(at: T.Vector3, s: Strike) {
    const hit = new Set<string>();
    for (const f of this.foesNear(at, s.radius)) {
      if (f.dead) continue;
      const share = hit.has(f.group) ? 0.3 : 1;
      hit.add(f.group);
      const dir = s.dir?.clone() ?? f.pos.clone().sub(at).setY(0).normalize().lerp(new T.Vector3(0, 0.2, -1), 0.6).normalize();
      f.hit(Math.round(s.damage * share), f.pos.clone().lerp(at, 0.4), s.color, dir);
    }
    const moved = this.rubble.blast(at, s.radius, s.speed, s.dir);
    const near = clamp(1.25 - at.distanceTo(this.view.camera.position) / 70, 0.4, 1);
    if (moved) this.scoreAt(8 * Math.min(moved, 20), this.view.onScreen(at), '');
    if (s.quiet) return;
    const w = s.weight;
    this.view.shake(clamp(w * 0.72 * near, 0, 1.3));
    this.view.impact('split', w * 0.9);
    if (w > 0.7) this.view.impact('rush', w * 0.4, this.view.onScreen(at));
    this.freeze(0.03 + w * 0.05);
    this.flashes.lamp(at, s.color, 60 * w, 0.35 + w * 0.2);
    this.flashes.boom(at, s.color, s.radius * 0.85, 0.42 + w * 0.2);
    this.flashes.star(at, s.color, s.radius * 1.15, 0.16 + w * 0.08, w > 1 ? 8 : 6);
    this.flashes.shock(at, s.color, s.radius * 1.5, 0.3 + w * 0.16);
    if (at.y < s.radius) this.flashes.ring(at.clone().setY(0.15), s.color, s.radius * 2.1, 0.45 + w * 0.2);
    this.sparks.burst(at, { count: 26 + w * 44, color: [s.color, '#ffffff', s.color], speed: 12 + w * 12, size: 0.3 + w * 0.16, life: 0.55 + w * 0.2, dir: s.dir, aim: 0.35 });
    this.sparks.burst(at, { count: 7 + w * 12, color: ['#d8b4a0', '#9c86a8', '#f0d0b8'], speed: 6 + w * 5, size: 1.4 + w * 0.9, life: 1, shape: 'dust', spread: s.radius * 0.35 });
    if (moved) {
      this.sparks.burst(at, { count: Math.min(30, moved * 3), color: ['#8b83a8', '#d2452f', '#7a4a3a', '#ffd08a'], speed: 11 + w * 6, size: 0.24, life: 1.1, shape: 'chip', spread: s.radius * 0.4 });
      this.audio.crumble(Math.min(12, moved));
    }
    this.view.blow(at, 0.6 + w);
    if (s.mark !== false && at.y < 2.5) this.flashes.mark(at, s.radius * 1.1);
  }

  /** Breaks one block into a few pieces. */
  shatterBlock(b: Block, cuts = 2) {
    let parts = [b];
    for (let i = 0; i < cuts; i++) {
      const next: Block[] = [];
      for (const p of parts) {
        const n = new T.Vector3().randomDirection();
        const two = p.gone ? null : this.rubble.split(p, n, n.dot(p.mesh.position));
        if (two) next.push(...[two.above, two.below].filter((x): x is Block => !!x));
        else if (!p.gone) next.push(p);
      }
      parts = next;
    }
    for (const p of parts) this.rubble.push(p, new T.Vector3().randomDirection().multiplyScalar(3), 8);
  }

  freeze(seconds: number) {
    this.stop = Math.max(this.stop, seconds);
  }
  slowmo(seconds: number, to = 0.3) {
    this.slow = { left: seconds, to };
  }
  later(seconds: number, run: () => void) {
    this.timers.push({ left: seconds, run });
  }
  say(text: string, sub: string, color: string, ms: number) {
    this.tell({ type: 'say', text, sub, color, ms });
  }
  empower(seconds: number) {
    this.aura = seconds;
  }
  get empowered() {
    return this.aura > 0;
  }
  guard(seconds: number, main: string, core: string) {
    if (!this.shield) {
      const mesh = hexShield(main, core);
      this.view.scene.add(mesh);
      this.shield = { mesh, left: seconds };
    } else this.shield.left = seconds;
  }
  get shielded() {
    return !!this.shield && this.shield.left > 0.05;
  }

  /* ------------------------------ What foes report ------------------------------ */

  damaged(amount: number, at: T.Vector3, color: string, big: boolean) {
    const s = this.view.onScreen(at);
    if (s.seen) this.tell({ type: 'damage', amount: Math.round(amount), at: { x: s.x + rand(-0.03, 0.03), y: s.y - 0.04 }, color, big });
    this.quest.hit(Math.round(amount));
  }
  private scoreAt(points: number, at: Dot, word: string) {
    const gain = this.quest.hit(points);
    if (word) this.tell({ type: 'score', gain, word, at });
  }
  scored(points: number, at: T.Vector3, word: string) {
    this.scoreAt(points, this.view.onScreen(at), word);
  }
  /** One step toward winning the stage. Returns true when it was the last. */
  goal(points: number, at: T.Vector3, word: string): boolean {
    this.scored(points, at, word);
    if (!this.quest.advance()) return false;
    this.freeze(0.12);
    this.slowmo(1.8, 0.25);
    this.view.impact('rush', 0.8, this.view.onScreen(at));
    for (const f of this.foes) if (!f.dead && f.group !== 'giant') f.leave();
    this.later(0.9, () => this.tell({ type: 'end', won: true }));
    return true;
  }
  deflected(at: T.Vector3) {
    this.audio.clang();
    this.freeze(0.08);
    this.view.shake(0.4);
    this.flashes.star(at, '#FFC83D', 3, 0.25);
    this.flashes.ring(at, '#FFC83D', 3.5, 0.4, new T.Vector3(0, 0, 1));
    this.sparks.burst(at, { count: 40, color: ['#FFC83D', '#ffffff'], speed: 16, size: 0.22, life: 0.5, dir: new T.Vector3(0, 0.2, -1), aim: 0.4 });
    this.scored(80, at, 'RETURNED');
    if (this.shield) (this.shield.mesh.scale as T.Vector3).multiplyScalar(1.16);
  }
  playerHit(at: T.Vector3, blockable = false) {
    if (blockable && this.shielded) return this.deflected(this.palm(3));
    if (!this.quest.hurt()) return;
    this.view.hurt();
    this.view.shake(1.1);
    this.view.recoil(-0.9);
    this.view.impact('split', 1.6);
    this.freeze(0.07);
    this.audio.ouch();
    this.sparks.burst(at.clone().lerp(this.view.camera.position, 0.1), { count: 24, color: ['#ff3050', '#1b1030'], speed: 8, size: 0.2, life: 0.5, shape: 'chip' });
    if (this.quest.phase === 'lost') {
      this.slowmo(1.6, 0.2);
      this.later(0.5, () => this.tell({ type: 'end', won: false }));
    }
  }

  /* ------------------------------ Frame ------------------------------ */

  update(real: number, aim: Dot | null) {
    const dtReal = Math.min(real, 0.05);
    if (aim) {
      const k = 1 - Math.exp(-dtReal * 26);
      this.aim = { x: lerp(this.aim.x, aim.x, k), y: lerp(this.aim.y, aim.y, k) };
    }
    let goal = 1;
    if (this.drawing) goal = 0.14;
    if (this.slow.left > 0) {
      this.slow.left -= dtReal;
      goal = Math.min(goal, this.slow.to);
    }
    this.pace = lerp(this.pace, goal, 1 - Math.exp(-dtReal * (goal < this.pace ? 22 : 7)));
    let dt = dtReal * this.pace;
    if (this.stop > 0) {
      this.stop -= dtReal;
      dt = 0;
    }

    this.quest.tick(dt);
    // Lists change while they run: a callback may end the stage and sweep everything away.
    const due = this.timers.filter((t) => (t.left -= dt) <= 0);
    if (due.length) {
      this.timers = this.timers.filter((t) => t.left > 0);
      for (const t of due) t.run();
    }
    this.aura = Math.max(0, this.aura - dt);
    this.view.glowEdge.amount = lerp(this.view.glowEdge.amount, this.aura > 0 ? 0.5 : 0, 1 - Math.exp(-dtReal * 6));

    this.view.darkGoal = 0;
    this.view.nightGoal = 0;
    this.hand.copy(this.palm());
    for (const s of this.spells.slice()) s.update(dt);
    this.spells = this.spells.filter((s) => !s.dead);
    if (dt > 0) {
      this.giant?.update(dt);
      for (const f of this.foes.slice()) if (!f.dead) f.update(dt);
      this.foes = this.foes.filter((f) => !f.dead);
      this.rubble.step(dt);
    }
    this.sparks.update(dt);
    this.flashes.update(dt);
    if (this.aura > 0 && Math.random() < 0.5) this.sparks.burst(this.palm(2.4).add(new T.Vector3(rand(-1.6, 1.6), -1, 0)), { count: 2, color: ['#FFD600', '#fff7c0'], speed: 3, size: 0.12, life: 0.6, gravity: -9, dir: new T.Vector3(0, 1, 0), aim: 0.9 });
    this.holdShield(dt);
    this.direct(dt);
    this.view.update(dt, dtReal, this.aim);
  }

  private holdShield(dt: number) {
    const s = this.shield;
    if (!s) return;
    s.left -= dt;
    if (s.left <= 0) {
      discard(s.mesh);
      this.shield = null;
      return;
    }
    s.mesh.position.copy(this.view.camera.position).add(this.view.camera.getWorldDirection(new T.Vector3()).multiplyScalar(2.6));
    s.mesh.quaternion.copy(this.view.camera.quaternion);
    s.mesh.scale.lerp(new T.Vector3(2.7, 2.1, 1), 1 - Math.exp(-dt * 12));
    fade(s.mesh, Math.min(1, s.left * 3) * 0.8);
  }

  /** Runs the stage: counts fallen towers and sends in inklings. */
  private direct(dt: number) {
    this.check -= dt;
    if (this.check > 0 || this.quest.phase !== 'playing') return;
    this.check = 0.15;
    for (const h of this.rubble.houses) {
      if (h.down || !h.goal || this.rubble.ruin(h) < 0.4) continue;
      h.down = true;
      this.audio.thump(1.2);
      this.view.shake(0.7);
      if (this.goal(500, h.at.clone().setY(4), 'TOWER DOWN')) break;
    }
    if (this.quest.stage === 'imps') {
      const flying = this.foes.filter((f) => f instanceof Inkling).length;
      const left = this.quest.total - this.quest.done - flying;
      if (flying <= 1 && left > 0) {
        const n = Math.min(left, 3 + this.wave++);
        for (let i = 0; i < n; i++) {
          const x = (i - (n - 1) / 2) * Math.min(4.4, 17 / n);
          this.addFoe(new Inkling(this, new T.Vector3(x + rand(-1, 1), rand(3, 7.5), rand(-19, -10)), new T.Vector3(x * 3, 16, -45)));
        }
      }
    }
  }

  questView(): QuestView {
    return this.quest.view(this.giant?.health() ?? [], false);
  }
  render() {
    this.view.render();
  }
  dispose() {
    this.sweep();
    this.rubble.world.free();
    this.view.dispose();
  }
}
