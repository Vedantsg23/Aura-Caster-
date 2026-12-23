import type { Combo, Franchise, Power, VfxKind } from '../engine/types';

/** Built-in techniques, one per hand sign. */
export const POWERS: Power[] = [
  {
    id: 'void', name: 'Infinite Void', short: 'VOID', kanji: '領域展開', franchise: 'JJK',
    sign: 'Cross your middle finger over your index finger, pointing up',
    power: 90, type: 'VOID', vfx: 'void', chargeMs: 350, hands: 1,
    palette: { main: '#8A2BE2', accent: '#A855F7', core: '#F3E8FF' },
    chants: ['domain expansion', 'infinite void', 'domain', 'ryoiki tenkai', 'ryouiki tenkai', '領域展開'],
  },
  {
    id: 'purple', name: 'Hollow Purple', short: 'PURPLE', kanji: '虚式・紫', franchise: 'JJK',
    sign: 'Touch your thumb to your middle finger, like a snap about to go off',
    power: 100, type: 'BEAM / ORB', vfx: 'purple', chargeMs: 350, hands: 1,
    palette: { main: '#A855F7', accent: '#FF003C', core: '#FFFFFF' },
    chants: ['hollow purple', 'purple', 'murasaki'],
  },
  {
    id: 'blackflash', name: 'Black Flash', short: 'FLASH', kanji: '黒閃', franchise: 'JJK',
    sign: 'Close one fist',
    power: 75, type: 'STRIKE', vfx: 'blackflash', chargeMs: 350, hands: 1,
    palette: { main: '#FF003C', accent: '#0A0A0C', core: '#FFFFFF' },
    chants: ['black flash', 'kokusen', '黒閃'],
  },
  {
    id: 'rasengan', name: 'Rasengan', short: 'RASENGAN', kanji: '螺旋丸', franchise: 'NARUTO',
    sign: 'Hold an open palm to the camera',
    power: 80, type: 'ORB', vfx: 'rasengan', chargeMs: 350, hands: 1,
    palette: { main: '#00E5FF', accent: '#38BDF8', core: '#FFFFFF' },
    chants: ['rasengan', 'rasen gan', 'russian gun', 'resign gun', '螺旋丸'],
  },
  {
    id: 'chidori', name: 'Chidori', short: 'CHIDORI', kanji: '千鳥', franchise: 'NARUTO',
    sign: 'Raise a peace sign, or two fingers held together',
    power: 85, type: 'PIERCE', vfx: 'chidori', chargeMs: 350, hands: 1,
    palette: { main: '#38BDF8', accent: '#00E5FF', core: '#FFFFFF' },
    chants: ['chidori', 'lightning blade', 'raikiri', 'cheetos', '千鳥'],
  },
  {
    id: 'katon', name: 'Katon: Fireball', short: 'KATON', kanji: '火遁・豪火球', franchise: 'NARUTO',
    sign: 'Cross index and middle finger, then tip the hand sideways',
    power: 70, type: 'FIRE', vfx: 'katon', chargeMs: 350, hands: 1,
    palette: { main: '#FF4D00', accent: '#C1121F', core: '#FFD600' },
    chants: ['fireball', 'fire ball', 'katon', 'fire style', '火遁'],
  },
  {
    id: 'kamehameha', name: 'Kamehameha', short: 'KAMEHA', kanji: 'かめはめ波', franchise: 'DBZ',
    sign: 'Cup two hands together to charge, then push them apart to fire',
    power: 95, type: 'BEAM', vfx: 'kamehameha', chargeMs: 350, hands: 2,
    palette: { main: '#00A8FF', accent: '#00E5FF', core: '#FFFFFF' },
    chants: ['kamehameha', 'kame hame ha', 'come here', 'kamehame', 'かめはめ波'],
  },
  {
    id: 'spiritbomb', name: 'Spirit Bomb', short: 'GENKI', kanji: '元気玉', franchise: 'DBZ',
    sign: 'Raise an open palm above your head',
    power: 110, type: 'ORB', vfx: 'spiritbomb', chargeMs: 800, hands: 1,
    palette: { main: '#7DE3FF', accent: '#FFD600', core: '#FFFFFF' },
    chants: ['spirit bomb', 'genki dama', '元気玉'],
  },
  {
    id: 'saiyan', name: 'Super Saiyan Aura', short: 'AURA', kanji: '超サイヤ人', franchise: 'DBZ',
    sign: 'Clench both fists',
    power: 0, type: 'BUFF', vfx: 'saiyan', chargeMs: 350, hands: 2,
    palette: { main: '#FFD600', accent: '#FF9100', core: '#FFFBE0' },
    chants: ['super saiyan', 'super saiyen', 'power up'],
  },
];

/** Sequential seal ultimates. Every sequence entry is a power id. */
export const COMBOS: Combo[] = [
  {
    id: 'u-overdrive', name: 'Unlimited Hollow Overdrive', short: 'OVERDRIVE', kanji: '無量空処・極', franchise: 'JJK',
    sequence: ['blackflash', 'purple', 'void'], power: 135, vfx: 'overdrive', piercing: true,
    palette: { main: '#A855F7', accent: '#FF003C', core: '#FFFFFF' },
    chants: ['unlimited hollow', 'hollow overdrive', 'overdrive'],
  },
  {
    id: 'u-shuriken', name: 'Rasenshuriken', short: 'SHURIKEN', kanji: '螺旋手裏剣', franchise: 'NARUTO',
    sequence: ['rasengan', 'chidori', 'rasengan'], power: 125, vfx: 'shuriken',
    palette: { main: '#00E5FF', accent: '#38BDF8', core: '#FFFFFF' },
    chants: ['rasenshuriken', 'rasen shuriken', 'sage art'],
  },
  {
    id: 'u-final', name: 'Final Kamehameha', short: 'FINAL K', kanji: '超かめはめ波', franchise: 'DBZ',
    sequence: ['saiyan', 'kamehameha'], power: 130, vfx: 'finalbeam', clashMultiplier: 1.5,
    palette: { main: '#FFD600', accent: '#00A8FF', core: '#FFFFFF' },
    chants: ['final kamehameha', 'final flash'],
  },
  {
    id: 'u-sage', name: 'Sage Domain', short: 'SAGE', kanji: '仙術・領域', franchise: 'NARUTO',
    sequence: ['rasengan', 'blackflash', 'void'], power: 130, vfx: 'overdrive', secret: true,
    palette: { main: '#FF9100', accent: '#00E5FF', core: '#FFFFFF' },
    chants: ['sage mode', 'sage domain'],
  },
];

export const FRANCHISES: Record<Franchise, { label: string; name: string; colors: [string, string, string] }> = {
  JJK: { label: 'JJK', name: 'Cursed Energy', colors: ['#8A2BE2', '#A855F7', '#FF003C'] },
  NARUTO: { label: 'NARUTO', name: 'Chakra', colors: ['#00E5FF', '#38BDF8', '#FF4D00'] },
  DBZ: { label: 'DBZ', name: 'Ki', colors: ['#FFD600', '#00A8FF', '#FF9100'] },
  CUSTOM: { label: 'DOJO', name: 'Dojo', colors: ['#C6FF00', '#00E5FF', '#FF0055'] },
};

export const ARCHETYPES: { id: VfxKind; label: string }[] = [
  { id: 'orb', label: 'Orb' },
  { id: 'lightning', label: 'Lightning' },
  { id: 'fire', label: 'Fire' },
  { id: 'ring', label: 'Void Ring' },
  { id: 'beam', label: 'Beam' },
  { id: 'aura', label: 'Aura' },
];

export const ULTIMATE_PRESETS: { id: VfxKind; label: string }[] = [
  { id: 'overdrive', label: 'Dimension Shatter' },
  { id: 'shuriken', label: 'Storm Blade' },
  { id: 'finalbeam', label: 'Twin Beam' },
];

export const PALETTES: { name: string; main: string; accent: string; core: string }[] = [
  { name: 'Acid', main: '#C6FF00', accent: '#00E5A0', core: '#FFFFFF' },
  { name: 'Hyper Violet', main: '#7C4DFF', accent: '#00E5FF', core: '#FFFFFF' },
  { name: 'Crimson', main: '#FF0055', accent: '#FF9100', core: '#FFF0F4' },
  { name: 'Solar', main: '#FF4D00', accent: '#FFD600', core: '#FFFBE0' },
  { name: 'Glacier', main: '#00E5FF', accent: '#A5F3FC', core: '#FFFFFF' },
  { name: 'Bone', main: '#EDEAE3', accent: '#FF003C', core: '#FFFFFF' },
];

/** Hold-to-cast timing, combo windows and other balance values. */
export const RULES = {
  sealWindowMs: 3000,
  overdriveWindowMs: 15000,
  overdriveCasts: 3,
  chantBoost: 1.5,
  clashWindowMs: 1200,
  dropoutMs: 180,
} as const;
