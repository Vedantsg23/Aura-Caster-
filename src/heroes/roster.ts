/** Names, colours and lines of the original heroes. Kept apart from the artwork so pages can use it cheaply. */
import type { Franchise } from '../engine/types';

export type HeroId = 'oboro' | 'hayate' | 'kaji';

export interface HeroInfo {
  id: HeroId;
  name: string;
  kanji: string;
  /** Which family of techniques brings this hero out in demo mode. */
  franchise: Exclude<Franchise, 'CUSTOM'>;
  line: string;
  color: string;
  deep: string;
  glow: string;
}

export const HEROES: HeroInfo[] = [
  { id: 'oboro', name: 'Oboro', kanji: '朧', franchise: 'JJK', line: 'Cross two fingers. The room goes dark.', color: '#A855F7', deep: '#2A0A55', glow: '#8A2BE2' },
  { id: 'hayate', name: 'Hayate', kanji: '颯', franchise: 'NARUTO', line: 'Open your palm. Hold the wind in it.', color: '#00E5FF', deep: '#00405C', glow: '#38BDF8' },
  { id: 'kaji', name: 'Kaji', kanji: '鍛', franchise: 'DBZ', line: 'Clench both fists. Let it burn.', color: '#FFD600', deep: '#7A2A00', glow: '#FF9100' },
];
