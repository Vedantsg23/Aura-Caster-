/** What fights back: ink balls, boulders, inklings and Dondaru, the Stacked Giant. */
import * as T from 'three';
import { clamp, easeOutBack, lerp, pick, rand } from '../engine/math';
import type { Realm } from './realm';
import { meshOf, toon } from './rubble';
import { box, frustum, prism, type Solid } from './solid';

export interface Foe {
  readonly pos: T.Vector3;
  readonly r: number;
  /** A blast hurts the nearest member of a group the most. */
  readonly group: string;
  dead: boolean;
  /** Not worth aiming at right now. */
  hidden?: boolean;
  frozen: number;
  update(dt: number): void;
  hit(damage: number, at: T.Vector3, color: string, dir?: T.Vector3): void;
  /** The player's line passed through it. */
  cut(n: T.Vector3, d: number, along: T.Vector3): void;
  leave(): void;
}

const INK = '#1b1030';
const plain = toon({ vertexColors: true });
const flatInk = toon({ color: INK });
const white = new T.MeshBasicMaterial({ color: '#fff8ea' });
const black = new T.MeshBasicMaterial({ color: '#120a1c' });
const ball = new T.SphereGeometry(1, 18, 14);

/* ------------------------------ Things thrown at the player ------------------------------ */

abstract class Missile implements Foe {
  readonly pos = new T.Vector3();
  readonly group = 'missile';
  dead = false;
  frozen = 0;
  protected body = new T.Group();
  private t = 0;
  private from: T.Vector3;
  private back = false;
  private last = new T.Vector3();

  constructor(protected realm: Realm, from: T.Vector3, readonly r: number, private seconds: number, private arc: number, private owner: Foe | null) {
    this.from = from.clone();
    this.pos.copy(from);
    realm.view.scene.add(this.body);
  }
  update(dt: number) {
    this.t += dt / this.seconds;
    const eye = this.realm.view.eye;
    const k = clamp(this.t);
    // It is thrown at where the player stands and steers for a while. A step aside at the end makes it miss.
    if (k < 0.62) this.last.copy(eye).add(new T.Vector3(0, -0.4, 0));
    const goal = this.back ? (this.owner?.pos ?? this.from) : this.last;
    this.pos.lerpVectors(this.from, goal, k);
    this.pos.y += Math.sin(k * Math.PI) * this.arc;
    this.body.position.copy(this.pos);
    this.body.rotation.x += dt * 5;
    this.body.rotation.z += dt * 2.3;
    this.trail();
    const near = this.pos.distanceTo(eye);
    if (this.back) {
      if (k >= 1) {
        this.leave();
        this.realm.strike(this.pos, { radius: 3, speed: 12, damage: 55, color: '#FFC83D', weight: 0.9 });
      }
    } else if (this.realm.shielded && near < 5) this.reflect();
    else if (k >= 1) {
      this.leave();
      if (near < 1.9) return this.realm.playerHit(this.pos);
      this.shatter(new T.Vector3(0, 1, 0));
      this.realm.scored(40, this.pos, 'DODGED');
    }
  }
  /** Sends it home. */
  reflect() {
    this.back = true;
    this.t = 0;
    this.from.copy(this.pos);
    this.seconds *= 0.42;
    this.arc = 0.5;
    this.realm.deflected(this.pos);
  }
  protected abstract trail(): void;
  protected abstract shatter(dir: T.Vector3): void;
  hit(_: number, __: T.Vector3, ___: string, dir = this.realm.view.way(0, 0.3, -1)) {
    if (this.dead) return;
    this.leave();
    this.shatter(dir);
    this.realm.scored(60, this.pos, 'SMASH');
  }
  cut(n: T.Vector3, d: number, along: T.Vector3) {
    if (this.dead) return;
    this.leave();
    this.halve(n, d, along);
    this.realm.scored(90, this.pos, 'SLICED');
  }
  protected halve(_n: T.Vector3, _d: number, along: T.Vector3) {
    this.shatter(along);
  }
  leave() {
    this.dead = true;
    this.body.removeFromParent();
  }
}

export class InkBall extends Missile {
  constructor(realm: Realm, from: T.Vector3, owner: Foe | null) {
    super(realm, from, 0.75, 2.1, 1.6, owner);
    const m = new T.Mesh(ball, flatInk);
    m.scale.setScalar(0.38);
    this.body.add(m);
  }
  protected trail() {
    this.realm.sparks.burst(this.pos, { count: 1, color: ['#4a2a9a', '#ff5c8a'], speed: 0.6, size: 0.5, life: 0.4, shape: 'dust' });
  }
  protected shatter(dir: T.Vector3) {
    this.realm.sparks.burst(this.pos, { count: 26, color: [INK, '#4a2a9a', '#ff5c8a'], speed: 9, size: 0.3, life: 0.7, shape: 'chip', dir, aim: 0.4 });
    this.realm.audio.pop();
  }
}

export class Boulder extends Missile {
  private solid: Solid = prism(7, 0.95, 0.8, 1.5, rand(0, 3));
  constructor(realm: Realm, from: T.Vector3, owner: Foe | null) {
    super(realm, from, 1.25, 2.25, 4.2, owner);
    const m = new T.Mesh(meshOf(this.solid, '#8b83a8'), plain);
    m.castShadow = true;
    this.body.add(m);
  }
  protected trail() {
    this.realm.sparks.burst(this.pos, { count: 1, color: ['#ffb27a', '#b88'], speed: 0.8, size: 0.9, life: 0.5, shape: 'dust' });
  }
  private piece(dir: T.Vector3) {
    const b = this.realm.rubble.add(this.solid, this.pos, { stuff: 'stone', color: '#8b83a8', turn: this.body.quaternion.clone(), loose: true });
    if (b) this.realm.rubble.push(b, dir.clone().multiplyScalar(13), 9);
    return b;
  }
  protected shatter(dir: T.Vector3) {
    const b = this.piece(dir);
    if (b) this.realm.shatterBlock(b, 3);
    this.realm.sparks.burst(this.pos, { count: 26, color: ['#cbc3e0', '#8b83a8'], speed: 11, size: 0.24, life: 0.9, shape: 'chip' });
    this.realm.audio.crumble(6);
  }
  protected halve(n: T.Vector3, d: number) {
    const b = this.piece(this.realm.view.way(0, 0.1, 0.12));
    const parts = b && this.realm.rubble.split(b, n, d);
    if (parts?.above) this.realm.rubble.push(parts.above, n.clone().multiplyScalar(6), 5);
    if (parts?.below) this.realm.rubble.push(parts.below, n.clone().multiplyScalar(-6), 5);
    if (parts?.below) this.realm.flashes.seam(parts.seam, parts.below.mesh, '#ff9a5a');
    this.realm.sparks.burst(this.pos, { count: 30, color: ['#ffd9a0', '#ff8a4a'], speed: 10, size: 0.3, life: 0.5 });
  }
}

/* ------------------------------ Inklings ------------------------------ */

/** A drop of ink in a folded paper hat. */
export class Inkling implements Foe {
  readonly pos = new T.Vector3();
  readonly r = 0.95;
  readonly group: string;
  dead = false;
  frozen = 0;
  private g = new T.Group();
  private hat: T.Mesh;
  private wings: T.Mesh[] = [];
  private t = rand(0, 9);
  private hp = 34;
  private born = 0;
  private flash = 0;
  private shot = rand(3, 6.5);
  private windup = 0;
  private static hatShape = prism(4, 0.62, 0, 0.7, Math.PI / 4);

  constructor(private realm: Realm, private home: T.Vector3, from: T.Vector3, private counts = true) {
    this.group = `inkling-${Math.random()}`;
    this.pos.copy(from);
    const body = new T.Mesh(ball, flatInk);
    body.scale.set(0.62, 0.7, 0.62);
    body.castShadow = true;
    this.g.add(body);
    for (const s of [-1, 1]) {
      const eye = new T.Mesh(ball, white);
      eye.scale.set(0.17, 0.23, 0.08);
      eye.position.set(s * 0.22, 0.1, 0.56);
      const dot = new T.Mesh(ball, black);
      dot.scale.set(0.08, 0.12, 0.05);
      dot.position.set(s * 0.2, 0.08, 0.63);
      const wing = new T.Mesh(meshOf(frustum(0.9, 0.05, 0.5, 0.3, 0.05), '#fff1dc'), plain);
      wing.position.set(s * 0.75, 0.05, -0.1);
      this.wings.push(wing);
      this.g.add(eye, dot, wing);
    }
    this.hat = new T.Mesh(meshOf(Inkling.hatShape, pick(['#ff5c8a', '#fff1dc', '#4fd1c5', '#ffb03c'])), plain);
    this.hat.position.y = 0.85;
    this.g.add(this.hat);
    realm.view.scene.add(this.g);
  }

  update(dt: number) {
    if (this.frozen > 0) {
      this.frozen -= dt;
      this.g.rotation.y += dt * 0.6;
      this.pos.y += dt * 0.5;
      this.g.position.copy(this.pos);
      return;
    }
    this.t += dt;
    this.born += dt;
    const k = 1 - Math.exp(-dt * 2.2);
    const goal = this.home.clone().add(new T.Vector3(Math.sin(this.t * 0.9) * 2.4, Math.sin(this.t * 1.7) * 0.7, Math.cos(this.t * 0.7) * 1.4));
    // They keep up with a player who walks away, unless they guard a place.
    const eye = this.realm.view.eye;
    const off = new T.Vector3(eye.x - this.home.x, 0, eye.z - this.home.z);
    if (this.counts && off.length() > 26) this.home.addScaledVector(off.normalize(), dt * 7);
    this.pos.lerp(goal, k);
    this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (0.5 + 0.7 * Math.sin(this.t * 19))));
    this.g.lookAt(this.realm.view.eye);
    this.shot -= dt;
    if (this.shot < 0.55 && this.shot > 0) this.windup = lerp(this.windup, 1, k * 3);
    else this.windup *= Math.exp(-dt * 9);
    if (this.shot <= 0 && this.realm.fighting && eye.distanceTo(this.pos) < 34) {
      this.shot = rand(5, 9);
      this.realm.addFoe(new InkBall(this.realm, this.pos, this));
      this.realm.audio.spit();
    }
    this.flash = Math.max(0, this.flash - dt * 5);
    this.g.position.copy(this.pos);
    const s = easeOutBack(clamp(this.born * 2.5)) * (1 + this.windup * 0.28 + this.flash * 0.3);
    this.g.scale.set(s * (1 + this.windup * 0.15), s * (1 - this.windup * 0.12), s);
  }

  hit(damage: number, at: T.Vector3, color: string, dir = this.realm.view.way(0, 0.5, -1)) {
    if (this.dead) return;
    this.hp -= damage;
    this.flash = 1;
    this.pos.addScaledVector(dir, 1.2);
    this.realm.damaged(damage, this.pos, color, this.hp <= 0);
    if (this.hp <= 0) this.burst(dir, at);
  }
  cut(_n: T.Vector3, _d: number, along: T.Vector3) {
    this.hit(99, this.pos, '#ffffff', along);
  }
  private burst(dir: T.Vector3, _at: T.Vector3) {
    this.leave();
    const { sparks, rubble, audio } = this.realm;
    sparks.burst(this.pos, { count: 40, color: [INK, '#3b2380', '#7c5cff'], speed: 12, size: 0.42, life: 0.8, shape: 'chip', dir, aim: 0.3 });
    sparks.burst(this.pos, { count: 14, color: ['#ff8ad0', '#ffffff'], speed: 9, size: 0.4, life: 0.4 });
    this.realm.flashes.mark(this.pos, 1.6, '#1b1030');
    // The hat outlives its owner.
    const hat = rubble.add(Inkling.hatShape, this.pos.clone().add(new T.Vector3(0, 0.8, 0)), { stuff: 'leaf', color: '#fff1dc', loose: true });
    if (hat) rubble.push(hat, new T.Vector3(dir.x * 3, 7, dir.z * 3), 14);
    audio.pop();
    if (this.counts) this.realm.goal(150, this.pos, 'POP');
    else this.realm.scored(100, this.pos, 'POP');
  }
  leave() {
    this.dead = true;
    this.g.removeFromParent();
  }
}

/* ------------------------------ Dondaru ------------------------------ */

const LAYER = 1.75;
const HP = 160;
const COATS = ['#2f8f8a', '#6a4bc0', '#e0a02e', '#d2452f'];

/** One slab of the giant. Knock it out sideways and everything above it drops. */
class Slab implements Foe {
  readonly pos = new T.Vector3();
  readonly r = 2.3;
  readonly group = 'giant';
  dead = false;
  frozen = 0;
  hp = HP;
  readonly solid: Solid;
  readonly g = new T.Group();
  readonly body: T.Mesh;
  private rb: ReturnType<Realm['rubble']['puppet']>;
  y = 0;
  fall = 0;
  squash = 0;
  flash = 0;
  jolt = new T.Vector3();

  constructor(private boss: Dondaru, readonly index: number, readonly head: boolean) {
    this.solid = head ? prism(12, 2.2, 1.75, 2.5) : prism(12, 2.5 - index * 0.08, 2.44 - index * 0.08, LAYER - 0.06);
    const color = head ? '#f3dfc1' : COATS[index % 4];
    this.body = new T.Mesh(meshOf(this.solid, color), toon({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0 }));
    this.body.castShadow = this.body.receiveShadow = true;
    this.g.add(this.body);
    if (head) this.face();
    else this.trim(color);
    boss.realm.view.scene.add(this.g);
    this.rb = boss.realm.rubble.puppet(this.solid);
    this.y = 14 + index * 4;
    this.g.rotation.order = 'YXZ';
  }
  private part(s: Solid, color: string, x: number, y: number, z: number, rz = 0) {
    const m = new T.Mesh(meshOf(s, color), plain);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.castShadow = true;
    this.g.add(m);
    return m;
  }
  private trim(color: string) {
    const R = 2.5 - this.index * 0.08;
    const pale = `#${new T.Color(color).lerp(new T.Color('#fff1dc'), 0.6).getHexString()}`;
    this.part(prism(12, R + 0.05, R + 0.05, 0.16), pale, 0, LAYER / 2 - 0.2, 0);
    this.part(prism(12, R + 0.05, R + 0.05, 0.16), pale, 0, -LAYER / 2 + 0.2, 0);
    // A painted flower on the front of every slab.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const petal = this.part(box(0.34, 0.34, 0.1), pale, Math.cos(a) * 0.42, Math.sin(a) * 0.42, R + 0.02, a);
      petal.castShadow = false;
    }
    this.part(box(0.36, 0.36, 0.16), '#fff1dc', 0, 0, R + 0.02, 0.78);
  }
  eyes: T.Mesh[] = [];
  brows: T.Mesh[] = [];
  mouth!: T.Mesh;
  private face() {
    const z = 1.98;
    for (const s of [-1, 1]) {
      const eye = new T.Mesh(ball, new T.MeshBasicMaterial({ color: '#fff8ea' }));
      eye.scale.set(0.46, 0.4, 0.14);
      eye.position.set(s * 0.72, 0.28, z - 0.02);
      const pupil = new T.Mesh(ball, black);
      pupil.scale.set(0.16, 0.2, 0.08);
      pupil.position.set(s * 0.64, 0.24, z + 0.12);
      this.eyes.push(eye);
      this.g.add(eye, pupil);
      this.brows.push(this.part(frustum(1.05, 0.3, 0.3, 0.6, 0.24), INK, s * 0.76, 0.82, z - 0.02, s * 0.35));
      this.part(prism(10, 0.3, 0.3, 0.08), '#ff6a5a', s * 1.2, -0.3, z - 0.34).rotation.x = Math.PI / 2;
    }
    this.part(box(0.4, 0.46, 0.5), '#e9c79c', 0, -0.05, z + 0.05);
    this.mouth = this.part(box(1.5, 0.42, 0.16), '#7a1420', 0, -0.68, z + 0.04);
    for (let i = -2; i <= 2; i++) this.part(box(0.22, 0.16, 0.1), '#fff8ea', i * 0.27, -0.56, z + 0.12);
    this.part(prism(8, 0.7, 0.5, 0.5), INK, 0, 1.45, 0);
    this.part(prism(8, 0.26, 0.44, 0.7), INK, 0, 1.95, 0);
    this.part(prism(8, 0.36, 0.36, 0.14), '#d2452f', 0, 1.68, 0);
  }

  update(dt: number) {
    const rest = this.boss.restOf(this);
    if (this.y > rest) {
      this.fall += 34 * dt;
      this.y -= this.fall * dt;
      if (this.y <= rest) {
        this.y = rest;
        if (this.fall > 5) this.boss.landed(this, this.fall);
        this.fall = 0;
      }
    } else this.y = lerp(this.y, rest, 1 - Math.exp(-dt * 14));
    this.squash *= Math.exp(-dt * 8);
    this.flash = Math.max(0, this.flash - dt * 6);
    this.jolt.multiplyScalar(Math.exp(-dt * 7));
    const sway = this.boss.sway * (this.boss.rank(this) + 0.4);
    this.boss.near(Math.sin(sway) * 0.55, this.y + this.boss.hop, this.boss.leanZ * this.boss.rank(this) * 0.35, this.pos).add(this.jolt);
    this.g.position.copy(this.pos);
    this.g.rotation.set(this.boss.leanZ * 0.12, this.boss.facing + this.boss.turn * (0.3 + this.index * 0.12) + Math.sin(this.boss.t * 1.3 + this.index) * 0.06, -Math.sin(sway) * 0.05);
    const s = Math.sin(this.squash * 9) * this.squash;
    this.g.scale.set(1 + s * 0.16, 1 - s * 0.3, 1 + s * 0.16);
    (this.body.material as T.MeshToonMaterial).emissiveIntensity = this.flash * 0.75;
    this.rb.setNextKinematicTranslation(this.pos);
    this.rb.setNextKinematicRotation(this.g.quaternion);
  }

  hit(damage: number, at: T.Vector3, color: string, dir = this.boss.realm.view.way(0, 0, -1)) {
    if (this.dead || this.boss.arriving) return;
    // The head shrugs off most of it while there is a body to hold it up.
    const armoured = this.head && this.boss.slabs.length > 1;
    const d = armoured ? damage * 0.35 : damage;
    this.flash = 1;
    this.squash = 1;
    this.jolt.addScaledVector(dir, Math.min(1.6, damage * 0.02)).setY(0);
    this.boss.shaken(damage);
    this.hp = armoured ? Math.max(HP * 0.4, this.hp - d) : this.hp - d;
    this.boss.realm.damaged(d, at, color, damage > 70);
    if (this.hp <= 0) this.boss.knockOut(this, dir);
  }
  cut(n: T.Vector3, d: number, along: T.Vector3) {
    if (this.dead || this.boss.arriving) return;
    this.boss.lastCut = { n: n.clone(), d };
    this.hit(38, this.pos, '#ffffff', along);
    this.boss.lastCut = null;
  }
  leave() {
    this.dead = true;
    this.g.removeFromParent();
    this.boss.realm.rubble.world.removeRigidBody(this.rb);
  }
}

type Act = 'rest' | 'raise' | 'throw' | 'crouch' | 'slam' | 'call' | 'dazed';

export class Dondaru {
  slabs: Slab[] = [];
  x = 0;
  z = -13.5;
  t = 0;
  sway = 0;
  hop = 0;
  turn = 0;
  leanZ = 0;
  /** Which way he looks. 0 is along +z. He keeps turning toward the player. */
  facing = 0;
  private hopTo: { x: number; z: number } | null = null;
  arriving = true;
  lastCut: { n: T.Vector3; d: number } | null = null;
  private vy = 0;
  private act: Act = 'rest';
  private left = 1.6;
  private taken = 0;
  private volley = 0;
  private mallets: T.Group[] = [];
  private rock: T.Mesh | null = null;
  private step = 0;

  constructor(readonly realm: Realm) {
    for (let i = 0; i < 5; i++) this.slabs.push(new Slab(this, i, i === 4));
    this.slabs.forEach((s) => realm.addFoe(s));
    for (const s of [-1, 1]) {
      const g = new T.Group();
      const head = new T.Mesh(meshOf(prism(10, 0.95, 0.95, 2), '#b9743c'), plain);
      head.rotation.x = Math.PI / 2;
      const grip = new T.Mesh(meshOf(prism(8, 0.17, 0.17, 2.6), '#5b3a48'), plain);
      grip.position.y = -1.6;
      for (const e of [-0.8, 0.8]) {
        const band = new T.Mesh(meshOf(prism(10, 1.02, 1.02, 0.18), '#ffcf5a'), plain);
        band.rotation.x = Math.PI / 2;
        band.position.z = e;
        g.add(band);
      }
      g.add(head, grip);
      g.traverse((o) => (o.castShadow = true));
      g.position.set(s * 5, 20, this.z);
      g.rotation.order = 'YXZ';
      realm.view.scene.add(g);
      this.mallets.push(g);
    }
  }

  /** A place beside him: to his left or right, above the ground, in front of him. */
  near(side: number, y: number, ahead: number, out = new T.Vector3()) {
    const [s, c] = [Math.sin(this.facing), Math.cos(this.facing)];
    return out.set(this.x + side * c + ahead * s, y, this.z - side * s + ahead * c);
  }

  /** Place of a slab in the stack, counted from the ground. */
  rank = (s: Slab) => this.slabs.indexOf(s);
  restOf(s: Slab) {
    const r = this.rank(s);
    return r * LAYER + (s.head ? 1.25 : LAYER / 2);
  }
  health = () => Array.from({ length: 5 }, (_, i) => Math.max(0, (this.slabs.find((s) => s.index === i)?.hp ?? 0) / HP));
  get rage() {
    return 5 - this.slabs.length;
  }

  landed(s: Slab, speed: number) {
    const r = this.realm;
    s.squash = 1;
    const at = new T.Vector3(this.x, 0.2, this.z);
    r.audio.thump(clamp(speed / 22, 0.4, 1.3));
    r.view.shake(clamp(speed / 34, 0.25, 0.75));
    r.sparks.burst(at, { count: 14, color: ['#d8b4a0', '#a98aa0'], speed: 8, size: 1.7, life: 0.9, shape: 'dust', spread: 2 });
    if (this.rank(s) === this.slabs.length - 1 && this.arriving) {
      this.arriving = false;
      r.view.shake(1);
      r.view.blow(at, 1.4);
      r.flashes.ring(at, '#ffcf5a', 16, 0.9);
      r.rubble.blast(at, 8, 9);
      r.audio.roar();
      r.say('DONDARU', 'THE STACKED GIANT', '#FFD600', 1900);
    }
  }

  /** Enough damage while he winds up knocks him off his rhythm. */
  shaken(damage: number) {
    if (this.act !== 'raise' && this.act !== 'crouch') return;
    this.taken += damage;
    if (this.taken < 30) return;
    this.daze(2.4);
    this.realm.say('STAGGERED', 'HIT HIM NOW', '#C6FF00', 900);
  }
  daze(seconds: number) {
    this.dropRock();
    this.act = 'dazed';
    this.left = Math.max(this.left, seconds);
    this.realm.audio.clang();
  }

  knockOut(s: Slab, dir: T.Vector3) {
    const r = this.realm;
    const at = s.pos.clone();
    this.slabs = this.slabs.filter((x) => x !== s);
    const color = s.head ? '#f3dfc1' : COATS[s.index % 4];
    const turn = s.g.quaternion.clone();
    s.leave();
    const b = r.rubble.add(s.solid, at, { stuff: 'wood', color, turn, loose: false });
    if (b) {
      const parts = this.lastCut && r.rubble.split(b, this.lastCut.n, this.lastCut.d);
      const out = dir.clone().setY(0.25).normalize().multiplyScalar(17);
      if (parts) {
        if (parts.above) r.rubble.push(parts.above, out.clone().add(new T.Vector3(0, 5, 0)), 6);
        if (parts.below) r.rubble.push(parts.below, out.clone().multiplyScalar(0.7), 6);
      } else {
        r.rubble.push(b, out, 5);
        r.shatterBlock(b, 3);
      }
    }
    // Slabs above lose their footing for a beat, then drop.
    r.freeze(0.16);
    r.slowmo(0.7, 0.35);
    r.flashes.shock(at, '#ffd27a', 8, 0.5);
    r.flashes.star(at, '#FFD600', 9, 0.3);
    r.sparks.burst(at, { count: 70, color: [color, '#fff1dc', '#ffcf5a'], speed: 20, size: 0.34, life: 1.2, shape: 'chip' });
    r.view.shake(1);
    r.audio.crumble(14);
    r.audio.roar();
    this.daze(1.7);
    if (r.goal(600, at, s.head ? 'HEAD OFF' : 'KNOCKED OUT')) {
      for (const m of this.mallets) {
        const g = r.rubble.add(prism(10, 0.95, 0.95, 2), m.position, { stuff: 'wood', color: '#b9743c', loose: true });
        if (g) r.rubble.push(g, this.near(rand(-5, 5), 6, 4).sub(new T.Vector3(this.x, 0, this.z)), 6);
      }
      this.leave();
    }
  }

  update(dt: number) {
    const frozen = this.slabs.some((s) => s.frozen > 0);
    if (frozen) {
      for (const s of this.slabs) s.frozen -= dt;
      dt *= 0.06;
    }
    this.t += dt;
    const speed = 1 + this.rage * 0.16;
    this.left -= dt * speed;
    const dazed = this.act === 'dazed';
    this.sway = Math.sin(this.t * (dazed ? 7 : 1.7) * speed) * (dazed ? 0.3 : 0.13);
    const k = 1 - Math.exp(-dt * 8);
    const eye = this.realm.view.eye;
    if (!dazed) {
      const off = Math.atan2(eye.x - this.x, eye.z - this.z) - this.facing;
      this.facing += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt * 2.4));
    }
    if (this.hopTo && this.hop > 0) {
      this.x = lerp(this.x, this.hopTo.x, k);
      this.z = lerp(this.z, this.hopTo.z, k);
    }

    // He hops when he moves, all slabs clacking.
    if (this.hop > 0 || this.vy > 0) {
      this.vy -= 30 * dt;
      this.hop = Math.max(0, this.hop + this.vy * dt);
      if (this.hop === 0) {
        this.vy = 0;
        this.hopTo = null;
        this.realm.audio.thump(this.act === 'slam' ? 1.3 : 0.5);
        this.slabs.forEach((s) => (s.squash = this.act === 'slam' ? 1.2 : 0.5));
        this.realm.view.shake(this.act === 'slam' ? 0.9 : 0.25);
        if (this.act === 'slam') this.shockwave();
      }
    }
    if (!this.arriving && this.realm.fighting && this.left <= 0) this.next();

    const lean = this.act === 'raise' ? -1 : this.act === 'throw' ? 1.1 : this.act === 'crouch' ? -0.4 : 0;
    this.leanZ = lerp(this.leanZ, lean, k);
    if (this.act === 'crouch') this.slabs.forEach((s) => (s.squash = Math.max(s.squash, 0.17)));

    const top = this.slabs.length * LAYER;
    this.mallets.forEach((m, i) => {
      const s = i ? 1 : -1;
      const goal = this.near(s * 4.6, top * 0.55 + Math.sin(this.t * 2.2 + i * 2) * 0.35 + this.hop, 1.4);
      let tilt = s * -0.25;
      if (this.act === 'raise' && i === 1) this.near(3, top + 3.4, -1, goal);
      if (this.act === 'throw' && i === 1) {
        this.near(2.4, top * 0.6, 6, goal);
        tilt = 0.2;
      }
      if (this.act === 'crouch') this.near(s * 4.2, top + 2.6, 1, goal);
      if (this.act === 'slam') this.near(s * 4.4, 1, 3.5, goal);
      if (dazed) goal.y = 1.2;
      m.position.lerp(goal, 1 - Math.exp(-dt * (this.act === 'throw' || this.act === 'slam' ? 18 : 6)));
      m.rotation.y = this.facing;
      m.rotation.z = lerp(m.rotation.z, tilt, k);
      m.rotation.x = lerp(m.rotation.x, this.act === 'throw' && i === 1 ? 1.3 : this.act === 'raise' && i === 1 ? -0.7 : 0, k);
    });
    if (this.rock) {
      this.rock.position.copy(this.mallets[1].position).add(new T.Vector3(0, 1.9, 0));
      this.rock.scale.setScalar(lerp(this.rock.scale.x, 1, k));
    }
    const head = this.slabs[this.slabs.length - 1];
    if (head?.head) {
      const angry = this.act === 'raise' || this.act === 'crouch';
      head.eyes.forEach((e) => {
        (e.material as T.MeshBasicMaterial).color.set(angry ? '#ff5a3c' : dazed ? '#b8c4ff' : '#fff8ea');
        e.scale.y = dazed ? 0.16 : 0.4;
      });
      head.brows.forEach((b, i) => (b.rotation.z = lerp(b.rotation.z, (i ? 1 : -1) * (dazed ? -0.3 : angry ? 0.6 : 0.35), k)));
      head.mouth.scale.y = lerp(head.mouth.scale.y, angry || dazed ? 1.9 : 1, k);
    }
  }

  private next() {
    const r = this.realm;
    this.taken = 0;
    if (this.act === 'raise') {
      this.act = 'throw';
      this.left = 0.32;
      return;
    }
    if (this.act === 'throw') {
      this.dropRock();
      const from = this.mallets[1].position.clone().add(new T.Vector3(0, 1.2, 0));
      r.addFoe(new Boulder(r, from, this.slabs[this.slabs.length - 1]));
      r.audio.launch('metal', 0.7);
      if (--this.volley > 0) return this.lift(0.55);
      this.act = 'rest';
      this.left = 2.2;
      return;
    }
    if (this.act === 'crouch') {
      this.act = 'slam';
      this.vy = 15;
      this.left = 1.6;
      r.audio.launch('wind', 0.9);
      return;
    }
    // Too far away to fight: he comes after the player, one great hop at a time.
    const eye = r.view.eye;
    const far = Math.hypot(eye.x - this.x, eye.z - this.z);
    if (far > 25) {
      const share = Math.min(13, far - 17) / far;
      this.hopTo = { x: this.x + (eye.x - this.x) * share, z: this.z + (eye.z - this.z) * share };
      this.act = 'rest';
      this.vy = 13;
      this.left = 1.3;
      return;
    }
    this.step++;
    // Always the same dance, so it can be learned. It gets longer as he loses height.
    const dance: Act[] = ['raise', 'raise', 'crouch', 'raise', 'call', 'crouch'];
    const move = dance[this.step % dance.length];
    if (move === 'raise') {
      this.volley = Math.min(3, 1 + Math.floor((this.rage + (this.step % 2)) / 2));
      this.lift(1.25);
    } else if (move === 'crouch') {
      this.act = 'crouch';
      this.left = 1.35;
      r.audio.roar();
    } else {
      this.act = 'rest';
      this.left = 1.8;
      for (const s of [-1, 1]) r.addFoe(new Inkling(r, this.near(s * rand(6, 9), rand(4, 6), 2), new T.Vector3(this.x, 9, this.z), false));
      if (this.vy === 0) this.vy = 7;
    }
  }
  private lift(seconds: number) {
    this.act = 'raise';
    this.left = seconds;
    this.dropRock();
    this.rock = new T.Mesh(meshOf(prism(7, 0.95, 0.8, 1.5), '#8b83a8'), plain);
    this.rock.scale.setScalar(0.05);
    this.realm.view.scene.add(this.rock);
  }
  private dropRock() {
    this.rock?.removeFromParent();
    this.rock = null;
  }
  /** A wave through the ground. A shield stops it, a jump clears it, and a blow before he leaps prevents it. */
  private shockwave() {
    const r = this.realm;
    const at = new T.Vector3(this.x, 0.2, this.z);
    r.flashes.ring(at, '#ffb03c', 34, 1.25, undefined, 0.1);
    r.view.blow(at, 2);
    r.rubble.blast(at, 9, 9);
    r.sparks.burst(at, { count: 40, color: ['#ffcf5a', '#d8b4a0'], speed: 16, size: 1.2, life: 0.9, shape: 'dust', spread: 2.5 });
    const eye = r.view.eye;
    r.later(0.3 + Math.hypot(eye.x - this.x, eye.z - this.z) * 0.0225, () => {
      if (!r.fighting) return;
      if (r.me.y > 0.35) return r.scored(120, r.palm(4), 'JUMPED');
      r.playerHit(r.view.place(0, 1, 2), true);
    });
  }
  leave() {
    this.dropRock();
    for (const s of this.slabs) s.leave();
    this.slabs = [];
    for (const m of this.mallets) m.removeFromParent();
  }
}
