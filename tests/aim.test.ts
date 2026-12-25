import { describe, expect, it } from 'vitest';
import { newDemoHand, toHand } from '../src/engine/demoHands';
import { palmCenter } from '../src/engine/gestureClassifier';
import { lerp, seeded, smooth } from '../src/engine/math';
import type { Face, Hand } from '../src/engine/types';
import { Lead, Lean, Reach, SteadyHands } from '../src/realm/aim';
import { edgeTurn, EYE, REST, VALLEY, Walker } from '../src/realm/walker';

const at = (id: number, x: number, y: number, size = 0.12): Hand => ({ ...toHand({ ...newDemoHand(id, x, y, false), size }), id });
const face = (x = 0.89, y = 0.35, height = 0.26): Face => {
  const p = { x, y, z: 0 };
  return { left: p, right: p, top: p, chin: p, center: p, width: height * 0.75, height, roll: 0 };
};

/** Films a hand at 30 frames a second with a camera's noise and delay, and draws the aim 60 times a second. */
function film(path: (t: number) => number, seconds: number) {
  const rnd = seeded(4);
  const noise = () => (rnd() + rnd() + rnd() - 1.5) * 0.005;
  const steady = new SteadyHands();
  let old: number | null = null;
  let oldAim = 0;
  const out: { t: number; real: number; now: number; before: number }[] = [];
  const zero = palmCenter(at(1, 0, 0)).x;
  for (let f = 0; f < seconds * 60; f++) {
    const t = f / 60;
    if (f % 2 === 0) {
      const h = at(1, path(Math.max(0, t - 0.03)) - zero, 0.5);
      const [dx, dy] = [noise(), noise()];
      h.pts = h.pts.map((p) => ({ x: p.x + dx, y: p.y + dy, z: p.z }));
      steady.read([h], t * 1000);
      // What the game did before: a blend on every reading, then a second one on every frame.
      const raw = palmCenter(h).x;
      old = old === null ? raw : lerp(old, raw, Math.min(1, 0.45 + Math.abs(raw - old) * 14));
      if (f === 0) oldAim = raw;
    }
    oldAim = lerp(oldAim, old!, 1 - Math.exp(-26 / 60));
    out.push({ t, real: path(t), now: palmCenter(steady.show(t * 1000)[0]).x, before: oldAim });
  }
  return out;
}
const spread = (v: number[]) => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
};
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe('the aim', () => {
  it('trembles less than before while the hand is still', () => {
    const rest = film(() => 0.8, 4).slice(60);
    const [now, before] = [spread(rest.map((r) => r.now)), spread(rest.map((r) => r.before))];
    expect(now).toBeLessThan(before);
    expect(now).toBeLessThan(0.0011);
  });

  it('trails a moving hand by less than a quarter of what it used to', () => {
    const move = film((t) => 0.4 + 0.3 * t, 2.5).slice(40);
    const [now, before] = [mean(move.map((r) => Math.abs(r.real - r.now))), mean(move.map((r) => Math.abs(r.real - r.before)))];
    expect(now).toBeLessThan(before / 4);
    expect(now).toBeLessThan(0.008);
  });

  it('comes to rest where a quick hand stops, without shooting far past it', () => {
    const stop = film((t) => 0.4 + 0.5 * smooth(0.5, 0.95, t), 2);
    expect(Math.max(...stop.map((r) => r.now)) - 0.9).toBeLessThan(0.04);
    for (const r of stop.filter((x) => x.t > 1.15)) expect(Math.abs(r.now - 0.9)).toBeLessThan(0.012);
  });

  it('keeps following the same hand while the other rests in view', () => {
    const lead = new Lead();
    expect(lead.pick([at(1, 0.6, 0.8), at(2, 1.1, 0.4)], 0)?.id).toBe(2);
    for (let t = 0; t < 2000; t += 33) expect(lead.pick([at(1, 0.6, 0.8), at(2, 1.1, 0.4 + t / 5000)], t)?.id).toBe(2);
    // It passes on when the other hand is raised instead, but not at the first flicker.
    expect(lead.pick([at(1, 0.6, 0.3), at(2, 1.1, 0.8)], 2033)?.id).toBe(2);
    expect(lead.pick([at(1, 0.6, 0.3), at(2, 1.1, 0.8)], 2300)?.id).toBe(1);
  });

  it.each([[16 / 9, 0.16], [16 / 9, 0.3], [4 / 3, 0.24], [4 / 3, 0.4]])('reaches every corner inside a picture %f wide with a face %f tall', (picture, tall) => {
    for (const screen of [16 / 9, 1.4, 0.5]) for (const x of [0.3, 0.5, 0.75]) {
      const r = new Reach();
      r.update(0.03, face(x * picture, 0.35, tall), picture, screen, false);
      for (const sx of [0, 1]) for (const sy of [0, 1]) {
        const px = r.zone.x + (sx - 0.5) * r.zone.h * screen;
        const py = r.zone.y + (sy - 0.42) * r.zone.h;
        if (r.zone.h * screen <= picture * 0.86) expect(px > 0.04 && px < picture - 0.04).toBe(true);
        expect(py > 0.04 && py < 0.96).toBe(true);
        expect(r.onScreen({ x: px, y: py }, screen).x).toBeCloseTo(sx, 5);
      }
    }
  });

  it('does not move under a still hand when the head sways', () => {
    const r = new Reach();
    r.update(0.03, face(), 16 / 9, 1.6, false);
    const first = r.onScreen({ x: 1, y: 0.6 }, 1.6);
    for (let i = 0; i < 300; i++) r.update(0.03, face(0.89 + Math.sin(i / 9) * 0.08, 0.35, 0.26 + Math.sin(i / 14) * 0.03), 16 / 9, 1.6, false);
    expect(r.onScreen({ x: 1, y: 0.6 }, 1.6)).toEqual(first);
    // Sitting down somewhere else does move it.
    for (let i = 0; i < 120; i++) r.update(0.03, face(1.25), 16 / 9, 1.6, false);
    expect(r.zone.x).toBeGreaterThan(1);
  });
});

describe('walking', () => {
  const open = () => Infinity;
  const walk = (w: Walker, seconds: number, s: Partial<typeof REST>, free: Parameters<Walker['update']>[2] = open) => {
    for (let i = 0; i < seconds * 60; i++) w.update(1 / 60, { ...REST, ...s }, free);
  };

  it('goes where it looks', () => {
    const w = new Walker();
    walk(w, 1, { forward: 1 });
    expect(w.z).toBeLessThan(1);
    expect(w.x).toBeCloseTo(0);
    w.reset();
    w.yaw = Math.PI / 2;
    walk(w, 1, { forward: 1 });
    expect(w.x).toBeGreaterThan(5);
    w.reset();
    walk(w, 1, { side: 1 });
    expect(w.x).toBeGreaterThan(5);
  });
  it('stops at walls and slides along them', () => {
    const w = new Walker();
    walk(w, 3, { forward: 1, side: 0.5 }, (_x, z, _dx, dz) => (dz < 0 ? z - 2 : Infinity));
    expect(w.z).toBeCloseTo(2, 1);
    expect(w.x).toBeGreaterThan(4);
  });
  it('never leaves the valley', () => {
    const w = new Walker();
    walk(w, 30, { forward: 1, run: true, side: 0.2 });
    expect(Math.hypot(w.x - VALLEY.x, w.z - VALLEY.z)).toBeLessThanOrEqual(VALLEY.r + 0.001);
  });
  it('lands after a jump', () => {
    const w = new Walker();
    w.jump();
    walk(w, 0.3, {});
    expect(w.y).toBeGreaterThan(1);
    expect(w.y).toBeLessThan(EYE);
    walk(w, 1, {});
    expect(w.y).toBe(0);
  });
  it('turns only when the aim is at the edge of the screen', () => {
    expect(edgeTurn({ x: 0.3, y: 0.6 })).toEqual({ turn: 0, tilt: -0 });
    expect(edgeTurn({ x: 0.98, y: 0.5 }).turn).toBeGreaterThan(0.6);
    expect(edgeTurn({ x: 0.01, y: 0.5 }).turn).toBeLessThan(-0.6);
    expect(edgeTurn({ x: 0.5, y: 0.01 }).tilt).toBeGreaterThan(0.5);
    // A held technique leaves more room to aim before the view turns.
    expect(edgeTurn({ x: 0.87, y: 0.5 }).turn).toBeGreaterThan(0.1);
    expect(edgeTurn({ x: 0.87, y: 0.5 }, true).turn).toBe(0);
    expect(edgeTurn({ x: 0.97, y: 0.5 }, true).turn).toBeGreaterThan(0.5);
  });
  it('looks all the way around, and never over its own shoulder upside down', () => {
    const w = new Walker();
    walk(w, 4, { turn: 1 });
    expect(w.yaw).toBeGreaterThan(Math.PI * 2);
    w.look(-9, 9);
    expect(w.yaw).toBeLessThan(0);
    expect(w.pitch).toBeLessThan(Math.PI / 2);
  });

  it('reads a lean, but not a head that merely moves', () => {
    const l = new Lean();
    const hold = (f: Face, s: number) => {
      for (let i = 0; i < s * 30; i++) l.update(1 / 30, f);
    };
    hold(face(), 1);
    hold(face(0.93, 0.36, 0.275), 2);
    expect([l.forward, l.side]).toEqual([0, 0]);
    hold(face(0.89, 0.35, 0.36), 1);
    expect(l.forward).toBeGreaterThan(0.8);
    hold(face(0.89, 0.35, 0.19), 1);
    expect(l.forward).toBeLessThan(-0.7);
    hold(face(1.1), 1);
    expect(l.side).toBeGreaterThan(0.8);
    l.update(1 / 30, null);
    expect(l.forward).toBe(0);
  });
});
