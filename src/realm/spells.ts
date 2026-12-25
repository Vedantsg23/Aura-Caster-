/**
 * Every technique as it plays in the realm. All of them follow the same beats: it is born in the hand on the
 * first frame, it swells while the sign is held, it leaves with a kick, and it lands with weight.
 */
import * as T from 'three';
import { clamp, easeOut, easeOutBack, lerp, rand } from '../engine/math';
import type { Foe } from './foes';
import { Beam, discard, fade, funnel, Orb, UP } from './glow';
import type { Cast, Realm } from './realm';
import { meshOf, toon } from './rubble';
import { box, prism } from './solid';

export type Flavour = 'wind' | 'spark' | 'fire' | 'void' | 'metal' | 'rubber' | 'light';

export abstract class Spell {
  dead = false;
  held = true;
  protected t = 0;
  protected parts: T.Object3D[] = [];
  constructor(protected r: Realm, protected c: Cast) {}
  protected add<O extends T.Object3D>(o: O): O {
    this.r.view.scene.add(o);
    this.parts.push(o);
    return o;
  }
  protected drop(o: T.Object3D) {
    this.parts = this.parts.filter((x) => x !== o);
    discard(o);
  }
  get color() {
    return this.c.palette.main;
  }
  /** The sign ended. */
  release() {
    this.held = false;
  }
  end() {
    this.dead = true;
    this.r.audio.swellStop();
    for (const p of this.parts) discard(p);
    this.parts = [];
  }
  update(dt: number) {
    if (this.dead) return;
    this.t += dt;
    this.play(dt);
  }
  protected abstract play(dt: number): void;
  protected get force() {
    return (this.c.power / 80) * this.c.boost;
  }
  protected get hurt() {
    return this.c.power * 0.55 * this.c.boost;
  }
  protected colors() {
    const { main, accent, core } = this.c.palette;
    return [main, accent, core];
  }
}

/** Something that swells in the hand for as long as the sign is held, then flies. */
abstract class Thrown extends Spell {
  protected grow = 0;
  protected flying = false;
  protected pos = new T.Vector3();
  protected vel = new T.Vector3();
  protected foe: Foe | null = null;
  protected goal = new T.Vector3();
  protected full = 1.25;
  protected least = 0.16;
  protected speed = 46;
  protected flavour: Flavour = 'light';
  protected radius = 0.32;
  private begun = false;

  /** Moves and scales what is in the hand. `size` is its radius in the world. */
  protected abstract shape(size: number, dt: number): void;
  protected abstract land(at: T.Vector3): void;
  protected wake(_dt: number) {}

  protected holdAt() {
    return this.r.palm(3, 0.05);
  }
  /** Small while it is held, so it never hides what the hand points at. */
  protected get size() {
    return this.radius * (this.flying ? lerp(0.55, 1, clamp((this.t - 0.2) / 0.18)) : 0.55) * lerp(0.45, 1, easeOutBack(this.t / 0.16)) * (1 + this.grow * 0.95);
  }
  protected play(dt: number) {
    const { r } = this;
    if (!this.begun) {
      this.begun = true;
      r.audio.swell(this.flavour, this.full);
      r.flashes.ring(this.holdAt(), this.c.palette.main, 1.4, 0.3, r.view.way(0, 0, 1), 0.3);
      r.view.recoil(-0.25);
    }
    if (!this.flying) {
      this.grow = clamp(this.t / this.full);
      this.pos.copy(this.holdAt());
      this.shape(this.size, dt);
      r.view.darkGoal = Math.max(r.view.darkGoal, 0.35 + this.grow * 0.5);
      r.view.tighten(0.4 + this.grow * 0.9);
      if (dt > 0) r.sparks.gather(() => this.pos, this.colors(), 1.7 + this.grow * 2.2, 1 + this.grow * 3, 0.04 + this.grow * 0.04);
      if (this.grow > 0.5) r.view.shake(0.08 + this.grow * 0.1);
      if ((!this.held && this.t > this.least) || this.t > this.full + 0.15) this.go();
      return;
    }
    if (this.foe && !this.foe.dead) this.goal.copy(this.foe.pos);
    const to = this.goal.clone().sub(this.pos);
    const far = to.length();
    const step = this.speed * dt;
    this.steer(to.normalize(), dt);
    this.pos.addScaledVector(this.vel, dt);
    this.shape(this.size, dt);
    this.wake(dt);
    const wall = r.rubble.near(this.pos, this.size * 0.5).length > 0 && this.t > 0.05;
    if (far <= step + this.size * 0.5 || (wall && !this.foe) || this.pos.y < 0.2 || this.t > 4) this.arrive();
  }
  protected steer(dir: T.Vector3, _dt: number) {
    this.vel.copy(dir).multiplyScalar(this.speed);
  }
  protected aimed() {
    return this.r.target();
  }
  protected go() {
    const { r } = this;
    this.flying = true;
    this.t = 0.2;
    const aim = this.aimed();
    this.foe = aim.foe;
    this.goal.copy(aim.at);
    r.audio.launch(this.flavour, 0.6 + this.grow * 0.6);
    r.view.recoil(0.55 + this.grow * 0.7);
    r.view.shake(0.25 + this.grow * 0.25);
    r.view.impact('rush', 0.18 + this.grow * 0.35, r.mark);
    r.flashes.lamp(this.pos, this.c.palette.main, 40, 0.3);
    r.flashes.ring(this.pos, this.c.palette.main, 0.9 + this.grow * 0.9, 0.35, this.goal.clone().sub(this.pos).normalize());
    r.sparks.burst(this.pos, { count: 16 + this.grow * 26, color: this.colors(), speed: 9, size: 0.12, life: 0.4 });
  }
  private arrive() {
    const at = this.pos.clone();
    if (this.foe && !this.foe.dead) at.copy(this.foe.pos);
    this.land(at);
  }
  protected boom(at: T.Vector3, o: { radius?: number; speed?: number; weight?: number; damage?: number; mark?: boolean } = {}) {
    const g = 0.75 + this.grow * 0.55;
    this.r.audio.land(this.flavour, (o.weight ?? 0.9) * g);
    this.r.strike(at, {
      radius: (o.radius ?? 3.6) * g, speed: (o.speed ?? 15) * this.force * g, damage: this.hurt * g * (o.damage ?? 1), weight: (o.weight ?? 0.9) * g,
      color: this.c.palette.main, dir: undefined, mark: o.mark,
    });
  }
}

/** Rasengan: grinds into what it touches, winds the pieces around itself, then lets everything go. */
class SpiralSphere extends Thrown {
  protected flavour: Flavour = 'wind';
  private orb = this.add(new Orb(this.c.palette.main, this.c.palette.accent, this.c.palette.core, 2.4));
  private grind = -1;
  protected shape(size: number) {
    this.orb.position.copy(this.pos);
    this.orb.scale.setScalar(size * (1 + 0.05 * Math.sin(this.t * 60)));
    this.orb.rotation.z = this.t * 14;
    this.orb.face(this.r.view.camera);
  }
  protected wake() {
    this.r.sparks.burst(this.pos, { count: 5, color: this.colors(), speed: 4, size: 0.22, life: 0.4, spread: this.size });
  }
  protected play(dt: number) {
    if (this.grind < 0) return super.play(dt);
    this.grind += dt;
    const { r } = this;
    const k = this.grind / 0.42;
    this.orb.scale.setScalar(this.size * (1 + k * 1.8));
    this.orb.rotation.z += dt * 30;
    this.orb.face(r.view.camera);
    r.view.shake(0.4);
    for (const b of r.rubble.near(this.pos, 3.4 + this.grow * 1.5)) {
      const v = b.mesh.position.clone().sub(this.pos);
      const spin = r.view.way(-v.y, v.dot(r.view.right), 0).normalize().multiplyScalar(11).addScaledVector(v, -2.4);
      r.rubble.push(b, spin.addScaledVector(r.view.front, -1.5), 8);
    }
    for (let i = 0; i < 3; i++) {
      const a = rand(0, 6.28);
      const at = this.pos.clone().add(r.view.way(Math.cos(a), Math.sin(a), 0).multiplyScalar(this.size * 2));
      r.sparks.burst(at, { count: 3, color: this.colors(), speed: 13, size: 0.26, life: 0.35, dir: r.view.way(-Math.sin(a), Math.cos(a), 0.2), aim: 0.95 });
    }
    if (k >= 1) {
      this.boom(this.pos, { radius: 4.3, speed: 19, weight: 1.05 });
      r.flashes.ring(this.pos, this.c.palette.main, 6, 0.5, r.view.way(0.3, 0.2, 1).normalize());
      this.end();
    }
  }
  protected land(at: T.Vector3) {
    this.pos.copy(at);
    this.grind = 0;
    this.r.freeze(0.05);
    this.r.audio.launch('wind', 0.9);
  }
}

/** Hollow Purple: red and blue fall into each other, and what the violet ball touches is simply gone. */
class ErasingBall extends Thrown {
  protected flavour: Flavour = 'void';
  protected full = 1.35;
  protected least = 0.5;
  protected speed = 21;
  protected radius = 0.36;
  private red = this.add(new Orb('#FF003C', '#ff7a5a', '#fff', 1.4));
  private blue = this.add(new Orb('#2a6bff', '#35d0ff', '#fff', -1.4));
  private orb = this.add(new Orb(this.c.palette.main, '#ff4fd8', '#ffffff', 1));
  private struck = new Set<Foe>();
  private far = 0;
  private merged = false;

  protected shape(size: number, dt: number) {
    const k = clamp(this.t / 0.45);
    const merged = this.flying || k >= 1;
    this.red.visible = this.blue.visible = !merged;
    this.orb.visible = merged;
    if (!merged) {
      const gap = 1.5 * (1 - k * k * k);
      const a = this.t * 9;
      const [ca, sa] = [Math.cos(a) * gap, Math.sin(a) * gap * 0.6];
      this.red.position.copy(this.pos).add(this.r.view.way(ca, sa, 0));
      this.blue.position.copy(this.pos).add(this.r.view.way(-ca, -sa, 0));
      for (const o of [this.red, this.blue]) {
        o.scale.setScalar(size * 0.62);
        o.face(this.r.view.camera);
      }
      if (dt > 0) this.r.flashes.bolt(this.red.position, this.blue.position, '#d88bff', 0.04, 0.09, 0.3);
      return;
    }
    if (!this.merged) {
      this.merged = true;
      this.r.freeze(0.06);
      this.r.view.shake(0.5);
      this.r.view.impact('invert', 1);
      this.r.flashes.star(this.pos, '#d88bff', 3.6, 0.2);
      this.r.audio.launch('spark', 0.5);
    }
    this.orb.position.copy(this.pos);
    this.orb.scale.setScalar(size * (this.flying ? lerp(1, 4.2, clamp((this.t - 0.2) * 1.6)) : 1.15) * (1 + 0.06 * Math.sin(this.t * 40)));
    this.orb.face(this.r.view.camera);
  }
  protected go() {
    super.go();
    this.vel.copy(this.goal).sub(this.pos).normalize().multiplyScalar(this.speed);
    // It does not dive into the ground: it carves along it.
    if (this.vel.y < 0) this.vel.y *= 0.35;
    this.r.view.recoil(0.8);
  }
  protected play(dt: number) {
    if (!this.flying) return super.play(dt);
    const { r } = this;
    this.pos.addScaledVector(this.vel, dt);
    this.far += this.speed * dt;
    this.shape(this.size, dt);
    const reach = this.orb.scale.x * 1.15;
    this.pos.y = Math.max(this.pos.y, reach * 0.55);
    r.view.shake(0.42);
    r.view.darkGoal = 0.7;
    let ate = 0;
    for (const b of r.rubble.near(this.pos, reach)) {
      ate++;
      r.sparks.burst(b.mesh.position, { count: 7, color: ['#c77dff', '#ffffff', '#ff4fd8'], speed: 5, size: 0.3, life: 0.55, gravity: -3, spread: b.radius * 0.5 });
      r.rubble.remove(b);
    }
    if (ate) r.scored(ate * 14, this.pos, ate > 3 ? 'ERASED' : '');
    for (const f of r.foesNear(this.pos, reach)) {
      if (this.struck.has(f)) continue;
      this.struck.add(f);
      f.hit(this.hurt * (0.8 + this.grow * 0.5) * (this.struck.size > 1 ? 0.45 : 1), f.pos.clone(), this.c.palette.main, this.vel.clone().normalize());
      r.freeze(0.07);
      r.view.impact('split', 1.1);
    }
    if (Math.random() < 0.6) r.flashes.bolt(this.pos, this.pos.clone().add(new T.Vector3().randomDirection().multiplyScalar(reach * 1.9)), '#d88bff', 0.09, 0.14, 0.4);
    r.sparks.burst(this.pos, { count: 5, color: this.colors(), speed: 7, size: 0.4, life: 0.5, spread: reach });
    if (this.pos.y < reach * 1.2 && Math.floor(this.far / 2.4) !== Math.floor((this.far - this.speed * dt) / 2.4)) r.flashes.mark(this.pos, reach * 1.2, '#2a0f4a');
    if (this.far > 58) {
      r.flashes.shock(this.pos, this.c.palette.main, 8, 0.5);
      this.end();
    }
  }
  protected land() {}
}

/** Katon: a ball of fire on a high arc that leaves the ground burning. */
class Fireball extends Thrown {
  protected flavour: Flavour = 'fire';
  protected radius = 0.36;
  private orb = this.add(new Orb('#FF4D00', '#FFD600', '#fff3b0', 1.2));
  private from = new T.Vector3();
  protected shape(size: number, dt: number) {
    this.orb.position.copy(this.pos);
    this.orb.scale.setScalar(size * (1 + 0.1 * Math.sin(this.t * 31)));
    this.orb.face(this.r.view.camera);
    if (dt > 0) this.r.sparks.burst(this.pos, { count: this.flying ? 8 : 3, color: ['#ffd23c', '#ff6a1a', '#ff2e00'], speed: 2.4, size: size * 0.95, life: 0.42, gravity: -5, spread: size * 0.6, stretch: 0.02 });
  }
  protected go() {
    super.go();
    this.from.copy(this.pos);
  }
  protected steer(_: T.Vector3, dt: number) {
    const whole = this.from.distanceTo(this.goal);
    const k = clamp((this.t - 0.2) / Math.max(0.35, whole / 34));
    const next = this.from.clone().lerp(this.goal, clamp(k + dt * 2));
    next.y += Math.sin(clamp(k) * Math.PI) * whole * 0.13;
    this.vel.copy(next.sub(this.pos)).multiplyScalar(1 / Math.max(dt * 2, 0.016)).clampLength(0, 70);
  }
  protected land(at: T.Vector3) {
    this.boom(at, { radius: 4.4, speed: 17, weight: 1.15 });
    burn(this.r, at, 3.4, 3, this.c.boost);
    this.end();
  }
}

/** Leaves a patch of fire that keeps hurting. */
function burn(r: Realm, at: T.Vector3, radius: number, seconds: number, boost: number) {
  for (let i = 0; i < seconds * 9; i++) {
    r.later(i / 9, () => {
      const p = at.clone().add(new T.Vector3(rand(-1, 1) * radius, 0.3 - at.y * 0.7, rand(-1, 1) * radius * 0.7));
      r.sparks.burst(p, { count: 9, color: ['#ffd23c', '#ff6a1a', '#ff2e00'], speed: 3.4, size: 0.85, life: 0.65, gravity: -9, dir: UP, aim: 0.8, stretch: 0.03 });
      if (i % 6 === 5) for (const f of r.foesNear(at, radius).slice(0, 2)) f.hit(5 * boost, f.pos, '#FF6A1A', UP);
    });
  }
}

/** Spirit Bomb: gathers high over the field, as wide as the sky allows, and comes down slowly. */
class SkyBall extends Thrown {
  protected flavour: Flavour = 'light';
  protected full = 2.3;
  protected least = 0.7;
  protected speed = 17;
  protected radius = 0.9;
  private orb = this.add(new Orb('#3fb8ff', '#b8f4ff', '#ffffff', 0.6));
  /** The hands are up in the air for this one, so only their side to side counts. */
  protected aimed() {
    return this.r.target({ x: this.r.mark.x, y: Math.max(0.4, this.r.mark.y) });
  }
  protected holdAt() {
    return this.r.view.place((this.r.sight.x - 0.5) * 9, 11.5, 19.5);
  }
  protected shape(size: number) {
    this.orb.position.copy(this.pos);
    this.orb.scale.setScalar(size * (1 + this.grow * 0.75));
    this.orb.face(this.r.view.camera);
    // Everything alive gives a little.
    for (let i = 0; i < 2; i++) {
      if (this.flying) break;
      const from = this.r.view.place(rand(-18, 18), 0.2, rand(10, 36));
      this.r.sparks.burst(from, { count: 1, color: ['#b8f4ff', '#ffffff', '#ffe98a'], speed: 11, size: 0.34, life: 0.9, gravity: -8, dir: this.pos.clone().sub(from).normalize(), aim: 0.97, drag: 0 });
    }
    this.r.view.gaze = this.flying ? 0 : 0.08;
  }
  protected land(at: T.Vector3) {
    const { r } = this;
    r.view.gaze = 0;
    at.y = Math.max(0.6, at.y * 0.5);
    this.boom(at, { radius: 8.5, speed: 24, weight: 1.6, damage: 1.15 });
    r.view.impact('white', 0.5);
    r.slowmo(0.5, 0.35);
    const dome = new Orb('#3fb8ff', '#b8f4ff', '#ffffff', 0.4);
    dome.position.copy(at);
    r.flashes.pass(dome, 0.7, (k) => {
      dome.scale.setScalar(2 + 8 * easeOut(k));
      dome.face(r.view.camera);
      fade(dome, (1 - k) ** 1.6);
    });
    this.end();
  }
  end() {
    this.r.view.gaze = 0;
    super.end();
  }
}

/** Chidori: birds of lightning in the hand, then a dash that crosses the field in one frame. */
class LightningDash extends Thrown {
  protected flavour: Flavour = 'spark';
  protected full = 0.8;
  protected radius = 0.22;
  private orb = this.add(new Orb('#38BDF8', '#ffffff', '#ffffff', 3));
  protected shape(size: number, dt: number) {
    this.orb.position.copy(this.pos);
    this.orb.scale.setScalar(size * rand(0.8, 1.25));
    this.orb.face(this.r.view.camera);
    if (dt > 0 && Math.random() < 0.8) {
      const out = this.pos.clone().add(new T.Vector3().randomDirection().multiplyScalar(rand(0.8, 1.6 + this.grow * 1.6)));
      this.r.flashes.bolt(this.pos, out, '#7ddcff', 0.035 + this.grow * 0.03, 0.1, 0.45);
    }
  }
  protected go() {
    const { r } = this;
    const aim = r.target();
    const at = aim.at;
    const g = 0.8 + this.grow * 0.5;
    r.audio.launch('spark', 1);
    r.view.dash(4.5);
    r.view.recoil(1.3);
    r.view.impact('rush', 0.9, r.aim);
    for (let i = 0; i < 4; i++) r.flashes.bolt(this.pos, at, i ? '#5ccfff' : '#ffffff', 0.13 - i * 0.02, 0.26 + i * 0.05, 0.07 + i * 0.05);
    const line = at.clone().sub(this.pos);
    const dir = line.clone().normalize();
    for (let d = 3; d < line.length(); d += 2) for (const b of r.rubble.near(this.pos.clone().addScaledVector(dir, d), 0.9)) r.rubble.push(b, dir.clone().multiplyScalar(16), 8);
    r.audio.land('spark', 1);
    r.strike(at, { radius: 2.9 * g, speed: 20 * this.force, damage: this.hurt * g, color: '#38BDF8', weight: 0.95 * g, dir });
    // It leaps on to whatever stands close.
    const next = [...r.foesNear(at, 9).filter((f) => f !== aim.foe && f.group !== aim.foe?.group).map((f) => f.pos), ...r.rubble.near(at, 7).filter(() => Math.random() < 0.3).map((b) => b.mesh.position)].slice(0, 5);
    next.forEach((p, i) => r.later(0.05 + i * 0.05, () => {
      r.flashes.bolt(at, p, '#7ddcff', 0.07, 0.2, 0.3);
      r.strike(p.clone(), { radius: 1.4, speed: 9, damage: this.hurt * 0.4, color: '#38BDF8', weight: 0.3, quiet: true });
      r.sparks.burst(p, { count: 10, color: ['#7ddcff', '#ffffff'], speed: 9, size: 0.2, life: 0.35 });
    }));
    this.end();
  }
  protected land() {}
}

/** Kamehameha: charges until the hands push, then follows them for as long as it burns. */
class Wave extends Spell {
  private orb = this.add(new Orb(this.c.palette.main, '#8fe9ff', '#ffffff', 1.6));
  private beam: Beam | null = null;
  private burst: Orb | null = null;
  private fired = 0;
  private tick = 0;
  private aimAt = new T.Vector3();
  private wide = 1;
  constructor(r: Realm, c: Cast, private lasts = 1.55, private fat = 1) {
    super(r, c);
    r.audio.swell('light', 2);
  }
  release() {
    super.release();
  }
  protected play(dt: number) {
    const { r } = this;
    const at = r.palm(2.8, 0.07);
    if (!this.beam) {
      const k = clamp(this.t / 1.6);
      this.orb.position.copy(at);
      this.orb.scale.setScalar((0.24 + 0.4 * k) * this.fat * (1 + 0.08 * Math.sin(this.t * 38)));
      this.orb.face(r.view.camera);
      r.view.darkGoal = 0.4 + 0.55 * k;
      r.view.tighten(0.5 + k);
      r.view.shake(0.08 + k * 0.3);
      if (dt > 0) r.sparks.gather(() => this.orb.position, this.colors(), 2.4 + k * 2, 2 + k * 4, 0.05);
      if ((!this.held && this.t > 0.18) || this.t > 2.4) this.fire(k);
      return;
    }
    this.fired += dt;
    const k = this.fired / this.lasts;
    const goal = r.target().at;
    this.aimAt.lerp(goal, 1 - Math.exp(-dt * 9));
    const swell = easeOutBack(this.fired / 0.14) * (k > 0.85 ? clamp((1 - k) / 0.15) : 1) * (1 + 0.09 * Math.sin(this.t * 70));
    const reach = clamp(this.fired / 0.11);
    const end = at.clone().lerp(this.aimAt, reach);
    this.beam.span(at, end, 2.3 * this.fat * this.wide * swell);
    this.orb.position.copy(at);
    this.orb.scale.setScalar(0.34 * this.fat * swell);
    this.orb.face(r.view.camera);
    this.burst!.position.copy(end);
    this.burst!.scale.setScalar(2.7 * this.fat * swell);
    this.burst!.face(r.view.camera);
    r.view.shake(0.5 * this.fat);
    r.view.darkGoal = 0.75;
    r.view.impact('split', 0.45);
    r.flashes.lamp(end, this.c.palette.main, 120, 0.2);
    const dir = this.aimAt.clone().sub(at).normalize();
    for (let d = 4; d < at.distanceTo(end); d += 2.4) for (const b of r.rubble.near(at.clone().addScaledVector(dir, d), 1.3 * this.fat)) r.rubble.push(b, dir.clone().multiplyScalar(17).setY(rand(2, 7)), 8);
    r.sparks.burst(at.clone().addScaledVector(dir, rand(1, 9)), { count: 4, color: this.colors(), speed: 26, size: 0.14, life: 0.3, dir, aim: 0.95, spread: 0.8 * this.fat, gravity: 0 });
    r.sparks.burst(end, { count: 6, color: this.colors(), speed: 17, size: 0.34, life: 0.4, dir: dir.clone().negate().setY(0.5).normalize(), aim: 0.35 });
    this.tick -= dt;
    if (reach >= 1 && this.tick <= 0) {
      this.tick = 0.13;
      r.strike(end, { radius: 2.5 * this.fat, speed: 12 * this.force, damage: (this.hurt * 1.3) / (this.lasts / 0.13), color: this.c.palette.main, weight: 0.4, dir, quiet: true });
      r.sparks.burst(end, { count: 5, color: ['#d8b4a0', '#c9d8f0'], speed: 9, size: 1.8, life: 0.7, shape: 'dust' });
      r.audio.crumble(2);
      r.flashes.ring(at.clone().addScaledVector(dir, 2 + 3 * (this.fired % 0.4)), this.c.palette.accent, 0.7 * this.fat, 0.25, dir, 0.18);
    }
    if (k >= 1) {
      r.audio.land('light', 1.1);
      r.strike(end, { radius: 5 * this.fat, speed: 20 * this.force, damage: this.hurt * 0.45, color: this.c.palette.main, weight: 1.2 * this.fat, dir });
      this.end();
    }
  }
  private fire(k: number) {
    const { r } = this;
    this.wide = 0.75 + k * 0.55;
    this.beam = this.add(new Beam(this.c.palette.main, this.c.palette.accent, '#ffffff', true));
    this.burst = this.add(new Orb(this.c.palette.main, '#ffffff', '#ffffff', 2));
    this.aimAt.copy(r.target().at);
    r.freeze(0.06);
    r.view.impact('white', 0.35);
    r.view.impact('rush', 0.7, r.aim);
    r.view.recoil(1.6);
    r.view.shake(0.8);
    r.audio.beam(this.lasts);
    r.flashes.star(r.palm(2.8), this.c.palette.main, 3, 0.25);
  }
}

/** Black Flash: no travel at all. Space cracks where the fist points. */
class CrackedFist extends Spell {
  private done = false;
  protected play() {
    const { r } = this;
    if (!this.done) {
      this.done = true;
      const { at } = r.target();
      const from = r.palm(2.4);
      const dir = at.clone().sub(from).normalize();
      r.freeze(0.15);
      r.view.impact('grey', 1);
      r.view.impact('rush', 0.8, r.view.onScreen(at));
      r.view.recoil(1.2);
      r.audio.launch('metal', 1);
      r.audio.land('spark', 1.2);
      for (let i = 0; i < 9; i++) r.flashes.bolt(at, at.clone().add(new T.Vector3().randomDirection().multiplyScalar(rand(3, 7))), i % 3 ? '#FF003C' : '#ffffff', rand(0.08, 0.2), rand(0.25, 0.5), 0.3);
      r.flashes.bolt(from, at, '#FF003C', 0.16, 0.24, 0.08);
      this.r.strike(at, { radius: 3.7, speed: 24 * this.force, damage: this.hurt * 1.1, color: '#FF003C', weight: 1.2, dir });
      r.later(0.12, () => {
        r.view.impact('invert', 1);
        r.flashes.shock(at, '#FF003C', 7, 0.4);
        for (let i = 0; i < 5; i++) r.flashes.bolt(at, at.clone().add(new T.Vector3().randomDirection().multiplyScalar(5)), '#FF003C', 0.12, 0.3, 0.3);
      });
    }
    if (this.t > 0.2) this.end();
  }
}

/** Infinite Void: the day goes out, nothing has weight, and nobody can move. Then the weight comes back. */
class Domain extends Spell {
  private lasts = 3.2;
  private begun = false;
  private struck = false;
  protected play(dt: number) {
    const { r } = this;
    if (!this.begun) {
      this.begun = true;
      r.audio.land('void', 1.2);
      r.view.recoil(1.4);
      r.view.shake(0.7);
      r.flashes.shock(r.palm(3), this.c.palette.main, 60, 0.9);
      r.rubble.world.gravity = { x: 0, y: 0.5, z: 0 };
      for (const b of r.rubble.near(r.view.place(0, 3, 22), 17)) if (Math.random() < 0.8) r.rubble.push(b, new T.Vector3(rand(-1, 1), rand(1, 3.4), rand(-1, 1)), 1.8);
    }
    if (this.t < this.lasts) {
      r.view.nightGoal = 1;
      for (const f of r.foesNear(r.view.place(0, 4, 22), 40)) f.frozen = Math.max(f.frozen, 0.2);
      if (dt > 0) r.sparks.burst(r.view.place(rand(-16, 16), rand(0, 11), rand(12, 36)), { count: 3, color: ['#c9a6ff', '#ffffff', '#7de3ff'], speed: 0.8, size: 0.24, life: 1.2, gravity: -0.5 });
      return;
    }
    if (!this.struck) {
      this.struck = true;
      r.rubble.world.gravity = { x: 0, y: -14, z: 0 };
      for (const b of r.rubble.blocks) if (b.mesh.position.y > 1.2) r.rubble.push(b, new T.Vector3(0, -21, 0), 3);
      const { at } = r.target();
      r.audio.land('void', 1.5);
      r.strike(at, { radius: 8, speed: 11 * this.force, damage: this.hurt * 1.15, color: this.c.palette.main, weight: 1.4 });
      for (const f of r.foesNear(r.view.place(0, 4, 22), 60)) f.frozen = 0;
      this.end();
    }
  }
  end() {
    this.r.rubble.world.gravity = { x: 0, y: -14, z: 0 };
    super.end();
  }
}

/** A stag of night that runs the length of the field with its head down. */
class Stag extends Spell {
  private g = this.add(new T.Group());
  private legs: T.Mesh[] = [];
  private from = new T.Vector3();
  private to = new T.Vector3();
  private foe: Foe | null = null;
  constructor(r: Realm, c: Cast) {
    super(r, c);
    const skin = new T.MeshBasicMaterial({ color: new T.Color('#3a1fa8').multiplyScalar(1.3) });
    const line = new T.MeshBasicMaterial({ color: new T.Color('#b9a2ff').multiplyScalar(2.2) });
    const part = (m: T.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const o = new T.Mesh(meshOf(box(w, h, d), '#ffffff'), m);
      o.position.set(x, y, z);
      o.rotation.set(rx, 0, rz);
      this.g.add(o);
      return o;
    };
    part(skin, 0.95, 1.05, 2.3, 0, 1.9, 0);
    part(skin, 0.7, 1.15, 0.75, 0, 2.55, -1.15, -0.6);
    part(skin, 0.5, 0.55, 1, 0, 3, -1.75, 0.3);
    for (const s of [-1, 1]) {
      part(line, 0.09, 0.16, 0.05, s * 0.2, 3.08, -2.24);
      part(line, 0.1, 1.5, 0.1, s * 0.5, 3.95, -1.4, 0.15, s * -0.5);
      part(line, 0.09, 1.1, 0.09, s * 1.08, 4.6, -1.5, 0.5, s * 0.35);
      part(line, 0.08, 0.8, 0.08, s * 0.72, 4.2, -1.85, -0.9, s * -0.3);
      part(line, 0.07, 0.7, 0.07, s * 1.2, 4.75, -1.2, -0.7, s * -0.9);
      for (const z of [-0.85, 0.9]) this.legs.push(part(skin, 0.24, 1.6, 0.26, s * 0.32, 0.85, z));
    }
    part(line, 0.16, 0.5, 0.16, 0, 2.35, 1.25, 0.8);
    const aim = r.target();
    this.foe = aim.foe;
    this.to.copy(aim.at);
    const hand = r.palm(3);
    this.from.set(clamp(hand.x + (hand.x > this.to.x ? 2.6 : -2.6), -5, 5), 0, 0.5);
    r.audio.swell('void', 0.5);
    r.audio.launch('wind', 0.9);
    r.audio.gallopOn();
    r.view.recoil(0.6);
    r.flashes.shock(this.from.clone().setY(1.5), c.palette.main, 4);
  }
  protected play(dt: number) {
    const { r } = this;
    if (this.foe && !this.foe.dead) this.to.copy(this.foe.pos);
    const goal = this.to.clone().setY(0);
    const whole = Math.max(4, this.from.distanceTo(goal));
    const k = clamp(this.t / Math.max(0.7, whole / 19));
    const at = this.from.clone().lerp(goal, k * k * (1.6 - 0.6 * k));
    // It leaps at whatever is up high.
    const up = Math.max(0, this.to.y - 3.2);
    at.y = Math.abs(Math.sin(this.t * 9)) * 0.5 + up * clamp((k - 0.55) / 0.45) ** 1.3;
    this.g.position.copy(at);
    this.g.lookAt(at.clone().add(goal).sub(this.from));
    this.g.rotateY(Math.PI);
    this.g.scale.setScalar(easeOutBack(this.t / 0.18) * 0.95);
    this.legs.forEach((l, i) => (l.rotation.x = Math.sin(this.t * 18 + (i % 2 ? 0 : 2.4) + (i > 1 ? 0.5 : 0)) * 0.95));
    const dir = goal.clone().sub(this.from).normalize();
    const chest = at.clone().add(new T.Vector3(0, 2, 0));
    r.sparks.burst(chest, { count: 7, color: this.colors(), speed: 3, size: 0.55, life: 0.5, spread: 1, gravity: -2 });
    r.sparks.burst(at.clone().setY(0.2), { count: 2, color: ['#a98aa0'], speed: 4, size: 1.1, life: 0.5, shape: 'dust' });
    r.view.shake(0.2);
    for (const b of r.rubble.near(chest, 1.7)) r.rubble.push(b, dir.clone().multiplyScalar(19).add(new T.Vector3(rand(-5, 5), rand(4, 9), 0)), 9);
    if (dt > 0 && k >= 1) {
      r.audio.land('void', 1);
      r.strike(this.to.clone().setY(Math.max(1.6, this.to.y)), { radius: 3.8, speed: 19 * this.force, damage: this.hurt, color: this.c.palette.main, weight: 1.05, dir: dir.setY(0.15).normalize() });
      this.end();
    }
  }
}

interface Runner {
  o: T.Object3D;
  p: T.Vector3;
  v: T.Vector3;
  wait: number;
  foe: Foe | null;
  goal: T.Vector3;
  done: boolean;
}
/** Several small things that leave the hand in turn and curve in from the sides. */
abstract class Flock extends Spell {
  protected run: Runner[] = [];
  protected speed = 26;
  protected turn = 5;
  protected launchEach(n: number, gap: number, make: (i: number) => T.Object3D, flavour: Flavour) {
    const { r } = this;
    const aim = r.target();
    const foes = r.foesNear(aim.at, 11).filter((f) => f.group !== 'missile');
    for (let i = 0; i < n; i++) {
      const foe = foes.length ? foes[i % foes.length] : null;
      const goal = aim.at.clone();
      if (!foe) goal.add(new T.Vector3(rand(-2.4, 2.4), rand(-1.2, 1.6), rand(-1.4, 1.4)));
      const o = this.add(make(i));
      o.visible = false;
      this.run.push({ o, p: new T.Vector3(), v: new T.Vector3(), wait: i * gap, foe, goal, done: false });
      r.later(i * gap, () => r.audio.launch(flavour, 0.45));
    }
    r.view.recoil(0.5);
  }
  protected abstract fan(i: number): T.Vector3;
  protected abstract pose(x: Runner, i: number, dt: number): void;
  protected abstract meet(x: Runner, i: number): void;
  protected play(dt: number) {
    this.run.forEach((x, i) => {
      if (x.done) return;
      if (x.wait > 0) {
        x.wait -= dt;
        if (x.wait > 0) return;
        x.p.copy(this.r.palm(2.6));
        x.v.copy(this.fan(i)).multiplyScalar(this.speed * 0.6);
        x.o.visible = true;
        this.r.sparks.burst(x.p, { count: 8, color: this.colors(), speed: 6, size: 0.1, life: 0.3 });
        this.r.view.shake(0.2);
      }
      if (x.foe && !x.foe.dead) x.goal.copy(x.foe.pos);
      const to = x.goal.clone().sub(x.p);
      const far = to.length();
      x.v.lerp(to.normalize().multiplyScalar(this.speed), 1 - Math.exp(-dt * this.turn));
      this.turn += dt * 3;
      x.p.addScaledVector(x.v, dt);
      x.o.position.copy(x.p);
      this.pose(x, i, dt);
      if (far < Math.max(0.9, this.speed * dt * 1.4) || this.t > 5) {
        x.done = true;
        this.drop(x.o);
        this.meet(x, i);
      }
    });
    if (this.run.every((x) => x.done)) this.end();
  }
}

class Lanterns extends Flock {
  protected speed = 17;
  protected turn = 1.6;
  constructor(r: Realm, c: Cast) {
    super(r, c);
    const paper = new T.MeshBasicMaterial({ color: new T.Color('#ff7a5a').multiplyScalar(1.7) });
    const cap = toon({ color: '#5a1030' });
    this.launchEach(8, 0.055, () => {
      const g = new T.Group();
      g.add(new T.Mesh(prismMesh(8, 0.3, 0.36, 0.5), paper), at(new T.Mesh(prismMesh(8, 0.22, 0.2, 0.1), cap), 0, 0.3), at(new T.Mesh(prismMesh(8, 0.2, 0.22, 0.1), cap), 0, -0.3));
      return g;
    }, 'fire');
  }
  protected fan(i: number) {
    const a = (i / 8) * Math.PI * 2;
    return this.r.view.way(Math.cos(a) * 1.2, 0.5 + Math.sin(a) * 0.9, -0.3);
  }
  protected pose(x: Runner, i: number, dt: number) {
    x.o.rotation.set(0, this.t * 3 + i, Math.sin(this.t * 8 + i) * 0.4);
    if (dt > 0) this.r.sparks.burst(x.p, { count: 2, color: ['#ffd27a', '#ff5c8a'], speed: 0.8, size: 0.5, life: 0.45, gravity: -1 });
  }
  protected meet(x: Runner) {
    this.r.audio.land('fire', 0.45);
    this.r.strike(x.p.clone(), { radius: 2, speed: 11, damage: (this.hurt * 1.25) / 8, color: this.c.palette.main, weight: 0.45 });
  }
}

/** Three kites whose edges cut. */
class Kites extends Flock {
  protected speed = 30;
  protected turn = 2.6;
  constructor(r: Realm, c: Cast) {
    super(r, c);
    const cloth = new T.MeshBasicMaterial({ color: new T.Color('#2ad4ff').multiplyScalar(1.4), side: T.DoubleSide });
    const edge = new T.MeshBasicMaterial({ color: new T.Color('#ffffff').multiplyScalar(2) });
    this.launchEach(3, 0.1, () => {
      const g = new T.Group();
      const body = new T.Mesh(prismMesh(4, 0.95, 0.95, 0.04), cloth);
      body.scale.set(0.75, 1, 1.25);
      const spar = new T.Mesh(meshOf(box(0.05, 0.06, 2.4), '#fff'), edge);
      const bar = new T.Mesh(meshOf(box(1.45, 0.06, 0.05), '#fff'), edge);
      g.add(body, spar, bar);
      return g;
    }, 'wind');
  }
  protected fan = (i: number) => [this.r.view.way(-1.5, 0.5, -0.4), this.r.view.way(1.5, 0.5, -0.4), this.r.view.way(0, 1.6, -0.5)][i];
  protected pose(x: Runner, i: number) {
    x.o.lookAt(x.p.clone().add(x.v));
    x.o.rotateZ(Math.sin(this.t * 9 + i * 2) * 0.7);
    this.r.sparks.burst(x.p, { count: 3, color: this.colors(), speed: 0.5, size: 0.3, life: 0.4, gravity: 0 });
  }
  protected meet(x: Runner, i: number) {
    const { r } = this;
    const n = [r.view.way(0.6, 0.8, 0), r.view.way(-0.6, 0.8, 0), r.view.way(0.08, 1, 0.1)][i].normalize();
    planeCut(r, x.p, n, 3.6, this.c.palette.main);
    r.audio.slash(true);
    r.strike(x.p.clone(), { radius: 2.4, speed: 8, damage: (this.hurt * 1.2) / 3, color: this.c.palette.main, weight: 0.55, mark: false });
  }
}

/** Cuts everything within reach of a point along a plane, with a flash of the blade. */
function planeCut(r: Realm, p: T.Vector3, n: T.Vector3, reach: number, color: string) {
  const side = new T.Vector3().crossVectors(n, r.view.way(0, 0, 1)).normalize();
  r.slash(n, n.dot(p), side, (q, rad) => q.distanceTo(p) < reach + rad * 0.5, color);
  const far = reach * 1.7;
  const m = new T.Vector3().crossVectors(side, n);
  const corner = (a: number, b: number) => p.clone().addScaledVector(side, a * far).addScaledVector(m, b * far);
  r.flashes.blade([corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)], color, 0.35);
}

class Rivets extends Spell {
  private next = 0;
  private shots = 0;
  private flying: { p: T.Vector3; v: T.Vector3; o: T.Mesh; foe: Foe | null; goal: T.Vector3; t: number }[] = [];
  protected play(dt: number) {
    const { r } = this;
    this.next -= dt;
    // Three at once, then one after another for as long as the finger points.
    if (this.next <= 0 && (this.shots < 3 || (this.held && this.shots < 16))) {
      this.next = 0.085;
      this.shots++;
      const p = r.palm(2.4);
      const { at, foe } = r.target();
      const goal = at.clone().add(new T.Vector3(rand(-0.4, 0.4), rand(-0.4, 0.4), 0));
      const o = this.add(new T.Mesh(prismMesh(6, 0.1, 0.16, 0.7), new T.MeshBasicMaterial({ color: new T.Color('#ffc23c').multiplyScalar(2.4) })));
      const v = goal.clone().sub(p).normalize().multiplyScalar(74);
      o.quaternion.setFromUnitVectors(UP, v.clone().normalize());
      this.flying.push({ p, v, o, foe, goal, t: 0 });
      r.audio.launch('metal', 0.42);
      r.view.recoil(0.28);
      r.view.shake(0.2);
      r.flashes.star(p, '#FFB300', 0.7, 0.09);
      r.sparks.burst(p, { count: 7, color: ['#ffc23c', '#ffffff'], speed: 9, size: 0.09, life: 0.2, dir: v.clone().normalize(), aim: 0.6 });
    }
    this.flying = this.flying.filter((s) => {
      s.t += dt;
      if (s.foe && !s.foe.dead) s.v.copy(s.foe.pos).sub(s.p).normalize().multiplyScalar(74);
      s.p.addScaledVector(s.v, dt);
      s.o.position.copy(s.p);
      const near = s.foe && !s.foe.dead ? s.p.distanceTo(s.foe.pos) < 1.6 : s.p.distanceTo(s.goal) < 1.8;
      if (!near && s.t < 1) return true;
      this.drop(s.o);
      const at = s.foe && !s.foe.dead ? s.foe.pos.clone() : s.goal;
      r.audio.land('metal', 0.35);
      r.strike(at, { radius: 1.3, speed: 12, damage: this.hurt * 0.34, color: '#FFB300', weight: 0.32, dir: s.v.clone().normalize(), mark: false });
      return false;
    });
    if (!this.flying.length && this.shots >= 3 && (!this.held || this.shots >= 16)) this.end();
  }
}

class Twister extends Spell {
  private tube = this.add(funnel('#9fd8ff', '#ffffff'));
  private wide = this.add(funnel('#c8b4d8', '#e9ffff'));
  private at = this.r.target().at.setY(0);
  private tick = 0;
  private lasts = 3.1;
  constructor(r: Realm, c: Cast, private scale = 1) {
    super(r, c);
    r.audio.launch('wind', 1.2);
    r.audio.gale(this.lasts);
    r.view.recoil(0.6);
    r.flashes.ring(this.at, c.palette.main, 7 * scale, 0.6);
  }
  protected play(dt: number) {
    const { r } = this;
    const k = this.t / this.lasts;
    const goal = r.target().at.setY(0);
    goal.z = clamp(goal.z, -30, -6);
    this.at.lerp(goal, 1 - Math.exp(-dt * 1.5));
    const s = easeOut(this.t / 0.45) * (k > 0.85 ? clamp((1 - k) / 0.15) : 1) * this.scale;
    this.tube.position.copy(this.at);
    this.wide.position.copy(this.at);
    this.tube.scale.set(2.2 * s, 11 * s, 2.2 * s);
    this.wide.scale.set(3.3 * s, 8.5 * s, 3.3 * s);
    this.wide.rotation.y = -this.t * 2;
    fade(this.wide, 0.55);
    r.view.shake(0.26);
    for (const b of r.rubble.near(this.at.clone().setY(3), 5.4 * this.scale)) {
      const v = b.mesh.position.clone().sub(this.at).setY(0);
      const d = v.length() + 0.01;
      const around = new T.Vector3(-v.z, 0, v.x).divideScalar(d).multiplyScalar(13);
      around.addScaledVector(v.divideScalar(d), d > 2.4 ? -6 : 2.5).setY(b.mesh.position.y < 9 ? 6.5 : -1);
      r.rubble.push(b, around.multiplyScalar(0.75), 5);
    }
    if (dt > 0) {
      const a = rand(0, 6.28);
      const h = rand(0.2, 8);
      r.sparks.burst(this.at.clone().add(new T.Vector3(Math.cos(a) * (0.6 + h * 0.3), h, Math.sin(a) * (0.6 + h * 0.3))), { count: 3, color: ['#e9ffff', '#ff9a5a', '#d9a441'], speed: 11, size: 0.26, life: 0.7, shape: h > 4 ? 'chip' : 'glow', dir: new T.Vector3(-Math.sin(a), 0.4, Math.cos(a)), aim: 0.9 });
      r.sparks.burst(this.at.clone().setY(0.3), { count: 1, color: ['#d8b4a0'], speed: 7, size: 1.8, life: 0.8, shape: 'dust', spread: 1.5 });
    }
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 0.3;
      for (const f of r.foesNear(this.at.clone().setY(3.5), 3.6 * this.scale).slice(0, 4)) f.hit((this.hurt * 1.4) / 9, f.pos, this.c.palette.main, new T.Vector3(rand(-1, 1), 0.5, rand(-1, 1)));
    }
    if (k >= 1) {
      r.audio.land('wind', 0.9);
      r.strike(this.at.clone().setY(2), { radius: 5.5 * this.scale, speed: 15, damage: this.hurt * 0.4, color: this.c.palette.main, weight: 0.9 });
      this.end();
    }
  }
}

class Aura extends Spell {
  private done = false;
  protected play() {
    const { r } = this;
    if (!this.done) {
      this.done = true;
      r.empower(9);
      r.view.glowEdge.color = this.c.palette.main;
      r.audio.land('fire', 1);
      r.audio.launch('light', 1);
      r.freeze(0.08);
      r.view.recoil(1.5);
      r.view.shake(0.9);
      r.view.impact('white', 0.4);
      const at = r.view.place(0, 1.1, 5);
      r.flashes.ring(at, this.c.palette.main, 26, 0.9);
      r.flashes.shock(at, this.c.palette.main, 14, 0.6);
      r.view.blow(at, 2);
      r.rubble.blast(at, 9, 9, r.view.way(0, 0.2, -1));
      for (const f of r.foesNear(at, 10)) f.hit(20, f.pos, this.c.palette.main);
      r.say('POWER UP', 'EVERY HIT ×1.4', '#FFD600', 800);
    }
    if (this.t < 0.8) this.r.sparks.burst(r.palm(2.6).add(new T.Vector3(rand(-2.4, 2.4), -1.4, 0)), { count: 9, color: this.colors(), speed: 9, size: 0.2, life: 0.6, gravity: -14, dir: UP, aim: 0.95 });
    else this.end();
  }
}

class Guard extends Spell {
  protected play() {
    const { r } = this;
    r.guard(3.4, this.c.palette.main, this.c.palette.core);
    r.audio.clang();
    r.view.shake(0.3);
    r.view.recoil(-0.5);
    r.flashes.ring(r.palm(3), this.c.palette.main, 4, 0.4, r.view.way(0, 0, 1));
    this.end();
  }
}

const SKIN = '#f1c7a5';
const prismMesh = (sides: number, a: number, b: number, h: number) => meshOf(prism(sides, a, b, h, Math.PI / sides), '#ffffff');
const at = <O extends T.Object3D>(o: O, x: number, y: number, z = 0) => (o.position.set(x, y, z), o);

/** A fist that points along +Y, knuckles first. */
function fistMesh(fire = false) {
  const g = new T.Group();
  const skin = toon({ color: SKIN, emissive: fire ? '#ff4a00' : '#000000', emissiveIntensity: fire ? 0.8 : 0 });
  const round = new T.SphereGeometry(1, 16, 12);
  const palm = new T.Mesh(round, skin);
  palm.scale.set(0.72, 0.66, 0.6);
  g.add(palm);
  for (let i = 0; i < 4; i++) {
    const f = new T.Mesh(round, skin);
    f.scale.set(0.2, 0.36, 0.3);
    f.position.set(-0.48 + i * 0.32, 0.5 - Math.abs(i - 1.5) * 0.05, 0.12);
    g.add(f);
  }
  const thumb = new T.Mesh(round, skin);
  thumb.scale.set(0.44, 0.2, 0.22);
  thumb.position.set(-0.12, 0.2, 0.6);
  thumb.rotation.z = 0.3;
  g.add(thumb);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

/** A punch that stretches across the field and snaps back. */
class StretchPunch extends Spell {
  private arm: T.Mesh;
  private cuff: T.Mesh;
  private fist: T.Group;
  private aim = this.r.target();
  private hit = false;
  /** `o.off` turned the way the player faces. */
  private off: T.Vector3;
  constructor(r: Realm, c: Cast, private o: { size: number; wait: number; off: T.Vector3; share: number; fire?: boolean; quick?: number; last?: boolean }) {
    super(r, c);
    const skin = toon({ color: SKIN, emissive: o.fire ? '#ff4a00' : '#000000', emissiveIntensity: o.fire ? 0.5 : 0 });
    this.arm = this.add(new T.Mesh(new T.CylinderGeometry(0.3, 0.12, 1, 12, 1, true).translate(0, 0.5, 0), skin));
    this.cuff = this.add(new T.Mesh(new T.CylinderGeometry(0.4, 0.46, 0.7, 12), toon({ color: '#d2202f' })));
    this.fist = this.add(fistMesh(o.fire));
    this.arm.castShadow = true;
    for (const p of this.parts) p.visible = false;
    if (this.aim.foe) this.aim.at.copy(this.aim.foe.pos);
    this.off = r.view.way(o.off.x, o.off.y, o.off.z);
    this.aim.at.add(this.off);
  }
  protected play() {
    const { r, o } = this;
    const t = this.t - o.wait;
    if (t < 0) return;
    for (const p of this.parts) p.visible = true;
    const q = o.quick ?? 1;
    const from = r.palm(3).add(new T.Vector3(0, -0.1, 0)).addScaledVector(this.off, 0.12);
    const [pull, out, stay, back] = [0.09 * q, 0.13 * q, 0.1 * q, 0.22 * q];
    let k: number;
    if (t < pull) k = -0.03 * Math.sin((t / pull) * Math.PI * 0.5);
    else if (t < pull + out) k = easeOut((t - pull) / out);
    else if (t < pull + out + stay) k = 1 + 0.03 * Math.sin((t - pull - out) * 70);
    else k = 1 - clamp((t - pull - out - stay) / back) ** 2;
    const tip = from.clone().lerp(this.aim.at, k);
    if (k < 0) tip.addScaledVector(this.aim.at.clone().sub(from).normalize(), -0.5);
    // A stretched arm sags a little and wobbles on its way home.
    const dir = tip.clone().sub(from);
    const len = Math.max(0.05, dir.length());
    dir.divideScalar(len);
    if (k < 0) dir.copy(this.aim.at).sub(from).normalize();
    const size = o.size * (0.3 + 0.9 * clamp(k * 1.4));
    this.arm.position.copy(from);
    this.arm.quaternion.setFromUnitVectors(UP, dir);
    const thin = lerp(1, 0.72, clamp(k));
    this.arm.scale.set(o.size * thin, len, o.size * thin);
    this.cuff.position.copy(from);
    this.cuff.quaternion.copy(this.arm.quaternion);
    this.cuff.scale.setScalar(Math.min(0.5, o.size * 0.42));
    this.fist.position.copy(tip);
    this.fist.quaternion.copy(this.arm.quaternion);
    this.fist.scale.setScalar(size * 1.25);
    this.fist.scale.y *= t > pull + out && t < pull + out + stay ? 0.72 : 1 + clamp((t - pull) / out) * 0.2;
    if (o.fire) r.sparks.burst(tip, { count: 9, color: ['#ffd23c', '#ff6a1a', '#ff2e00'], speed: 4, size: 0.9 * o.size, life: 0.45, gravity: -6, spread: 0.6 });
    if (t > pull && t < pull + out) r.sparks.burst(tip, { count: 3, color: ['#ffffff', '#ffd9c0'], speed: 2, size: 0.3, life: 0.25 });
    if (!this.hit && t >= pull + out * 0.85) {
      this.hit = true;
      r.audio.land('rubber', 0.7 * o.size);
      if (o.fire) burn(r, this.aim.at, 3, 2.4, this.c.boost);
      const w = Math.min(1.5, o.size * (o.share < 0.3 ? 0.5 : 0.95));
      r.strike(this.aim.at.clone(), { radius: 1.7 + o.size * 1.6, speed: 23 * Math.min(1.3, this.force), damage: this.hurt * o.share, color: this.c.palette.main, weight: w, dir: dir.clone().setY(dir.y + 0.12).normalize(), mark: o.share > 0.3 });
      r.flashes.ring(this.aim.at, '#ffffff', 2.6 * o.size, 0.3, dir);
    }
    if (t < 0.03 * q + pull && t > pull - 0.02) {
      r.view.recoil(o.share < 0.3 ? 0.16 : 0.75);
      r.audio.launch('rubber', 0.6 * o.size);
    }
    if (t > pull + out + stay + back) this.end();
  }
}

/** Runs several spells as one. */
class Many extends Spell {
  constructor(r: Realm, c: Cast, private list: Spell[]) {
    super(r, c);
  }
  release() {
    super.release();
    this.list.forEach((s) => s.release());
  }
  protected play(dt: number) {
    this.list.forEach((s) => s.update(dt));
    this.list = this.list.filter((s) => !s.dead);
    if (!this.list.length) this.end();
  }
  end() {
    this.list.forEach((s) => s.end());
    super.end();
  }
}

/* ------------------------------ Ultimates ------------------------------ */

/** Every ultimate opens the same way: the world slows and darkens and everything runs into the hand. */
class Ultimate extends Spell {
  private inner: Spell | null = null;
  private orb = this.add(new Orb(this.c.palette.main, this.c.palette.accent, '#ffffff', 2.5));
  private begun = false;
  constructor(r: Realm, c: Cast, private then: () => Spell) {
    super(r, c);
  }
  release() {
    this.inner?.release();
  }
  protected play(dt: number) {
    const { r } = this;
    if (this.inner) {
      this.inner.update(dt);
      if (this.inner.dead) this.end();
      return;
    }
    if (!this.begun) {
      this.begun = true;
      r.slowmo(0.55, 0.42);
      r.audio.swell('void', 0.7);
      r.audio.launch('light', 0.7);
      r.view.impact('invert', 1);
      r.view.shake(0.5);
    }
    const k = clamp(this.t / 0.34);
    const at = r.palm(3);
    this.orb.position.copy(at);
    this.orb.scale.setScalar(0.2 + 0.55 * easeOutBack(k));
    this.orb.face(r.view.camera);
    r.view.darkGoal = 1;
    r.view.tighten(1.8);
    r.sparks.gather(() => this.orb.position, this.colors(), 5, 10, 0.07);
    if (k < 1) return;
    this.drop(this.orb);
    r.view.impact('white', 0.45);
    r.view.recoil(1.6);
    r.flashes.star(at, this.c.palette.main, 4, 0.25, 8);
    this.inner = this.then();
  }
  end() {
    this.inner?.end();
    super.end();
  }
}

/** Blow after blow out of the sky. */
class Barrage extends Spell {
  private n: number;
  private fired = 0;
  private at = this.r.target();
  constructor(r: Realm, c: Cast) {
    super(r, c);
    this.n = clamp(c.hits * 2 + 3, 6, 12);
  }
  protected play() {
    const { r } = this;
    r.view.darkGoal = 0.7;
    while (this.fired < this.n && this.t > this.fired * 0.14) {
      const i = this.fired++;
      const last = i === this.n - 1;
      const goal = (this.at.foe && !this.at.foe.dead ? this.at.foe.pos : this.at.at).clone();
      if (!last) goal.add(new T.Vector3(rand(-3.4, 3.4), 0, rand(-2.4, 2.4)));
      goal.y = Math.max(0.5, goal.y);
      const from = goal.clone().add(new T.Vector3(rand(-9, 9), 24, rand(-3, 9)));
      const size = last ? 1.5 : 0.65;
      const star = new Orb(this.c.palette.main, this.c.palette.accent, this.c.palette.core, 2);
      const tail = new Beam(this.c.palette.main, this.c.palette.accent);
      const g = new T.Group();
      g.add(star, tail);
      r.audio.launch('light', last ? 0.8 : 0.4);
      r.flashes.pass(g, 0.3, (k) => {
        const p = from.clone().lerp(goal, k * k);
        star.position.copy(p);
        star.scale.setScalar(size);
        star.face(r.view.camera);
        tail.span(p, p.clone().lerp(from, 0.3), size * 0.6);
      });
      r.later(0.3, () => {
        r.audio.land(last ? 'fire' : 'light', last ? 1.4 : 0.7);
        r.strike(goal, { radius: last ? 6.5 : 3, speed: last ? 22 : 13, damage: (this.hurt * 1.5) / this.n * (last ? 2 : 1), color: i % 2 ? this.c.palette.accent : this.c.palette.main, weight: last ? 1.5 : 0.65 });
      });
    }
    if (this.fired >= this.n && this.t > this.n * 0.14 + 0.4) this.end();
  }
}

/** A string of cuts too quick to follow. */
class Flurry extends Spell {
  private n = 0;
  private at = this.r.target();
  protected play() {
    const { r } = this;
    r.view.darkGoal = 0.8;
    const p = (this.at.foe && !this.at.foe.dead ? this.at.foe.pos : this.at.at).clone();
    while (this.n < 7 && this.t > this.n * 0.085) {
      const a = this.n * 2.1 + 0.4;
      const n = r.view.way(Math.cos(a), Math.abs(Math.sin(a)) + 0.25, rand(-0.2, 0.2)).normalize();
      planeCut(r, p.clone().add(r.view.way(rand(-0.8, 0.8), rand(-0.8, 1), 0)), n, 4.2, this.n % 2 ? this.c.palette.accent : this.c.palette.main);
      r.audio.slash(true);
      r.view.shake(0.4);
      r.view.impact('split', 0.9);
      this.n++;
    }
    if (this.n >= 7 && this.t > 0.85) {
      r.freeze(0.12);
      r.audio.land('spark', 1.4);
      r.strike(p, { radius: 6, speed: 20, damage: this.hurt * 0.85, color: this.c.palette.main, weight: 1.4 });
      this.end();
    }
  }
}

/** Draws everything into one point, then lets it burst. */
class Collapse extends Spell {
  private at = this.r.target().at;
  private orb = this.add(new Orb('#12061f', this.c.palette.main, '#08030f', -2));
  private lasts = 1.5;
  constructor(r: Realm, c: Cast, private heal: boolean) {
    super(r, c);
    this.at.y = Math.max(3.4, this.at.y);
    r.audio.gale(1.5);
  }
  protected play() {
    const { r } = this;
    const k = this.t / this.lasts;
    this.orb.position.copy(this.at);
    this.orb.scale.setScalar(1.7 * easeOutBack(this.t / 0.25) * (1 + k * 0.4 + 0.05 * Math.sin(this.t * 50)));
    this.orb.face(r.view.camera);
    r.view.darkGoal = 0.95;
    r.view.shake(0.25 + k * 0.4);
    for (const b of r.rubble.near(this.at, 9.5)) {
      const v = this.at.clone().sub(b.mesh.position);
      const d = v.length() + 0.1;
      r.rubble.push(b, v.divideScalar(d).multiplyScalar(5 + 9 * k).add(new T.Vector3(-v.z, 0.3, v.x).multiplyScalar(5)), 4);
    }
    r.sparks.gather(() => this.at, [this.c.palette.main, this.c.palette.accent, '#ffffff'], 7, 10, 0.4);
    if (k < 1) return;
    r.audio.land('void', 1.6);
    r.view.impact('invert', 1);
    r.slowmo(0.4, 0.35);
    r.strike(this.at, { radius: 9, speed: 24, damage: this.hurt * 1.45, color: this.c.palette.main, weight: 1.6 });
    if (this.heal && r.fighting) {
      r.quest.heal();
      r.say('+1 HEART', '', '#FF5C8A', 800);
    }
    this.end();
  }
}

/** Pillars of fire that march away from the player. */
class Pillars extends Spell {
  private n = 0;
  private from = this.r.palm(3).setY(0);
  private to = this.r.target().at.clone().setY(0);
  protected play() {
    const { r } = this;
    r.view.darkGoal = 0.6;
    while (this.n < 6 && this.t > this.n * 0.13) {
      const i = this.n++;
      const p = this.from.clone().lerp(this.to, 0.25 + (i / 5) * 0.75);
      p.x += (i % 2 ? 1 : -1) * (i === 5 ? 0 : 1.1);
      const last = i === 5;
      const b = new Beam(last ? '#FFD600' : '#FF4D00', '#ff2e00', '#fff3b0');
      r.flashes.pass(b, last ? 0.8 : 0.5, (k) => {
        b.span(p, p.clone().setY(16), (last ? 2.4 : 1.2) * easeOut(k * 5) * (1 - k * k));
        fade(b, 1 - k * k);
      });
      r.audio.land('fire', last ? 1.5 : 0.7);
      r.strike(p.clone().setY(last ? 3 : 1.5), { radius: last ? 6 : 3, speed: last ? 22 : 13, damage: this.hurt * (last ? 0.95 : 0.14), color: '#FF4D00', weight: last ? 1.5 : 0.6, dir: last ? undefined : UP });
      if (last) burn(r, p, 4.5, 3.4, this.c.boost);
    }
    if (this.n >= 6) this.end();
  }
}

/** Everything near the target stops cold, then breaks. */
class Freeze extends Spell {
  private at = this.r.target().at;
  private ice: T.Mesh[] = [];
  private done = false;
  constructor(r: Realm, c: Cast) {
    super(r, c);
    const m = new T.MeshPhongMaterial({ color: '#bfefff', emissive: '#3aa8e0', emissiveIntensity: 0.55, transparent: true, opacity: 0.82, flatShading: true, shininess: 90 });
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4;
      const d = 0.8 + i * 0.24;
      const s = this.add(new T.Mesh(prismMesh(5, 0.55, 0.02, 1), m));
      s.position.set(this.at.x + Math.cos(a) * d, 0, this.at.z + Math.sin(a) * d * 0.8);
      s.rotation.set(Math.sin(a) * 0.45, a, -Math.cos(a) * 0.45);
      s.scale.set(1, 0.01, 1);
      this.ice.push(s);
    }
    r.audio.land('light', 0.9);
  }
  protected play() {
    const { r } = this;
    this.ice.forEach((s, i) => {
      const h = (6.4 - i * 0.24) * easeOutBack((this.t - i * 0.025) / 0.25);
      s.scale.set(1.25, Math.max(0.01, h), 1.25);
    });
    if (this.t < 0.6) r.sparks.burst(this.at.clone().setY(rand(0, 5)), { count: 7, color: ['#e8fbff', '#7de3ff'], speed: 5, size: 0.4, life: 0.7, spread: 3, gravity: 1 });
    for (const f of r.foesNear(this.at, 6)) f.frozen = Math.max(f.frozen, 0.3);
    if (this.t > 1.25 && !this.done) {
      this.done = true;
      for (const s of this.ice) r.sparks.burst(s.position.clone().setY(2), { count: 9, color: ['#e8fbff', '#9fe6ff'], speed: 13, size: 0.36, life: 1, shape: 'chip', spread: 1.4 });
      r.audio.land('metal', 1.3);
      r.audio.crumble(12);
      r.strike(this.at.clone().setY(Math.max(1.5, this.at.y)), { radius: 6.5, speed: 19, damage: this.hurt * 1.3, color: '#7DE3FF', weight: 1.45 });
      this.end();
    }
  }
}

/** A giant ball thrown with everything behind it. */
class GreatBall extends Spell {
  private orb = this.add(new Orb(this.c.palette.main, this.c.palette.accent, '#ffffff', 2));
  private p = this.r.palm(3.4);
  private aim = this.r.target();
  private discs: T.Mesh[] = [];
  constructor(r: Realm, c: Cast, private blades = false) {
    super(r, c);
    r.audio.launch('light', 1.3);
    if (!blades) return;
    for (let i = 0; i < 4; i++) {
      const b = this.add(new T.Mesh(meshOf(prism(3, 0.32, 0.02, 3.4), '#ffffff'), new T.MeshBasicMaterial({ color: new T.Color(c.palette.main).lerp(new T.Color('#fff'), 0.5).multiplyScalar(1.8), transparent: true, opacity: 0.85 })));
      this.discs.push(b);
    }
  }
  protected play(dt: number) {
    const { r } = this;
    const goal = this.aim.foe && !this.aim.foe.dead ? this.aim.foe.pos : this.aim.at;
    const d = goal.clone().sub(this.p);
    const far = d.length();
    const step = Math.min(far, 36 * dt);
    this.p.addScaledVector(d.normalize(), step);
    const size = Math.min(2.1, 0.8 + this.t * 4);
    this.orb.position.copy(this.p);
    this.orb.scale.setScalar(size);
    this.orb.face(r.view.camera);
    this.discs.forEach((b, i) => {
      const a = this.t * 26 + (i * Math.PI) / 2;
      b.position.copy(this.p).add(new T.Vector3(Math.cos(a), 0.12 * Math.sin(a), Math.sin(a)).multiplyScalar(size * 1.5));
      b.quaternion.setFromUnitVectors(UP, new T.Vector3(Math.cos(a), 0, Math.sin(a)));
      b.scale.setScalar(size * 0.55);
    });
    r.view.shake(0.35);
    r.view.darkGoal = 0.8;
    r.sparks.burst(this.p, { count: 12, color: this.colors(), speed: 7, size: 0.5, life: 0.5, spread: size });
    if (far > 1.6) return;
    if (this.blades) for (const n of [[0.1, 1, 0], [0.55, 0.8, 0], [-0.55, 0.8, 0.1]]) planeCut(r, this.p.clone().add(new T.Vector3(0, rand(-1, 1.4), 0)), r.view.way(...(n as [number, number, number])).normalize(), 7, this.c.palette.main);
    r.audio.land('light', 1.7);
    r.view.impact('white', 0.6);
    r.view.impact('grey', 1);
    r.freeze(0.12);
    r.slowmo(0.6, 0.32);
    r.strike(this.p.clone(), { radius: 9, speed: 26, damage: this.hurt * 1.5, color: this.c.palette.main, weight: 1.8 });
    const dome = new Orb(this.c.palette.main, this.c.palette.accent, '#ffffff', 1.4);
    dome.position.copy(this.p);
    r.flashes.pass(dome, 0.8, (k) => {
      dome.scale.setScalar(1.5 + 7.5 * easeOut(k));
      dome.face(r.view.camera);
      fade(dome, (1 - k) ** 1.5);
    });
    this.end();
  }
}

function ultimate(r: Realm, c: Cast): Spell {
  const punch = (o: Partial<ConstructorParameters<typeof StretchPunch>[2]>) => new StretchPunch(r, c, { size: 1, wait: 0, off: new T.Vector3(), share: 1, ...o });
  switch (c.vfx) {
    case 'gatling':
      return new Many(r, c, Array.from({ length: 18 }, (_, i) => punch({ wait: i * 0.075, quick: 0.8, size: i === 17 ? 1.9 : 0.85, share: i === 17 ? 0.7 : 0.05, off: i === 17 ? new T.Vector3() : new T.Vector3(rand(-1.9, 1.9), rand(-1.5, 1.7), rand(-0.5, 0.5)) })));
    case 'bazooka':
      return new Many(r, c, [-1, 1].map((s) => punch({ size: 1.9, share: 0.75, off: new T.Vector3(s * 0.95, 0, 0), quick: 1.25 })));
    case 'redhawk':
      return punch({ size: 2.1, share: 1.4, fire: true, quick: 1.2 });
    case 'colossus':
      return punch({ size: 3, share: 1.4, quick: 1.5 });
    case 'cyclone': case 'festival':
      return new GreatBall(r, c, true);
    case 'typhoon':
      return new Twister(r, { ...c, power: c.power * 1.3 }, 1.6);
    case 'nightfall':
      return new Many(r, c, [new Domain(r, { ...c, power: c.power * 0.6 }), new GreatBall(r, c)]);
  }
  switch (c.style) {
    case 'STORM': return new Barrage(r, c);
    case 'BEAM': {
      const w = new Wave(r, { ...c, power: c.power * 1.15 }, 2.1, 2);
      w.release();
      return w;
    }
    case 'SWIFT': return new Flurry(r, c);
    case 'TRAP': return new Collapse(r, c, false);
    case 'DRAIN': return new Collapse(r, c, true);
    case 'BURN': return new Pillars(r, c);
    case 'CHILL': return new Freeze(r, c);
    case 'GUARD':
      r.guard(6, c.palette.main, c.palette.core);
      return new GreatBall(r, { ...c, power: c.power * 0.7 });
    default: return new GreatBall(r, c);
  }
}

/** Signs trained in the Dojo use one of six plain effects, so each borrows the closest technique. */
export function makeSpell(r: Realm, c: Cast): Spell {
  if (c.ultimate) return new Ultimate(r, c, () => ultimate(r, c));
  switch (c.vfx) {
    case 'bell': return new ErasingBall(r, c);
    case 'inkbreak': return new CrackedFist(r, c);
    case 'eclipse': case 'ring': return new Domain(r, c);
    case 'stag': return new Stag(r, c);
    case 'lantern': return new Lanterns(r, c);
    case 'needle': case 'lightning': return new LightningDash(r, c);
    case 'river': case 'beam': return new Wave(r, c);
    case 'spire': return new Twister(r, c);
    case 'kites': return new Kites(r, c);
    case 'koi': case 'fire': return new Fireball(r, c);
    case 'hammer': return new SkyBall(r, c);
    case 'furnace': case 'aura': return new Aura(r, c);
    case 'rivets': return new Rivets(r, c);
    case 'guard': return new Guard(r, c);
    case 'pistol': return new StretchPunch(r, c, { size: 1.15, wait: 0, off: new T.Vector3(), share: 1 });
    default: return new SpiralSphere(r, c);
  }
}
