import * as T from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Rubble } from '../src/realm/rubble';
import { cottage, gate, tower } from '../src/realm/village';

const run = (r: Rubble, seconds: number) => {
  for (let i = 0; i < seconds * 30; i++) r.step(1 / 30);
};

describe('buildings', () => {
  beforeAll(() => Rubble.load());

  it('stands on its own once it is awake', () => {
    const r = new Rubble(new T.Scene());
    const all = [tower(r, 0, -15), cottage(r, 12, -15), gate(r, -12, -15)];
    all.forEach((h) => r.wake(h));
    run(r, 5);
    for (const h of all) expect(r.ruin(h)).toBeLessThan(0.02);
  });

  it('stays asleep until something touches it', () => {
    const r = new Rubble(new T.Scene());
    const h = tower(r, 0, -15);
    run(r, 0.5);
    expect(h.still).toBe(true);
    r.blast(new T.Vector3(0, 2, -13), 3, 14);
    expect(h.still).toBe(false);
  });

  it('comes down when it is hit hard', () => {
    const r = new Rubble(new T.Scene());
    const h = tower(r, 0, -15);
    r.blast(new T.Vector3(0, 2, -13), 4, 18, new T.Vector3(0, 0, -1));
    run(r, 4);
    expect(r.ruin(h)).toBeGreaterThan(0.4);
  });

  it('splits a stone into two that weigh the same as one', () => {
    const r = new Rubble(new T.Scene());
    tower(r, 0, -15);
    const b = r.blocks[0];
    const whole = b.volume;
    const two = r.split(b, new T.Vector3(0, 1, 0), b.mesh.position.y);
    expect(two?.above && two.below).toBeTruthy();
    expect(two!.above!.volume + two!.below!.volume).toBeCloseTo(whole, 3);
    expect(b.gone).toBe(true);
  });
});
