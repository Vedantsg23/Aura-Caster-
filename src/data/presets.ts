import type { Combo, ComboStyle, School, Power, VfxKind } from '../engine/types';

/**
 * Built-in techniques, one per hand sign. Ids are saved in players' Dojo packs, so they stay the
 * same when a technique is renamed: `cranes` is the Rasengan, `river` the Kamehameha, and so on.
 */
export const POWERS: Power[] = [
  {
    id: 'eclipse', name: 'Infinite Void', short: 'VOID', kanji: '領域展開', school: 'VEIL',
    sign: 'Cross your middle finger over your index finger, pointing up',
    power: 90, type: 'NIGHT', vfx: 'eclipse', chargeMs: 350, hands: 1,
    palette: { main: '#8A2BE2', accent: '#A855F7', core: '#F3E8FF' },
    chants: ['domain expansion', 'infinite void', 'domain', 'ryoiki tenkai', 'ryouiki tenkai', '領域展開'],
  },
  {
    id: 'bell', name: 'Hollow Purple', short: 'PURPLE', kanji: '虚式・紫', school: 'VEIL',
    sign: 'Touch your thumb to your middle finger, like a snap about to go off',
    power: 100, type: 'ORB', vfx: 'bell', chargeMs: 350, hands: 1,
    palette: { main: '#A855F7', accent: '#FF003C', core: '#FFFFFF' },
    chants: ['hollow purple', 'purple', 'murasaki'],
  },
  {
    id: 'inkbreak', name: 'Black Flash', short: 'FLASH', kanji: '黒閃', school: 'VEIL',
    sign: 'Close one fist',
    power: 75, type: 'STRIKE', vfx: 'inkbreak', chargeMs: 350, hands: 1,
    palette: { main: '#FF003C', accent: '#0A0A0C', core: '#FFFFFF' },
    chants: ['black flash', 'kokusen', '黒閃'],
  },
  {
    id: 'stag', name: 'Night Stag', short: 'STAG', kanji: '夜鹿', school: 'VEIL',
    sign: 'Raise your index and little fingers, like horns',
    power: 80, type: 'CHARGE', vfx: 'stag', chargeMs: 350, hands: 1,
    palette: { main: '#6D4BFF', accent: '#FF8AD0', core: '#EDE6FF' },
    chants: ['night stag', 'night stack', 'stag', '夜鹿'],
  },
  {
    id: 'lantern', name: 'Lantern Parade', short: 'LANTERN', kanji: '灯籠', school: 'VEIL',
    sign: 'Stretch out your thumb and little finger, fold the rest',
    power: 70, type: 'SWARM', vfx: 'lantern', chargeMs: 350, hands: 1,
    palette: { main: '#FF5C8A', accent: '#A3195B', core: '#FFE9A8' },
    chants: ['lantern parade', 'lantern', 'lanterns', '灯籠'],
  },
  {
    id: 'cranes', name: 'Rasengan', short: 'RASENGAN', kanji: '螺旋丸', school: 'GALE',
    sign: 'Hold an open palm to the camera',
    power: 80, type: 'ORB', vfx: 'cranes', chargeMs: 350, hands: 1,
    palette: { main: '#00E5FF', accent: '#38BDF8', core: '#FFFFFF' },
    chants: ['rasengan', 'rasen gan', 'russian gun', 'resign gun', '螺旋丸'],
  },
  {
    id: 'needle', name: 'Chidori', short: 'CHIDORI', kanji: '千鳥', school: 'GALE',
    sign: 'Raise a peace sign, or two fingers held together',
    power: 85, type: 'PIERCE', vfx: 'needle', chargeMs: 350, hands: 1,
    palette: { main: '#38BDF8', accent: '#00E5FF', core: '#FFFFFF' },
    chants: ['chidori', 'lightning blade', 'raikiri', 'cheetos', '千鳥'],
  },
  {
    id: 'river', name: 'Kamehameha', short: 'KAMEHA', kanji: 'かめはめ波', school: 'GALE',
    sign: 'Cup two hands together to charge, then push them apart to fire',
    power: 95, type: 'BEAM', vfx: 'river', chargeMs: 350, hands: 2,
    palette: { main: '#00A8FF', accent: '#00E5FF', core: '#FFFFFF' },
    chants: ['kamehameha', 'kame hame ha', 'come here', 'kamehame', 'かめはめ波'],
  },
  {
    id: 'spire', name: 'Wind Spire', short: 'SPIRE', kanji: '旋塔', school: 'GALE',
    sign: 'Point one finger straight up',
    power: 85, type: 'WIND', vfx: 'spire', chargeMs: 350, hands: 1,
    palette: { main: '#38BDF8', accent: '#0A6FBF', core: '#E9FFFB' },
    chants: ['wind spire', 'wind spiral', 'spire', '旋塔'],
  },
  {
    id: 'kites', name: 'Triple Kite', short: 'KITES', kanji: '三凧', school: 'GALE',
    sign: 'Raise your index, middle and ring fingers',
    power: 75, type: 'SWARM', vfx: 'kites', chargeMs: 350, hands: 1,
    palette: { main: '#00C2E8', accent: '#0A5FBF', core: '#FFFFFF' },
    chants: ['triple kite', 'triple kites', 'kites', '三凧'],
  },
  {
    id: 'koi', name: 'Katon: Fireball', short: 'KATON', kanji: '火遁・豪火球', school: 'FORGE',
    sign: 'Cross index and middle finger, then tip the hand sideways',
    power: 70, type: 'FIRE', vfx: 'koi', chargeMs: 350, hands: 1,
    palette: { main: '#FF4D00', accent: '#C1121F', core: '#FFD600' },
    chants: ['fireball', 'fire ball', 'katon', 'fire style', '火遁'],
  },
  {
    id: 'hammer', name: 'Spirit Bomb', short: 'GENKI', kanji: '元気玉', school: 'FORGE',
    sign: 'Raise an open palm above your head',
    power: 110, type: 'HEAVY', vfx: 'hammer', chargeMs: 800, hands: 1,
    palette: { main: '#7DE3FF', accent: '#FFD600', core: '#FFFFFF' },
    chants: ['spirit bomb', 'genki dama', '元気玉'],
  },
  {
    id: 'furnace', name: 'Super Saiyan Aura', short: 'AURA', kanji: '超サイヤ人', school: 'FORGE',
    sign: 'Clench both fists',
    power: 0, type: 'BUFF', vfx: 'furnace', chargeMs: 350, hands: 2,
    palette: { main: '#FFD600', accent: '#FF9100', core: '#FFFBE0' },
    chants: ['super saiyan', 'super saiyen', 'power up'],
  },
  {
    id: 'rivets', name: 'Rivet Shot', short: 'RIVETS', kanji: '鋲撃', school: 'FORGE',
    sign: 'Point with your index finger and stick your thumb out',
    power: 65, type: 'RAPID', vfx: 'rivets', chargeMs: 350, hands: 1, hits: 3,
    palette: { main: '#FFB300', accent: '#E0502A', core: '#FFFFFF' },
    chants: ['rivet shot', 'rivets', 'rivet', '鋲撃'],
  },
  {
    id: 'guard', name: 'Iron Guard', short: 'GUARD', kanji: '鉄壁', school: 'FORGE',
    sign: 'Give a thumbs up',
    power: 0, type: 'GUARD', vfx: 'guard', chargeMs: 350, hands: 1,
    palette: { main: '#FFC83D', accent: '#C2691A', core: '#FFF7D6' },
    chants: ['iron guard', 'iron god', 'guard', '鉄壁'],
  },
  {
    id: 'pistol', name: 'Gum-Gum Pistol', short: 'PISTOL', kanji: 'ゴムゴムの銃', school: 'FORGE',
    sign: 'Close one fist and point it sideways, as if you were punching',
    power: 78, type: 'STRETCH', vfx: 'pistol', chargeMs: 350, hands: 1,
    palette: { main: '#FF2E3E', accent: '#B3101F', core: '#FFE45C' },
    chants: ['gum gum pistol', 'gum gum', 'gomu gomu', 'rubber pistol', 'ゴムゴムの'],
  },
];

/** Seal chains and the ultimates they unleash. Every sequence entry is a power id. */
export const COMBOS: Combo[] = [
  {
    id: 'u-night', name: 'Unlimited Hollow Overdrive', short: 'OVERDRIVE', kanji: '無量空処・極', school: 'VEIL', style: 'BURST',
    sequence: ['inkbreak', 'bell', 'eclipse'], power: 135, vfx: 'nightfall', piercing: true,
    palette: { main: '#A855F7', accent: '#FF003C', core: '#FFFFFF' },
    chants: ['unlimited hollow', 'hollow overdrive', 'overdrive'],
  },
  {
    id: 'u-paper', name: 'Paper Moon', short: 'MOON', kanji: '紙月', school: 'VEIL', style: 'DRAIN',
    sequence: ['lantern', 'eclipse'], power: 120, vfx: 'papermoon',
    palette: { main: '#FF7A9C', accent: '#C2307A', core: '#FFF0B8' },
    chants: ['paper moon'],
  },
  {
    id: 'u-hunt', name: 'Wild Hunt', short: 'HUNT', kanji: '夜狩', school: 'VEIL', style: 'STORM',
    sequence: ['stag', 'inkbreak', 'stag'], power: 125, vfx: 'hunt', hits: 3,
    palette: { main: '#7C5CFF', accent: '#FF8AD0', core: '#F1ECFF' },
    chants: ['wild hunt', 'the hunt'],
  },
  {
    id: 'u-tide', name: 'Lantern Tide', short: 'TIDE', kanji: '灯潮', school: 'VEIL', style: 'DRAIN',
    sequence: ['stag', 'lantern'], power: 120, vfx: 'tide',
    palette: { main: '#FFB347', accent: '#D6336C', core: '#FFF3C4' },
    chants: ['lantern tide', 'lantern tied'],
  },
  {
    id: 'u-toll', name: 'Midnight Toll', short: 'TOLL', kanji: '十二鐘', school: 'VEIL', style: 'CHILL',
    sequence: ['bell', 'stag', 'bell'], power: 126, vfx: 'toll',
    palette: { main: '#C77DFF', accent: '#4A1D96', core: '#FFE3F2' },
    chants: ['midnight toll', 'midnight tall', 'midnight'],
  },
  {
    id: 'u-inktide', name: 'Ink Tide', short: 'INK TIDE', kanji: '墨潮', school: 'VEIL', style: 'TRAP',
    sequence: ['inkbreak', 'lantern', 'bell'], power: 128, vfx: 'inktide',
    palette: { main: '#5B3DF5', accent: '#0A0A0C', core: '#FFFFFF' },
    chants: ['ink tide', 'ink tied'],
  },
  {
    id: 'u-moonfall', name: 'Falling Moon', short: 'FALL', kanji: '月落', school: 'VEIL', style: 'BURST',
    sequence: ['eclipse', 'inkbreak'], power: 124, vfx: 'moonfall',
    palette: { main: '#B7A6FF', accent: '#5A3FC0', core: '#FFFDF0' },
    chants: ['falling moon', 'the moon falls'],
  },
  {
    id: 'u-screens', name: 'Paper Theatre', short: 'THEATRE', kanji: '影絵', school: 'VEIL', style: 'TRAP',
    sequence: ['lantern', 'inkbreak', 'lantern'], power: 130, vfx: 'screens',
    palette: { main: '#FF5C8A', accent: '#3B0D2E', core: '#FFE9A8' },
    chants: ['paper theatre', 'paper theater'],
  },
  {
    id: 'u-cyclone', name: 'Rasenshuriken', short: 'SHURIKEN', kanji: '螺旋手裏剣', school: 'GALE', style: 'STORM',
    sequence: ['cranes', 'needle', 'cranes'], power: 125, vfx: 'cyclone', hits: 3,
    palette: { main: '#00E5FF', accent: '#38BDF8', core: '#FFFFFF' },
    chants: ['rasenshuriken', 'rasen shuriken', 'sage art'],
  },
  {
    id: 'u-festival', name: 'Kite Festival', short: 'FESTIVAL', kanji: '凧祭', school: 'GALE', style: 'STORM',
    sequence: ['kites', 'spire', 'cranes'], power: 128, vfx: 'festival', hits: 3,
    palette: { main: '#2FE6C4', accent: '#38BDF8', core: '#FFFFFF' },
    chants: ['kite festival', 'festival'],
  },
  {
    id: 'u-loom', name: 'Sky Loom', short: 'LOOM', kanji: '天機', school: 'GALE', style: 'SWIFT',
    sequence: ['needle', 'spire'], power: 120, vfx: 'loom', piercing: true,
    palette: { main: '#7DF0E0', accent: '#0A8F8A', core: '#FFFFFF' },
    chants: ['sky loom', 'sky loon', 'loom'],
  },
  {
    id: 'u-typhoon', name: 'Twin Typhoon', short: 'TYPHOON', kanji: '双嵐', school: 'GALE', style: 'STORM',
    sequence: ['spire', 'kites', 'spire'], power: 127, vfx: 'typhoon', hits: 4,
    palette: { main: '#5AA9FF', accent: '#1C4FB8', core: '#E9FFFB' },
    chants: ['twin typhoon', 'typhoon'],
  },
  {
    id: 'u-wave', name: 'Breaking Wave', short: 'WAVE', kanji: '大波', school: 'GALE', style: 'BEAM',
    sequence: ['cranes', 'river'], power: 122, vfx: 'wave', clashMultiplier: 1.3,
    palette: { main: '#1E7BFF', accent: '#0B2E8A', core: '#F2FBFF' },
    chants: ['breaking wave', 'the wave'],
  },
  {
    id: 'u-comet', name: 'Comet Thread', short: 'COMET', kanji: '彗星', school: 'GALE', style: 'SWIFT',
    sequence: ['kites', 'needle'], power: 120, vfx: 'comet',
    palette: { main: '#9BE8FF', accent: '#3E7BFF', core: '#FFFFFF' },
    chants: ['comet thread', 'comet'],
  },
  {
    id: 'u-stars', name: 'Heron Constellation', short: 'HERON', kanji: '鷺座', school: 'GALE', style: 'CHILL',
    sequence: ['needle', 'kites', 'river'], power: 132, vfx: 'stars',
    palette: { main: '#BFD4FF', accent: '#3B5BDB', core: '#FFFFFF' },
    chants: ['heron constellation', 'constellation', 'heron'],
  },
  {
    id: 'u-feathers', name: 'Feather Waltz', short: 'FEATHERS', kanji: '羽舞', school: 'GALE', style: 'STORM',
    sequence: ['spire', 'cranes', 'needle'], power: 126, vfx: 'feathers', hits: 6,
    palette: { main: '#46E6B0', accent: '#0E8C7F', core: '#FFFFFF' },
    chants: ['feather waltz', 'feather walls', 'feathers'],
  },
  {
    id: 'u-molten', name: 'Final Kamehameha', short: 'FINAL K', kanji: '超かめはめ波', school: 'FORGE', style: 'BEAM',
    sequence: ['furnace', 'river'], power: 130, vfx: 'molten', clashMultiplier: 1.5,
    palette: { main: '#FFD600', accent: '#00A8FF', core: '#FFFFFF' },
    chants: ['final kamehameha', 'final flash'],
  },
  {
    id: 'u-ascend', name: 'Koi Ascending', short: 'ASCEND', kanji: '鯉昇', school: 'FORGE', style: 'BURN',
    sequence: ['koi', 'river'], power: 130, vfx: 'ascend',
    palette: { main: '#FF5A1F', accent: '#C1121F', core: '#FFD600' },
    chants: ['koi ascending', 'ascending', 'ascend'],
  },
  {
    id: 'u-anvils', name: 'Anvil Rain', short: 'ANVILS', kanji: '鉄雨', school: 'FORGE', style: 'STORM',
    sequence: ['rivets', 'guard', 'hammer'], power: 135, vfx: 'anvils', hits: 4,
    palette: { main: '#FFB300', accent: '#FF5A1F', core: '#FFFFFF' },
    chants: ['anvil rain', 'anvil'],
  },
  {
    id: 'u-gears', name: 'Grinding Gears', short: 'GEARS', kanji: '歯車', school: 'FORGE', style: 'STORM',
    sequence: ['hammer', 'rivets'], power: 122, vfx: 'gears', hits: 5,
    palette: { main: '#E8B04B', accent: '#8A5A1C', core: '#FFF6DC' },
    chants: ['grinding gears', 'gears'],
  },
  {
    id: 'u-fortress', name: 'Iron Fortress', short: 'FORTRESS', kanji: '鉄城', school: 'FORGE', style: 'GUARD',
    sequence: ['guard', 'furnace'], power: 120, vfx: 'fortress',
    palette: { main: '#FFC83D', accent: '#8C4A16', core: '#FFF7D6' },
    chants: ['iron fortress', 'fortress'],
  },
  {
    id: 'u-serpent', name: 'Cinder Serpent', short: 'SERPENT', kanji: '火蛇', school: 'FORGE', style: 'BURN',
    sequence: ['furnace', 'koi', 'furnace'], power: 128, vfx: 'serpent',
    palette: { main: '#FF4D00', accent: '#8E0F1A', core: '#FFD600' },
    chants: ['cinder serpent', 'serpent'],
  },
  {
    id: 'u-eruption', name: 'Forge Eruption', short: 'ERUPTION', kanji: '噴火', school: 'FORGE', style: 'BURN',
    sequence: ['koi', 'hammer'], power: 124, vfx: 'eruption',
    palette: { main: '#FF6A1A', accent: '#5C1A12', core: '#FFE08A' },
    chants: ['forge eruption', 'eruption'],
  },
  {
    id: 'u-fireworks', name: 'Night of Fireworks', short: 'FIREWORKS', kanji: '花火', school: 'FORGE', style: 'STORM',
    sequence: ['rivets', 'koi', 'rivets'], power: 126, vfx: 'fireworks', hits: 5,
    palette: { main: '#FF3D81', accent: '#FFD600', core: '#FFFFFF' },
    chants: ['night of fireworks', 'fireworks'],
  },
  {
    id: 'u-colossus', name: 'Iron Colossus', short: 'COLOSSUS', kanji: '巨拳', school: 'FORGE', style: 'BURST',
    sequence: ['hammer', 'guard', 'furnace'], power: 138, vfx: 'colossus', piercing: true,
    palette: { main: '#FFA62B', accent: '#4A4E69', core: '#FFF1D0' },
    chants: ['iron colossus', 'colossus'],
  },
  {
    id: 'u-gatling', name: 'Gum-Gum Gatling', short: 'GATLING', kanji: 'ゴムゴムの銃乱打', school: 'FORGE', style: 'STORM',
    sequence: ['pistol', 'inkbreak', 'pistol'], power: 130, vfx: 'gatling', hits: 6,
    palette: { main: '#FF2E3E', accent: '#FF9100', core: '#FFE45C' },
    chants: ['gum gum gatling', 'gatling', 'gatling gun'],
  },
  {
    id: 'u-bazooka', name: 'Gum-Gum Bazooka', short: 'BAZOOKA', kanji: 'ゴムゴムのバズーカ', school: 'FORGE', style: 'BURST',
    sequence: ['pistol', 'furnace'], power: 126, vfx: 'bazooka',
    palette: { main: '#FFC400', accent: '#FF2E3E', core: '#FFFBE0' },
    chants: ['gum gum bazooka', 'bazooka'],
  },
  {
    id: 'u-redhawk', name: 'Gum-Gum Red Hawk', short: 'RED HAWK', kanji: '火拳銃', school: 'FORGE', style: 'BURN',
    sequence: ['koi', 'pistol'], power: 132, vfx: 'redhawk',
    palette: { main: '#FF5A1F', accent: '#C1121F', core: '#FFE45C' },
    chants: ['red hawk', 'gum gum red hawk'],
  },
  {
    id: 'u-daynight', name: 'Day Meets Night', short: 'DAY+NIGHT', kanji: '日月', school: 'FORGE', style: 'BEAM',
    sequence: ['eclipse', 'koi'], power: 124, vfx: 'daynight', clashMultiplier: 1.4,
    palette: { main: '#FF8A3D', accent: '#6D4BFF', core: '#FFF6D6' },
    chants: ['day meets night', 'day meets knight'],
  },
  {
    id: 'u-antlers', name: 'Storm Antlers', short: 'ANTLERS', kanji: '雷角', school: 'VEIL', style: 'SWIFT',
    sequence: ['stag', 'spire', 'hammer'], power: 130, vfx: 'antlers',
    palette: { main: '#FFE14D', accent: '#7C5CFF', core: '#FFFFFF' },
    chants: ['storm antlers', 'antlers'],
  },
  {
    id: 'u-dragon', name: 'Parade Dragon', short: 'DRAGON', kanji: '竜祭', school: 'VEIL', style: 'STORM',
    sequence: ['lantern', 'kites', 'koi'], power: 134, vfx: 'dragon', hits: 4,
    palette: { main: '#FF3B5C', accent: '#12B886', core: '#FFE066' },
    chants: ['parade dragon', 'dragon'],
  },
  {
    id: 'u-migration', name: 'Crane Eclipse', short: 'MIGRATE', kanji: '鶴蝕', school: 'GALE', style: 'CHILL',
    sequence: ['cranes', 'inkbreak', 'eclipse'], power: 132, vfx: 'migration', secret: true,
    palette: { main: '#FF9100', accent: '#00E5FF', core: '#FFFFFF' },
    chants: ['crane eclipse'],
  },
];

/** What each style of ultimate does in a fight. */
export const STYLES: Record<ComboStyle, { label: string; line: string }> = {
  BURST: { label: 'Burst', line: 'One heavy blow.' },
  STORM: { label: 'Storm', line: 'Lands as a run of hits.' },
  BEAM: { label: 'Beam', line: 'Pushes harder in a clash.' },
  SWIFT: { label: 'Swift', line: 'Arrives before most answers can.' },
  TRAP: { label: 'Trap', line: 'Springs late and hits harder.' },
  DRAIN: { label: 'Drain', line: 'Gives you back some health.' },
  BURN: { label: 'Burn', line: 'Keeps burning after it lands.' },
  CHILL: { label: 'Chill', line: 'Takes energy away and slows its return.' },
  GUARD: { label: 'Guard', line: 'Hits, and shields you from the next blow.' },
};

/** Three schools of technique, one for each hero, and the player's own. */
export const SCHOOLS: Record<School, { label: string; name: string; colors: [string, string, string] }> = {
  VEIL: { label: 'VEIL', name: 'School of the Veil', colors: ['#8A2BE2', '#A855F7', '#FF4FA3'] },
  GALE: { label: 'GALE', name: 'School of the Gale', colors: ['#00E5FF', '#38BDF8', '#2FE6C4'] },
  FORGE: { label: 'FORGE', name: 'School of the Forge', colors: ['#FFD600', '#FF9100', '#FF4D00'] },
  CUSTOM: { label: 'DOJO', name: 'Dojo', colors: ['#C6FF00', '#00E5FF', '#FF0055'] },
};

export const ARCHETYPES: { id: VfxKind; label: string }[] = [
  { id: 'orb', label: 'Orb' },
  { id: 'lightning', label: 'Lightning' },
  { id: 'fire', label: 'Fire' },
  { id: 'ring', label: 'Seal Ring' },
  { id: 'beam', label: 'Beam' },
  { id: 'aura', label: 'Aura' },
];

export const ULTIMATE_PRESETS: { id: VfxKind; label: string }[] = [
  { id: 'nightfall', label: 'Dimension Shatter' },
  { id: 'cyclone', label: 'Storm Blade' },
  { id: 'molten', label: 'Twin Beam' },
  { id: 'gatling', label: 'Rubber Gatling' },
  { id: 'papermoon', label: 'Paper Moon' },
  { id: 'hunt', label: 'Wild Hunt' },
  { id: 'anvils', label: 'Anvil Rain' },
  { id: 'moonfall', label: 'Falling Moon' },
  { id: 'wave', label: 'Breaking Wave' },
  { id: 'stars', label: 'Constellation' },
  { id: 'gears', label: 'Gears' },
  { id: 'eruption', label: 'Eruption' },
  { id: 'fireworks', label: 'Fireworks' },
  { id: 'dragon', label: 'Parade Dragon' },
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
  /** Time to start the next seal, counted from letting go of the last one. */
  sealWindowMs: 4000,
  /** A seal let go sooner than this may be skipped when a chain is matched. */
  strayMs: 160,
  /** The next sign of an open chain locks faster than a sign out of nowhere. */
  chainHold: 0.7,
  strangerHold: 1.25,
  /** A half-open hand has to be held this much longer. */
  looseHold: 1.6,
  /** Longest time a restless hand can delay its own cast. */
  settleMs: 260,
  overdriveWindowMs: 15000,
  overdriveCasts: 3,
  chantBoost: 1.5,
  clashWindowMs: 1200,
  dropoutMs: 260,
} as const;
