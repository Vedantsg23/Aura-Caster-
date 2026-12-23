import { describe, expect, it } from 'vitest';
import { COMBOS, POWERS, RULES } from '../src/data/presets';
import { BattleEngine, energyCost, TRAVEL, type Attack, type BattleEvent } from '../src/engine/battleEngine';
import { matchesChant } from '../src/engine/chant';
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

describe('charging', () => {
  it('fires once per hold and survives a dropped frame', () => {
    const t = new ChargeTracker();
    const m = { powerId: 'chidori', conf: 0.9, handIds: [0] };
    const fired: (string | null)[] = [];
    for (let now = 0; now <= 900; now += 33) fired.push(t.update(now === 99 ? null : m, now, () => 400));
    expect(fired.filter(Boolean)).toEqual(['chidori']);
  });
});

describe('settling', () => {
  it('does not charge while the fingers are still moving', () => {
    const t = new ChargeTracker();
    const m = { powerId: 'chidori', conf: 0.9, handIds: [0] };
    for (let now = 0; now <= 900; now += 33) expect(t.update(m, now, () => 350, 0)).toBeNull();
    const fired: (string | null)[] = [];
    for (let now = 933; now <= 1500; now += 33) fired.push(t.update(m, now, () => 350, 1));
    expect(fired.filter(Boolean)).toEqual(['chidori']);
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
  return { id, name: p.name, franchise: p.franchise, power: p.power, type: p.type, color: '#fff', ultimate: false, piercing: id === 'chidori', clashMultiplier: 1, boost: 1, ...over };
};
const fight = () => {
  const events: BattleEvent[] = [];
  const b = new BattleEngine((e) => events.push(e));
  b.start();
  b.update(2, [false, false]);
  return { b, events, run: (s: number, hold: [boolean, boolean] = [false, false]) => { for (let t = 0; t < s; t += 0.05) b.update(0.05, hold); } };
};

describe('versus arena', () => {
  it('lands an unanswered attack and spends energy', () => {
    const { b, run } = fight();
    const before = b.fighters[0].energy;
    expect(b.cast(0, attack('rasengan'))).toBe(true);
    expect(b.fighters[0].energy).toBe(before - energyCost(attack('rasengan').power));
    run(TRAVEL + 0.2);
    expect(b.fighters[1].hp).toBeLessThan(100);
    expect(b.fighters[0].hp).toBe(100);
  });
  it('clashes when both cast, and taps decide it', () => {
    const { b, events, run } = fight();
    b.cast(0, attack('kamehameha'));
    b.cast(1, attack('kamehameha'));
    expect(b.phase).toBe('clash');
    for (let i = 0; i < 20; i++) b.tap(1);
    run(0.1);
    expect(events.find((e) => e.type === 'clash-end')).toMatchObject({ winner: 1 });
    expect(b.fighters[0].hp).toBeLessThan(100);
  });
  it('lets Infinite Void cancel an early chakra attack', () => {
    const { b, events } = fight();
    b.cast(1, attack('rasengan'));
    b.cast(0, attack('void'));
    expect(events.at(-1)).toMatchObject({ type: 'negate', by: 0 });
    expect(b.phase).toBe('fight');
  });
  it('ends in a K.O. and refuses casts after it', () => {
    const { b, events, run } = fight();
    b.cast(0, attack('purple', { boost: 9 }));
    run(TRAVEL + 0.2);
    expect(events.at(-1)).toEqual({ type: 'ko', winner: 0 });
    expect(b.cast(1, attack('chidori'))).toBe(false);
  });
  it('calls a draw on time with equal health', () => {
    const { b, run } = fight();
    run(100);
    expect(b.phase).toBe('timeup');
    expect(b.winner).toBeNull();
  });
});

describe('dojo packs', () => {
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
    const k = POWERS.find((p) => p.id === 'kamehameha')!;
    expect(matchesChant('ok here goes kamehameha', k.chants)).toBe(true);
    expect(matchesChant('hello there', k.chants)).toBe(false);
  });
});
