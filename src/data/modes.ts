import type { Mode } from '../engine/castSession';

export interface ModeInfo {
  id: Mode;
  name: string;
  kanji: string;
  line: string;
  detail: string;
  color: string;
}

export const MODES: ModeInfo[] = [
  { id: 'solo', name: 'Free Cast', kanji: '術', color: '#00E5FF', line: 'Every technique, just you and the camera.', detail: 'Nine signs, four ultimates, chant boost and music that hits when you do.' },
  { id: 'versus', name: 'Versus Arena', kanji: '破', color: '#FF003C', line: 'Two players, one webcam, one winner.', detail: 'Health bars, beam clashes and a K.O. Play a friend beside you, or the computer.' },
  { id: 'dojo', name: 'Sign Dojo', kanji: '道', color: '#C6FF00', line: 'Teach it a sign nobody else has.', detail: 'Record your own pose, give it a power, then chain it into an ultimate.' },
  { id: 'scouter', name: 'Aura Scouter', kanji: '気', color: '#FFD600', line: 'Raise a hand to your eye. Read your level.', detail: 'Movement, light and your combo streak feed the number. It can break the glass.' },
];
export const isMode = (m: string | undefined): m is Mode => MODES.some((x) => x.id === m);
