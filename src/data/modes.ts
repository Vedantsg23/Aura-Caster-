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
  { id: 'quest', name: 'Giant Quest', kanji: '斬', color: '#FF6A3D', line: 'Walk into a 3D world and break it with your hands.', detail: 'Hold a sign and it swells in your hand. Let go and towers come apart. Pinch, drag and let go to slice things in two. A giant is waiting.' },
  { id: 'solo', name: 'Free Cast', kanji: '術', color: '#00E5FF', line: 'Every technique, just you and the camera.', detail: 'Sixteen signs, chained ultimates, chant boost and music that hits when you do.' },
  { id: 'training', name: 'Training Hall', kanji: '稽', color: '#FF9100', line: 'Learn every sign, one step at a time.', detail: 'Short lessons watch your hands and tell you what to change. Moku, a straw dummy, takes the hits.' },
  { id: 'versus', name: 'Versus Arena', kanji: '破', color: '#FF003C', line: 'Two players, one webcam, one winner.', detail: 'Health bars, beam clashes and a K.O. Play a friend beside you, or the computer.' },
  { id: 'dojo', name: 'Sign Dojo', kanji: '道', color: '#C6FF00', line: 'Teach it a sign nobody else has.', detail: 'Record your own pose, give it a power, then chain it into an ultimate.' },
  { id: 'gauge', name: 'Aura Gauge', kanji: '測', color: '#FFD600', line: 'Raise a hand to your eye. Read your aura.', detail: 'Movement, light and your combo streak push the needle. It can go off the dial.' },
];
export const isMode = (m: string | undefined): m is Mode => MODES.some((x) => x.id === m);
