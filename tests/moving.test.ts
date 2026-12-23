/**
 * Plays made-up moving hands through the same tracker matching, sign reading and seal logic as the webcam:
 * shaky landmarks, dropped frames, slow cameras, and cupped hands that hide each other.
 */
import { describe, expect, it } from 'vitest';
import { COMBOS, POWERS } from '../src/data/presets';
import { DEMO_MOVES, moveDemoHand, newDemoHand, toHand, type DemoStep } from '../src/engine/demoHands';
import { KnnClassifier } from '../src/engine/gestureClassifier';
import { Tracker } from '../src/engine/handTracking';
import { SignReader } from '../src/engine/signReader';

interface Camera {
  fps: number;
  /** Landmark noise, as a share of the palm. */
  shake: number;
  /** Chance that a frame misses a hand. */
  miss: number;
  /** Chance that one of two touching hands is not seen. */
  cover: number;
}
const CAMERAS: Record<string, Camera> = {
  good: { fps: 30, shake: 0.012, miss: 0.02, cover: 0.5 },
  dim: { fps: 15, shake: 0.025, miss: 0.08, cover: 0.7 },
  slow: { fps: 10, shake: 0.02, miss: 0.05, cover: 0.6 },
};
type Style = 'straight' | 'relaxed' | 'dropped';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const chargeMs = (id: string) => POWERS.find((p) => p.id === id)!.chargeMs;

/** Performs the signs one after the other and returns everything that locked, and any ultimates. */
function perform(ids: string[], cam: Camera, seed: number, style: Style = 'straight', hold = 0.9) {
  const rnd = seeded(seed);
  const reader = new SignReader();
  reader.combos.setCombos(COMBOS);
  const tracker = new Tracker();
  const ctx = { allowed: new Set(POWERS.map((p) => p.id)), knn: new KnnClassifier(), face: null, chargeMs };
  const seals: string[] = [];
  const ultimates: string[] = [];
  let waves = 0;
  const a = newDemoHand(1, 0.8, 0.6, false);
  const b = newDemoHand(2, 1.1, 1.4, true);
  let now = 1000;

  const play = (s: Partial<DemoStep> & { seconds: number; gone?: boolean }) => {
    const size = 0.12;
    const two = s.hands === 2;
    const gap = ((s.gap ?? 0) * size) / 2;
    const y = s.gone ? 1.5 : s.raise ? 0.18 : 0.6;
    for (let t = 0; t < s.seconds; t += 1 / cam.fps) {
      // Hands move at their own speed whatever the camera does.
      for (let k = 0; k < 4; k++) {
        moveDemoHand(a, { x: two ? 0.88 - gap : 0.8, y, rot: s.rot ?? 0, size, pose: s.pose ?? 'relaxed' }, 1 / cam.fps / 4);
        moveDemoHand(b, { x: 0.88 + gap, y: two ? y : 1.5, rot: -(s.rot ?? 0), size, pose: s.pose ?? 'relaxed' }, 1 / cam.fps / 4);
      }
      now += 1000 / cam.fps;
      const touching = Math.abs(a.x - b.x) < size * 2 && Math.abs(a.y - b.y) < size;
      const hidden = touching && rnd() < cam.cover ? (rnd() < 0.8 ? b : a) : null;
      const seen = [a, b].filter((h) => h.y < 1.05 && h !== hidden && rnd() > cam.miss).map((h) => {
        const { pts, label, score } = toHand(h);
        const n = () => (rnd() + rnd() - 1) * cam.shake * 2 * size;
        return { label, score, pts: pts.map((p) => ({ x: p.x + n(), y: p.y + n(), z: p.z + n() * 1.5 })) };
      });
      tracker.matchHands(seen, now);
      const { cast, fire } = reader.read(tracker.hands, now, ctx);
      if (fire) waves++;
      if (cast) {
        seals.push(cast);
        const ultimate = reader.combos.push(cast, now);
        if (ultimate) ultimates.push(ultimate.id);
        else if (cast === 'river') reader.startWave(now, tracker.hands);
      }
    }
  };

  play({ seconds: 0.4 });
  for (const id of ids) {
    for (const step of DEMO_MOVES[id]) play({ ...step, seconds: id === 'hammer' ? 1.4 : id === 'river' || id === 'furnace' ? 1.2 : hold });
    if (style === 'relaxed') play({ seconds: 0.35 });
    if (style === 'dropped') play({ seconds: 0.7, gone: true });
  }
  play({ seconds: 0.5, gone: true });
  return { seals, ultimates, waves };
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const STYLES: Style[] = ['straight', 'relaxed', 'dropped'];

describe.each(Object.entries(CAMERAS))('moving hands on a %s camera', (_name, cam) => {
  it.each(POWERS.map((p) => p.id))('reads %s', (id) => {
    const results = SEEDS.map((seed) => perform([id], cam, seed).seals);
    expect(results.filter((s) => s.includes(id)).length, JSON.stringify(results)).toBeGreaterThanOrEqual(SEEDS.length - 1);
  });
  it('charges and lets go of the river', () => {
    for (const seed of SEEDS) expect(perform(['river'], cam, seed).waves).toBe(1);
  });
  it('does not mistake the open hands that push a river out for another sign', () => {
    for (const ids of [['river'], ['cranes', 'river']]) {
      const clean = SEEDS.filter((seed) => perform(ids, cam, seed).seals.at(-1) === 'river');
      expect(clean.length).toBeGreaterThanOrEqual(SEEDS.length - 1);
    }
  });
  it.each(COMBOS.map((c) => [c.id, c] as const))('chains %s', (_id, combo) => {
    const results = STYLES.flatMap((style) => SEEDS.map((seed) => perform(combo.sequence, cam, seed, style)));
    const good = results.filter((r) => r.ultimates.length === 1 && r.ultimates[0] === combo.id).length;
    expect(good, JSON.stringify(results.filter((r) => r.ultimates[0] !== combo.id || r.ultimates.length !== 1).slice(0, 4))).toBeGreaterThanOrEqual(results.length * 0.85);
  });
});
