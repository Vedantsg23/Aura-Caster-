/** Names and colours of the original characters. Kept apart from the models so pages can use it without three.js. */
import type { Franchise } from '../engine/types';

export type FighterId = 'yoru' | 'rai' | 'gou';

export interface FighterInfo {
  id: FighterId;
  name: string;
  kanji: string;
  title: string;
  franchise: Exclude<Franchise, 'CUSTOM'>;
  line: string;
  color: string;
  deep: string;
  glow: string;
}

export const FIGHTERS: FighterInfo[] = [
  { id: 'yoru', name: 'Yoru', kanji: '夜', title: 'Seal of the hollow night', franchise: 'JJK', line: 'Cross two fingers. The room goes dark.', color: '#A855F7', deep: '#2A0A55', glow: '#8A2BE2' },
  { id: 'rai', name: 'Rai', kanji: '雷', title: 'Courier of the storm', franchise: 'NARUTO', line: 'Open your palm. Hold the wind in it.', color: '#00E5FF', deep: '#00405C', glow: '#38BDF8' },
  { id: 'gou', name: 'Gou', kanji: '剛', title: 'Heart of the furnace', franchise: 'DBZ', line: 'Clench both fists. Let it burn.', color: '#FFD600', deep: '#7A2A00', glow: '#FF9100' },
];
