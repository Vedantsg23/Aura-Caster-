import { describe, expect, it } from 'vitest';
import { POWERS } from '../src/data/presets';
import { DEMO_MOVES, moveDemoHand, newDemoHand, toHand, type PoseName } from '../src/engine/demoHands';
import { coachSign, features, KnnClassifier, measure, resolveSign, scorePoses } from '../src/engine/gestureClassifier';
import type { Hand } from '../src/engine/types';
import { aimOf } from '../src/engine/vfx/rubber';

const hand = (pose: PoseName, x = 0.9, y = 0.6, rot = 0, mirror = false, id = 0, size = 0.12): Hand => {
  const h = newDemoHand(id, x, y, mirror);
  for (let i = 0; i < 80; i++) moveDemoHand(h, { x, y, rot, size, pose }, 0.1);
  return toHand(h);
};
const allowed = new Set(POWERS.map((p) => p.id));
const ctx = (knn = new KnnClassifier(), ids: ReadonlySet<string> = allowed) => ({ allowed: ids, knn, face: null });

describe('built-in signs', () => {
  for (const [id, steps] of Object.entries(DEMO_MOVES)) {
    it(`reads ${id}`, () => {
      const s = steps[0];
      const y = s.raise ? 0.2 : 0.6;
      const gap = ((s.gap ?? 0) * 0.12) / 2;
      const hands = s.hands === 2 ? [hand(s.pose, 0.9 - gap, y, s.rot, false, 0), hand(s.pose, 0.9 + gap, y, -s.rot, true, 1)] : [hand(s.pose, 0.9, y, s.rot)];
      expect(resolveSign(hands, ctx())?.powerId).toBe(id);
    });
  }
  it('works for either hand', () => {
    expect(resolveSign([hand('peace', 0.9, 0.6, 0, true)], ctx())?.powerId).toBe('needle');
    expect(resolveSign([hand('crossed', 0.9, 0.6, 0, true)], ctx())?.powerId).toBe('eclipse');
  });
  it('ignores a relaxed hand', () => {
    const h = hand('relaxed');
    expect(resolveSign([h], ctx()), JSON.stringify([measure(h), scorePoses(measure(h))])).toBeNull();
  });
  it('reads crossed fingers at any angle when only one of the two powers is equipped', () => {
    expect(resolveSign([hand('crossed')], ctx(undefined, new Set(['koi'])))?.powerId).toBe('koi');
  });
  it('respects the school filter', () => {
    expect(resolveSign([hand('peace')], ctx(undefined, new Set(['eclipse'])))).toBeNull();
  });
});

describe('trained signs', () => {
  const knn = new KnnClassifier();
  knn.load([{ powerId: 'mine', hands: 1, samples: [-0.1, 0, 0.1].map((r) => ({ v: features([hand('cup', 0.9, 0.6, r)]) })) }]);
  const mine = new Set([...allowed, 'mine']);
  it('matches at another position and size', () => {
    expect(resolveSign([hand('cup', 0.4, 0.4, 0.05, false, 0, 0.2)], ctx(knn, mine))?.powerId).toBe('mine');
  });
  it('matches with the other hand', () => {
    expect(knn.classify([hand('cup', 0.9, 0.6, 0, true)])?.powerId).toBe('mine');
  });
  it('does not swallow different signs', () => {
    expect(resolveSign([hand('fist')], ctx(knn, mine))?.powerId).toBe('inkbreak');
    expect(resolveSign([hand('peace')], ctx(knn, mine))?.powerId).toBe('needle');
  });
});

describe('guidance', () => {
  it('names the closest sign and what to change', () => {
    // Two fingers side by side while only the crossed-finger technique is equipped.
    expect(coachSign([hand('peace')], new Set(['eclipse']))).toMatchObject({ powerId: 'eclipse', tip: expect.stringContaining('Cross') });
  });
  it('says what to fix on the way to one chosen sign', () => {
    expect(coachSign([hand('fist')], allowed, 'guard')).toMatchObject({ powerId: 'guard', tip: expect.stringContaining('thumb') });
    expect(coachSign([hand('crossed')], allowed, 'koi')).toMatchObject({ tip: expect.stringContaining('sideways') });
    expect(coachSign([hand('palm')], allowed, 'river')).toMatchObject({ tip: expect.stringContaining('other hand') });
    expect(coachSign([hand('horns')], allowed, 'stag')).toBeNull();
  });
  it('stays quiet when the sign is already right', () => {
    expect(coachSign([hand('fist')], new Set(['inkbreak']))).toBeNull();
  });
  it('accepts an open palm with the fingers closed together', () => {
    const h = hand('palm');
    for (const [f, x] of [[5, -0.14], [9, 0], [13, 0.12], [17, 0.24]] as const) for (let k = 1; k < 4; k++) h.pts[f + k].x = 0.9 + x * 0.12;
    expect(resolveSign([h], ctx())?.powerId).toBe('cranes');
  });
});

describe('fists', () => {
  const read = (h: Hand, current: string | null = null) => resolveSign([h], { ...ctx(), current })?.powerId;
  it('casts upright and sideways fists apart, whichever way the punch goes', () => {
    for (const rot of [-0.5, 0, 0.5]) expect(read(hand('fist', 0.9, 0.6, rot)), `${rot}`).toBe('inkbreak');
    for (const rot of [-1.9, -1.45, 1.3, 1.9]) for (const mirror of [false, true]) expect(read(hand('fist', 0.9, 0.6, rot, mirror)), `${rot}`).toBe('pistol');
  });
  it('does not flicker at the angle between them', () => {
    const h = hand('fist', 0.9, 0.6, 0.98);
    expect(read(h, 'pistol')).toBe('pistol');
    expect(read(h, 'inkbreak')).toBe('inkbreak');
  });
  it('is not a punch when it comes at the lens or hangs down', () => {
    const h = hand('fist', 0.9, 0.6, 1.45);
    // Foreshortened: the arm runs into the picture instead of across it.
    for (const p of h.pts) [p.x, p.z] = [0.9 + (p.x - 0.9) * 0.3, p.z + (p.x - 0.9) * 0.95];
    expect(read(h)).not.toBe('pistol');
    expect(read(hand('fist', 0.9, 0.6, 2.8))).not.toBe('pistol');
  });
  it('tells a learner which way to turn the fist', () => {
    expect(coachSign([hand('fist')], allowed, 'pistol')).toMatchObject({ tip: expect.stringContaining('sideways') });
    expect(coachSign([hand('fist', 0.9, 0.6, 1.45)], allowed, 'pistol')).toBeNull();
    expect(coachSign([hand('fist', 0.9, 0.6, 1.45)], allowed, 'inkbreak')).toMatchObject({ tip: expect.stringContaining('ceiling') });
  });
});

describe('the stretched arm', () => {
  it('goes the way the fist points, but never away from its target', () => {
    const at = (x: number, y: number) => ({ wrist: { x: 0, y: 0 }, knuckle: { x, y } });
    expect(aimOf(at(10, -3), 1)).toBeCloseTo(Math.atan2(-3, 10));
    expect(Math.cos(aimOf(at(-10, -3), -1))).toBeLessThan(0);
    expect(Math.sin(aimOf(at(-10, -3), -1))).toBeLessThan(0);
    expect(aimOf(at(-10, 0), 1)).toBe(0);
    expect(aimOf(at(0, -10), 1)).toBe(0);
  });
});
