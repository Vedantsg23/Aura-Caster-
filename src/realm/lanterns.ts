/** Lost lanterns: small lights hidden around the valley. Walk up to one and it comes along. */
import * as T from 'three';
import { easeOutBack, rand } from '../engine/math';
import type { Realm } from './realm';
import { meshOf, toon, type Block } from './rubble';
import { prism } from './solid';

/** How near the player must come, level and in height. */
const NEAR = 3.6;
const REACH = 5.2;

export class Lantern {
  readonly pos = new T.Vector3();
  found = false;
  private g = new T.Group();
  private lamp: T.Mesh;
  private t = rand(0, 9);
  /** Seconds since it was found. */
  private going = 0;

  /** With a `perch` it rides on that block, so it comes down when the building does. */
  constructor(private realm: Realm, private at: T.Vector3, private perch: Block | null = null) {
    const paper = new T.MeshBasicMaterial({ color: new T.Color('#ffb03c').multiplyScalar(1.7) });
    const wood = toon({ vertexColors: true });
    this.lamp = new T.Mesh(meshOf(prism(8, 0.34, 0.42, 0.62), '#ffffff'), paper);
    const top = new T.Mesh(meshOf(prism(8, 0.46, 0.2, 0.18), '#7a2036'), wood);
    top.position.y = 0.4;
    const base = new T.Mesh(meshOf(prism(8, 0.24, 0.36, 0.14), '#7a2036'), wood);
    base.position.y = -0.38;
    this.g.add(this.lamp, top, base);
    realm.view.scene.add(this.g);
    this.pos.copy(at);
  }

  update(dt: number) {
    const { realm } = this;
    this.t += dt;
    if (this.found) {
      // It circles the player once, rising, and joins them.
      this.going += dt;
      const k = Math.min(1, this.going / 0.9);
      const goal = realm.view.place(Math.cos(k * 7) * 1.6, realm.view.eye.y - 0.4 + k, 4 + Math.sin(k * 7));
      this.pos.lerp(goal, 1 - Math.exp(-dt * 11));
      this.g.scale.setScalar(1 - easeOutBack(Math.max(0, k * 2 - 1)));
      realm.sparks.burst(this.pos, { count: 3, color: ['#ffd27a', '#ffffff'], speed: 1.5, size: 0.16, life: 0.5 });
      this.g.position.copy(this.pos);
      return;
    }
    if (this.perch) {
      const b = this.perch;
      // Once its roof goes, it lets go and floats down beside the ruin, never out of reach.
      if (b.gone || b.mesh.position.distanceTo(b.home) > 1.5) {
        this.perch = null;
        const off = this.pos.clone().sub(b.home).setY(0).clampLength(0, 4);
        this.at.copy(b.home).add(off).setY(2.2);
      } else this.at.copy(b.mesh.position).setY(b.mesh.position.y + b.radius * 0.7 + 0.6);
    }
    this.pos.lerp(this.at, 1 - Math.exp(-dt * 4));
    this.g.position.copy(this.pos);
    this.g.position.y += Math.sin(this.t * 1.8) * 0.16;
    this.g.rotation.y += dt * 0.7;
    this.g.rotation.z = Math.sin(this.t * 1.3) * 0.1;
    if (Math.random() < dt * 7) realm.sparks.burst(this.g.position, { count: 1, color: ['#ffd27a', '#ff9a3c'], speed: 0.9, size: 0.12, life: 1, gravity: -1.4 });
    const eye = realm.view.eye;
    if (Math.hypot(eye.x - this.pos.x, eye.z - this.pos.z) < NEAR && Math.abs(this.pos.y - eye.y) < REACH && realm.quest.phase === 'playing') {
      this.found = true;
      realm.audio.seal(3);
      realm.flashes.ring(this.pos, '#ffb03c', 3, 0.5, realm.view.way(0, 0, 1));
      realm.goal(300, this.pos, 'FOUND');
    }
  }
  get done() {
    return this.going > 0.95;
  }
  leave() {
    this.g.removeFromParent();
  }
}
