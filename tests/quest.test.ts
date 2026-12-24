import { describe, expect, it } from 'vitest';
import { moveDemoHand, newDemoHand, toHand, type PoseName } from '../src/engine/demoHands';
import { lineOf, PinchReader, pinches } from '../src/realm/pinch';
import { HEARTS, Quest } from '../src/realm/quest';
import { box, dot, frustum, massOf, prism, slice, type Plane, type Solid } from '../src/realm/solid';

/** Every edge of a closed surface is used once in each direction. */
function closed(s: Solid) {
  const edges = new Map<string, number>();
  for (const { loop } of s.faces) loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length];
    edges.set(`${a}>${b}`, (edges.get(`${a}>${b}`) ?? 0) + 1);
  });
  return [...edges].every(([k, n]) => n === 1 && edges.get(k.split('>').reverse().join('>')) === 1);
}

describe('solids', () => {
  const shapes: [string, Solid, number][] = [
    ['box', box(2, 3, 4), 24],
    ['pyramid', prism(4, Math.SQRT2, 0, 3, Math.PI / 4), 4],
    ['frustum', frustum(2, 2, 1, 1, 1), 7 / 3],
    ['drum', prism(8, 1, 1, 1), 2 * Math.SQRT2],
  ];
  it.each(shapes)('%s is closed and faces outward', (_, s, volume) => {
    expect(closed(s)).toBe(true);
    expect(massOf(s).volume).toBeCloseTo(volume, 5);
  });

  it.each(shapes)('%s keeps its whole volume through many cuts', (_, s) => {
    const whole = massOf(s).volume;
    for (let i = 0; i < 60; i++) {
      const a = i * 0.7;
      const n: Plane['n'] = [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8];
      const cut = slice(s, { n, d: 0.4 * Math.sin(i * 1.7) });
      if (!cut) continue;
      expect(closed(cut.above) && closed(cut.below)).toBe(true);
      const [up, down] = [massOf(cut.above), massOf(cut.below)];
      expect(up.volume).toBeGreaterThan(0);
      expect(down.volume).toBeGreaterThan(0);
      expect(up.volume + down.volume).toBeCloseTo(whole, 5);
      expect(dot(n, up.center)).toBeGreaterThan(dot(n, down.center));
    }
  });

  it('can cut a piece again', () => {
    const one = slice(box(2, 2, 2), { n: [0, 1, 0], d: 0 })!;
    const two = slice(one.above, { n: [1, 0, 0], d: 0.3 })!;
    expect(massOf(two.above).volume + massOf(two.below).volume).toBeCloseTo(4, 5);
  });
  it('cuts cleanly through corners', () => {
    const cut = slice(box(2, 2, 2), { n: [Math.SQRT1_2, Math.SQRT1_2, 0], d: 0 })!;
    expect(closed(cut.above) && closed(cut.below)).toBe(true);
    expect(massOf(cut.above).volume).toBeCloseTo(4, 5);
  });
  it('misses what the line does not reach', () => {
    expect(slice(box(1, 1, 1), { n: [0, 1, 0], d: 2 })).toBeNull();
    expect(slice(box(1, 1, 1), { n: [0, 1, 0], d: 0.4999 })).toBeNull();
  });
});

const posed = (pose: PoseName, x = 0.8, y = 0.5) => {
  const h = newDemoHand(-1, x, y, false);
  for (let i = 0; i < 80; i++) moveDemoHand(h, { x, y, rot: 0, size: 0.12, pose }, 0.05);
  return toHand(h);
};

describe('the cut', () => {
  it('is only read from thumb and index together', () => {
    expect(pinches(posed('pinch'))).toBe(true);
    for (const p of ['relaxed', 'palm', 'fist', 'peace', 'crossed', 'snap', 'cup', 'horns', 'shaka', 'point', 'three', 'gun', 'thumb'] as const) expect(pinches(posed(p)), p).toBe(false);
  });
  it('draws while pinched and cuts on release', () => {
    const r = new PinchReader();
    let t = 0;
    for (let i = 0; i <= 10; i++) expect(r.update([posed('pinch', 0.4 + i * 0.05)], (t += 33)).cut).toBeNull();
    const { cut } = r.update([posed('palm', 0.9)], (t += 33));
    expect(cut![1].x - cut![0].x).toBeCloseTo(0.5, 1);
    expect(r.update([posed('palm', 0.9)], (t += 33)).cut).toBeNull();
  });
  it('survives a short loss of the hand', () => {
    const r = new PinchReader();
    r.update([posed('pinch', 0.4)], 0);
    r.update([posed('pinch', 0.6)], 60);
    expect(r.update([], 120).drawing).toBe(true);
    expect(r.update([posed('pinch', 0.9)], 180).drawing).toBe(true);
    expect(r.update([], 400).cut).not.toBeNull();
  });
  it('ignores a pinch that goes nowhere', () => {
    expect(lineOf([{ x: 0.5, y: 0.5 }, { x: 0.53, y: 0.5 }])).toBeNull();
  });
});

describe('quest rules', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it('wins when every goal is met and keeps the best run', () => {
    const store = memory();
    const q = new Quest(store);
    q.start('towers');
    q.tick(20);
    expect([q.advance(), q.advance(), q.advance()]).toEqual([false, false, true]);
    expect([q.phase, q.stars]).toEqual(['won', 3]);
    q.start('towers');
    q.tick(300);
    for (let i = 0; i < 3; i++) q.advance();
    expect(q.stars).toBe(2);
    expect(new Quest(store).best.towers).toMatchObject({ stars: 3, seconds: 20 });
  });
  it('loses a heart at a time, never two at once', () => {
    const q = new Quest();
    q.start('giant');
    expect([q.hurt(), q.hurt()]).toEqual([true, false]);
    for (let i = 1; i < HEARTS; i++) {
      q.tick(2);
      q.hurt();
    }
    expect(q.phase).toBe('lost');
  });
  it('pays more for a chain and forgets it after a pause', () => {
    const q = new Quest();
    q.start('imps');
    expect(q.hit(100)).toBe(100);
    expect(q.hit(100)).toBe(110);
    q.tick(4);
    expect(q.hit(100)).toBe(100);
  });
  it('never ends in the playground', () => {
    const q = new Quest();
    q.start('playground');
    expect([q.hurt(), q.advance(), q.phase]).toEqual([false, false, 'playing']);
  });
  it('starts clean when the saved record is damaged', () => {
    expect(new Quest({ getItem: () => '{oops', setItem: () => {} }).best).toEqual({});
  });
});
