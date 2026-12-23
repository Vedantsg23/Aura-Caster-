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
  label: 'Left' | 'Right';
  score: number;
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

export type Franchise = 'JJK' | 'NARUTO' | 'DBZ' | 'CUSTOM';
export type FranchiseFilter = 'ALL' | 'JJK' | 'NARUTO' | 'DBZ' | 'ULTIMATES';

export type VfxKind =
  | 'void'
  | 'purple'
  | 'blackflash'
  | 'rasengan'
  | 'chidori'
  | 'katon'
  | 'kamehameha'
  | 'spiritbomb'
  | 'saiyan'
  | 'orb'
  | 'lightning'
  | 'fire'
  | 'ring'
  | 'beam'
  | 'aura'
  | 'overdrive'
  | 'shuriken'
  | 'finalbeam';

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
  franchise: Franchise;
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
  custom?: boolean;
}

export interface Combo {
  id: string;
  name: string;
  short: string;
  kanji: string;
  franchise: Franchise;
  sequence: string[];
  power: number;
  vfx: VfxKind;
  palette: Palette;
  chants: string[];
  /** Ignores the opponent's guard buff. */
  piercing?: boolean;
  /** Multiplies push strength in a beam clash. */
  clashMultiplier?: number;
  secret?: boolean;
  custom?: boolean;
}

/** Result of matching the current hands against all known signs. */
export interface SignMatch {
  powerId: string;
  conf: number;
  /** Indices into the hand list that form the sign. */
  handIds: number[];
}
