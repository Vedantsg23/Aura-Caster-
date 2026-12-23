import { describe, expect, it } from 'vitest';
import { COMBOS, POWERS, RULES } from '../src/data/presets';
import { BattleEngine, energyCost, TRAVEL, type Attack, type BattleEvent } from '../src/engine/battleEngine';
import { matchesChant } from '../src/engine/chant';
import { comboTip, SIGN_GUIDE } from '../src/data/guide';
import { Dummy, DUMMY_HP } from '../src/engine/dummy';
import { LESSONS, Trainer } from '../src/engine/trainer';
import { ChargeTracker, ComboEngine, OverdriveTracker } from '../src/engine/comboEngine';
import { emptyPack, mergePacks, parsePack, serialisePack } from '../src/engine/storage';

const combos = () => {
  const c = new ComboEngine();
  c.setCombos(COMBOS);
  return c;
};

describe('seal combos', () => {
  it.each(COMBOS.map((c) => [c.name, c] as const))('completes %s', (_n, combo) => {
    const c = combos();
    const out = combo.sequence.map((id, i) => c.push(id, 1000 + i * 1500));
    expect(out.slice(0, -1).every((x) => x === null)).toBe(true);
    expect(out[out.length - 1]?.id).toBe(combo.id);
  });
  it('forgets the chain after the window closes', () => {
    const c = combos();
    const seq = COMBOS[0].sequence;
    c.push(seq[0], 0);
    expect(c.state(RULES.sealWindowMs + 1).chain).toEqual([]);
    expect(seq.slice(1).map((id, i) => c.push(id, RULES.sealWindowMs + 1 + i))).not.toContain(COMBOS[0]);
  });
});

describe('chains that get messy', () => {
  it('skips a sign that was only passed through', () => {
    const c = combos();
    c.push('inkbreak', 0);
    c.push('bell', 800);
    c.push('rivets', 1500);
    expect(c.push('eclipse', 2200)?.id).toBe('u-night');
  });
  it('prefers the long chain over a short one hidden inside a misread', () => {
    const c = combos();
    c.push('needle', 0);
    c.push('kites', 800);
    c.push('cranes', 1600);
    expect(c.push('river', 2300)?.id).toBe('u-stars');
  });
  it('still lets a new chain start halfway through another', () => {
    const c = combos();
    c.push('stag', 0);
    c.push('cranes', 800);
    c.push('needle', 1600);
    expect(c.push('cranes', 2400)?.id).toBe('u-cyclone');
  });
  it('holding a sign keeps the window open', () => {
    const c = combos();
    c.push('needle', 0);
    c.hold(6000);
    expect(c.push('spire', 6000 + RULES.sealWindowMs - 1)?.id).toBe('u-loom');
  });
  it('has no combo that hides another', () => {
    for (const a of COMBOS) {
      for (const b of COMBOS) {
        if (a === b) continue;
        const cut = b.sequence.slice(0, -1);
        const at = cut.findIndex((_, i) => a.sequence.every((s, k) => cut[i + k] === s));
        expect(at, `${a.name} fires before ${b.name} is finished`).toBe(-1);
      }
    }
    expect(new Set(COMBOS.map((c) => c.sequence.join())).size).toBe(COMBOS.length);
  });
});

describe('charging', () => {
  it('fires once per hold and survives a dropped frame', () => {
    const t = new ChargeTracker();
    const m = { powerId: 'needle', conf: 0.9, handIds: [0] };
    const fired: (string | null)[] = [];
    for (let now = 0; now <= 900; now += 33) fired.push(t.update(now === 99 ? null : m, now, () => 400));
    expect(fired.filter(Boolean)).toEqual(['needle']);
  });
});

describe('settling', () => {
  it('waits for moving fingers, but not forever', () => {
    const m = { powerId: 'needle', conf: 0.9, handIds: [0] };
    const firedAt = (steady: number) => {
      const t = new ChargeTracker();
      for (let now = 0; now <= 1500; now += 33) if (t.update(m, now, () => 350, steady)) return now;
      return Infinity;
    };
    expect(firedAt(0)).toBeGreaterThan(firedAt(1) + RULES.settleMs - 40);
    expect(firedAt(0)).toBeLessThan(350 + RULES.settleMs + 60);
  });
});

describe('overdrive', () => {
  it('needs three different techniques', () => {
    const o = new OverdriveTracker();
    expect([o.push('a', 0), o.push('a', 500), o.push('a', 900)]).toEqual([false, false, false]);
    expect([o.push('b', 1200), o.push('c', 1600)]).toEqual([false, true]);
  });
});

const attack = (id: string, over: Partial<Attack> = {}): Attack => {
  const p = [...POWERS].find((x) => x.id === id)!;
  return { id, name: p.name, school: p.school, power: p.power, type: p.type, color: '#fff', vfx: p.vfx, palette: p.palette, hits: p.hits ?? 1, ultimate: false, piercing: id === 'needle', clashMultiplier: 1, boost: 1, ...over };
};
const fight = () => {
  const events: BattleEvent[] = [];
  const b = new BattleEngine((e) => events.push(e));
  b.start();
  b.update(2, [false, false]);
  return { b, events, run: (s: number, hold: [boolean, boolean] = [false, false]) => { for (let t = 0; t < s; t += 0.05) b.update(0.05, hold); } };
};

describe('versus arena', () => {
  const ult = (style: Attack['style'], over: Partial<Attack> = {}) => attack('cranes', { power: 120, ultimate: true, style, ...over });
  it('a raised guard stops most of one attack, unless it pierces', () => {
    const damage = (guard: boolean, piercing: boolean) => {
      const { b, run } = fight();
      if (guard) b.cast(1, attack('guard'));
      b.cast(0, attack('needle', { piercing }));
      run(TRAVEL + 0.2);
      return 100 - b.fighters[1].hp;
    };
    expect(damage(true, false)).toBeLessThan(damage(false, false) * 0.5);
    expect(damage(true, true)).toBe(damage(false, true));
  });
  it('lands multi-hit attacks blow by blow, for the same total', () => {
    const { b, events, run } = fight();
    b.cast(0, attack('rivets'));
    run(TRAVEL + 0.06);
    expect(events.filter((e) => e.type === 'hit')).toHaveLength(1);
    run(0.6);
    const hits = events.filter((e) => e.type === 'hit');
    expect(hits).toHaveLength(3);
    expect(hits.map((h) => h.type === 'hit' && h.last)).toEqual([false, false, true]);
    expect(100 - b.fighters[1].hp).toBeCloseTo(13, -1);
  });
  it('gives every ultimate style its own effect', () => {
    const play = (style: Attack['style'], seconds = TRAVEL + 0.2) => {
      const { b, run } = fight();
      b.fighters[0].hp = 50;
      b.cast(0, ult(style));
      run(seconds);
      return b;
    };
    expect(play('SWIFT', TRAVEL * 0.7).fighters[1].hp).toBeLessThan(100);
    expect(play('TRAP').fighters[1].hp).toBe(100);
    expect(play('TRAP', TRAVEL * 1.6).fighters[1].hp).toBeLessThan(play('BURST').fighters[1].hp);
    expect(play('DRAIN').fighters[0].hp).toBeGreaterThan(50);
    expect(play('CHILL').fighters[1].energy).toBeLessThan(play('BURST').fighters[1].energy - 15);
    expect(play('BURN', TRAVEL + 3.5).fighters[1].hp).toBeLessThan(play('BURST', TRAVEL + 3.5).fighters[1].hp);
    expect(play('GUARD', 0.1).fighters[0].guard).toBeGreaterThan(0);
  });
  it('lands an unanswered attack and spends energy', () => {
    const { b, run } = fight();
    const before = b.fighters[0].energy;
    expect(b.cast(0, attack('cranes'))).toBe(true);
    expect(b.fighters[0].energy).toBe(before - energyCost(attack('cranes')));
    run(TRAVEL + 0.2);
    expect(b.fighters[1].hp).toBeLessThan(100);
    expect(b.fighters[0].hp).toBe(100);
  });
  it('clashes when both cast, and taps decide it', () => {
    const { b, events, run } = fight();
    b.cast(0, attack('river'));
    b.cast(1, attack('river'));
    expect(b.phase).toBe('clash');
    for (let i = 0; i < 20; i++) b.tap(1);
    run(0.1);
    expect(events.find((e) => e.type === 'clash-end')).toMatchObject({ winner: 1 });
    expect(b.fighters[0].hp).toBeLessThan(100);
  });
  it('lets a night technique cancel an early gale attack', () => {
    const { b, events } = fight();
    b.cast(1, attack('cranes'));
    b.cast(0, attack('eclipse'));
    expect(events.at(-1)).toMatchObject({ type: 'negate', by: 0 });
    expect(b.phase).toBe('fight');
  });
  it('ends in a K.O. and refuses casts after it', () => {
    const { b, events, run } = fight();
    b.cast(0, attack('bell', { boost: 9 }));
    run(TRAVEL + 0.2);
    expect(events.at(-1)).toEqual({ type: 'ko', winner: 0 });
    expect(b.cast(1, attack('needle'))).toBe(false);
  });
  it('calls a draw on time with equal health', () => {
    const { b, run } = fight();
    run(100);
    expect(b.phase).toBe('timeup');
    expect(b.winner).toBeNull();
  });
});

describe('dojo packs', () => {
  it('opens packs saved by the first version', () => {
    const old = JSON.stringify({ ...emptyPack(), combos: [{ id: 'c', name: 'Mine', short: 'M', kanji: 'M', franchise: 'NARUTO', sequence: ['rasengan', 'void'], power: 125, vfx: 'shuriken', palette: POWERS[0].palette }] });
    expect(parsePack(old).combos[0]).toMatchObject({ school: 'GALE', sequence: ['cranes', 'eclipse'], vfx: 'cyclone' });
  });
  it('round-trips and rejects junk', () => {
    const pack = { ...emptyPack(), combos: [{ ...COMBOS[0], id: 'c-mine', custom: true }] };
    const back = parsePack(serialisePack(pack));
    expect(back.combos[0].id).toBe('c-mine');
    expect(mergePacks(back, back).combos).toHaveLength(1);
    expect(() => parsePack('{"hello":1}')).toThrow();
    expect(() => parsePack('nope')).toThrow();
  });
});

describe('chants', () => {
  it('finds a technique inside a sentence', () => {
    const k = POWERS.find((p) => p.id === 'river')!;
    expect(matchesChant('ok here goes kame hame ha', k.chants)).toBe(true);
    expect(matchesChant('hello there', k.chants)).toBe(false);
  });
});

describe('training', () => {
  it('counts the asked sign, then moves on, then remembers', () => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    const t = new Trainer(store);
    expect(t.target).toBe('cranes');
    expect(t.onSeal('needle')).toBeNull();
    expect([t.onSeal('cranes'), t.onSeal('cranes')]).toEqual(['rep', 'goal']);
    for (const id of ['needle', 'needle', 'inkbreak']) t.onSeal(id);
    expect(t.onSeal('inkbreak')).toBe('lesson');
    expect(new Trainer(store).view().index).toBe(1);
  });
  it('walks through a combo one sign at a time', () => {
    const t = new Trainer();
    t.practise('u-cyclone');
    const seen = [t.target];
    t.follow(['cranes']);
    seen.push(t.target);
    t.follow(['cranes', 'needle']);
    seen.push(t.target);
    expect(seen).toEqual(['cranes', 'needle', 'cranes']);
    expect([1, 2, 3].map(() => t.onUltimate('u-cyclone'))).toEqual(['rep', 'rep', 'lesson']);
  });
  it('only asks for signs and combos that exist', () => {
    for (const g of LESSONS.flatMap((l) => l.goals)) {
      if (g.kind === 'sign') expect(POWERS.map((p) => p.id)).toContain(g.id);
      if (g.kind === 'combo') expect(COMBOS.map((c) => c.id)).toContain(g.id);
    }
    const taught = new Set(LESSONS.flatMap((l) => l.goals.flatMap((g) => (g.kind === 'sign' ? [g.id] : []))));
    expect(POWERS.filter((p) => !taught.has(p.id))).toEqual([]);
  });
});

describe('the practice dummy', () => {
  it('sways, breaks and puts itself back together', () => {
    const d = new Dummy();
    d.hit({ damage: 30, dir: 1, big: false });
    d.update(0.1);
    expect(d.lean).toBeGreaterThan(0.02);
    for (let i = 0; i < 60; i++) d.update(0.1);
    expect(Math.abs(d.lean)).toBeLessThan(0.02);
    expect(d.hit({ damage: 999, dir: 1, big: true }).broke).toBe(true);
    expect(d.hit({ damage: 10, dir: 1, big: false }).damage).toBe(0);
    for (let i = 0; i < 40; i++) d.update(0.1);
    expect([d.standing, d.hp]).toEqual([true, DUMMY_HP]);
  });
});

describe('the how-to-cast guide', () => {
  it('covers every sign and every combo', () => {
    for (const p of POWERS) {
      expect(SIGN_GUIDE[p.id].steps.length, p.id).toBeGreaterThanOrEqual(3);
      expect(SIGN_GUIDE[p.id].mistakes.length, p.id).toBeGreaterThanOrEqual(2);
    }
    for (const c of COMBOS) expect(comboTip(c.id), c.id).not.toBe('');
  });
});
