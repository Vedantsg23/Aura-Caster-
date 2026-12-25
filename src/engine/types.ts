/** Shared types for the tracking, casting, battle and VFX engines. */

/** A point in "aspect units": x is scaled by the video aspect ratio, so x and y distances compare. */
export interface Pt {
  x: number;
  y: number;
  z: number;
}

/** One tracked hand, already mirrored into the on-screen (selfie) coordinate system. */
export interface Hand {
  id: number;
  pts: Pt[];
  /** The same points before any smoothing, for those who steady them their own way. */
  raw?: Pt[];
  label: 'Left' | 'Right';
  score: number;
  /** True while this hand is covered by the other one. Its position is a memory, not a reading. */
  hidden?: boolean;
}

/** The few face measurements the VFX need, in the same mirrored aspect units. */
export interface Face {
  left: Pt;
  right: Pt;
  top: Pt;
  chin: Pt;
  center: Pt;
  width: number;
  height: number;
  /** Head roll in radians. */
  roll: number;
}

export type School = 'VEIL' | 'GALE' | 'FORGE' | 'CUSTOM';
export type SchoolFilter = 'ALL' | 'VEIL' | 'GALE' | 'FORGE' | 'ULTIMATES';

export type VfxKind =
  | 'eclipse' | 'bell' | 'inkbreak' | 'stag' | 'lantern'
  | 'cranes' | 'needle' | 'river' | 'spire' | 'kites'
  | 'koi' | 'hammer' | 'furnace' | 'rivets' | 'guard' | 'pistol'
  // Six plain effects for signs trained in the Dojo.
  | 'orb' | 'lightning' | 'fire' | 'ring' | 'beam' | 'aura'
  // Ultimates.
  | 'nightfall' | 'cyclone' | 'molten' | 'papermoon' | 'ascend' | 'hunt' | 'festival' | 'anvils' | 'migration'
  | 'tide' | 'toll' | 'inktide' | 'moonfall' | 'screens' | 'loom' | 'typhoon' | 'wave' | 'comet' | 'stars'
  | 'feathers' | 'gears' | 'fortress' | 'serpent' | 'eruption' | 'fireworks' | 'colossus' | 'daynight' | 'antlers' | 'dragon'
  | 'gatling' | 'bazooka' | 'redhawk';

/** How an ultimate plays in a fight, beyond its damage. */
export type ComboStyle = 'BURST' | 'STORM' | 'BEAM' | 'SWIFT' | 'TRAP' | 'DRAIN' | 'BURN' | 'CHILL' | 'GUARD';

export interface Palette {
  main: string;
  accent: string;
  core: string;
}

export interface Power {
  id: string;
  name: string;
  /** Short label for pills and seal chips. */
  short: string;
  kanji: string;
  school: School;
  /** Human description of the hand sign. */
  sign: string;
  power: number;
  type: string;
  vfx: VfxKind;
  palette: Palette;
  chargeMs: number;
  /** Phrases that trigger a Chant Boost. */
  chants: string[];
  hands: 1 | 2;
  /** Lands as this many smaller hits. */
  hits?: number;
  custom?: boolean;
}

export interface Combo {
  id: string;
  name: string;
  short: string;
  kanji: string;
  school: School;
  sequence: string[];
  style?: ComboStyle;
  power: number;
  vfx: VfxKind;
  palette: Palette;
  chants: string[];
  /** Ignores the opponent's guard. */
  piercing?: boolean;
  /** Multiplies push strength in a beam clash. */
  clashMultiplier?: number;
  hits?: number;
  secret?: boolean;
  custom?: boolean;
}

/** Result of matching the current hands against all known signs. */
export interface SignMatch {
  powerId: string;
  conf: number;
  /** Ids of the hands that form the sign. */
  handIds: number[];
  /** A half-open hand. It has to be held longer, because resting hands look similar. */
  loose?: boolean;
}
