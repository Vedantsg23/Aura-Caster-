/** Saves trained signs and custom combos in localStorage, and packs them for sharing. */
import type { TrainedSign } from './gestureClassifier';
import { COMBOS, SCHOOLS, ULTIMATE_PRESETS } from '../data/presets';
import type { Combo, Power } from './types';

const KEY = 'aura-caster/dojo/v1';

export interface DojoPack {
  format: 'aura-caster-pack';
  version: 1;
  powers: Power[];
  signs: TrainedSign[];
  combos: Combo[];
}

export const emptyPack = (): DojoPack => ({ format: 'aura-caster-pack', version: 1, powers: [], signs: [], combos: [] });

export function loadPack(): DojoPack {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parsePack(raw) : emptyPack();
  } catch {
    return emptyPack();
  }
}

/** Returns false when the browser refuses, for example when storage is full or blocked. */
export function savePack(pack: DojoPack): boolean {
  try {
    localStorage.setItem(KEY, serialisePack(pack));
    return true;
  } catch {
    return false;
  }
}

/** Rounds feature values, which keeps saved packs small. */
export const serialisePack = (pack: DojoPack) =>
  JSON.stringify(pack, (_, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v));

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 200;
const isHex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const isPalette = (p: unknown) => {
  const q = p as Record<string, unknown> | null;
  return !!q && isHex(q.main) && isHex(q.accent) && isHex(q.core);
};
const VFX = new Set(['orb', 'lightning', 'fire', 'ring', 'beam', 'aura']);
const ULT_VFX = new Set<string>([...COMBOS.map((c) => c.vfx), ...ULTIMATE_PRESETS.map((u) => u.id)]);
const SCHOOL = new Set(Object.keys(SCHOOLS));

/** Packs saved by the first version used other ids. They still open. */
const RENAMED: Record<string, string> = {
  void: 'eclipse', purple: 'bell', blackflash: 'inkbreak', rasengan: 'cranes', chidori: 'needle', kamehameha: 'river', katon: 'koi', spiritbomb: 'hammer', saiyan: 'furnace',
  overdrive: 'nightfall', shuriken: 'cyclone', finalbeam: 'molten',
};
const OLD_SCHOOL: Record<string, string> = { JJK: 'VEIL', NARUTO: 'GALE', DBZ: 'FORGE' };
const rename = (id: string) => RENAMED[id] ?? id;
function modernise(p: DojoPack) {
  for (const x of [...p.powers, ...p.combos] as unknown as (Record<string, unknown> | null)[]) {
    if (!x) continue;
    if (typeof x.franchise === 'string') x.school = OLD_SCHOOL[x.franchise] ?? x.franchise;
    delete x.franchise;
    if (typeof x.vfx === 'string') x.vfx = rename(x.vfx);
    if (x.type === 'VOID') x.type = 'NIGHT';
    if (Array.isArray(x.sequence)) x.sequence = x.sequence.map((s) => (typeof s === 'string' ? rename(s) : s));
  }
  for (const s of p.signs) if (typeof s?.powerId === 'string') s.powerId = rename(s.powerId);
}
/** One hand has 20 landmarks and 20 bones, 3 values each. Two hands add a 2-value offset. */
const FEATURE_LENGTH = { 1: 120, 2: 242 } as const;

/** Parses and validates a pack. Throws a readable error, because packs come from other people. */
export function parsePack(text: string): DojoPack {
  let p: DojoPack;
  try {
    p = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (p?.format !== 'aura-caster-pack' || !Array.isArray(p.powers) || !Array.isArray(p.signs) || !Array.isArray(p.combos)) {
    throw new Error('That file is not an Aura Caster pack.');
  }
  modernise(p);
  const powers = p.powers.filter(
    (x) => isStr(x?.id) && isStr(x.name) && isStr(x.short) && VFX.has(x.vfx) && SCHOOL.has(x.school) && isPalette(x.palette) && Number.isFinite(x.power),
  );
  const signs = p.signs.filter((s) => {
    const len = FEATURE_LENGTH[s?.hands];
    return (
      isStr(s?.powerId) &&
      !!len &&
      Array.isArray(s.samples) &&
      s.samples.length <= 60 &&
      s.samples.every((q) => Array.isArray(q?.v) && q.v.length === len && q.v.every(Number.isFinite))
    );
  });
  const combos = p.combos.filter(
    (c) =>
      isStr(c?.id) && isStr(c.name) && isStr(c.short) && ULT_VFX.has(c.vfx) && SCHOOL.has(c.school) && isPalette(c.palette) &&
      Number.isFinite(c.power) && Array.isArray(c.sequence) && c.sequence.length >= 2 && c.sequence.length <= 3 && c.sequence.every(isStr),
  );
  return {
    ...emptyPack(),
    powers: powers.map((x) => ({
      ...x, power: Math.min(100, Math.max(50, x.power)), chargeMs: 350, hands: x.hands === 2 ? 2 : 1, custom: true,
      kanji: isStr(x.kanji) ? x.kanji : x.name, chants: [x.name.toLowerCase()], sign: 'Your trained sign', type: isStr(x.type) ? x.type : 'CUSTOM',
    })),
    signs,
    combos: combos.map((c) => ({
      ...c, power: Math.min(140, Math.max(120, c.power)), custom: true, kanji: isStr(c.kanji) ? c.kanji : c.name, chants: [c.name.toLowerCase()],
    })),
  };
}

/** Adds an imported pack to the current one. Imported entries replace entries with the same id. */
export function mergePacks(base: DojoPack, extra: DojoPack): DojoPack {
  const merge = <T,>(a: T[], b: T[], key: (t: T) => string) => [...new Map([...a, ...b].map((t) => [key(t), t])).values()];
  return {
    ...base,
    powers: merge(base.powers, extra.powers, (x) => x.id),
    signs: merge(base.signs, extra.signs, (x) => x.powerId),
    combos: merge(base.combos, extra.combos, (x) => x.id),
  };
}
