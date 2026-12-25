/**
 * Procedural sound. Every effect is synthesised with the Web Audio API, so there are no
 * audio files. It also runs the beat-synced music loops and plays an uploaded clip.
 */
import { clamp } from './math';
import type { VfxKind } from './types';
import type { Flavour } from '../realm/spells';

export type TrackId = 'off' | 'neon' | 'sakuga' | 'lantern' | 'giant' | 'upload';

interface Track {
  label: string;
  bpm: number;
  /** One root note per bar, as MIDI numbers. */
  roots: number[];
  bass: string;
  lead: (number | null)[];
  kick: string;
  snare: string;
  hat: string;
  wave: OscillatorType;
  drive: number;
}

const TRACKS: Record<'neon' | 'sakuga' | 'lantern' | 'giant', Track> = {
  neon: {
    label: 'Neon Rooftop', bpm: 112, roots: [33, 29, 36, 31], wave: 'sawtooth', drive: 1,
    bass: 'x.xxx.xxx.xxx.xx', kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.',
    lead: [12, null, 15, null, 19, null, 15, 12, null, 22, null, 19, null, 15, null, null],
  },
  sakuga: {
    label: 'Sakuga Rock', bpm: 164, roots: [28, 31, 33, 26], wave: 'square', drive: 7,
    bass: 'x.xxx.x.x.xxx.xx', kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.',
    lead: [24, null, 24, 27, null, 24, 29, null, 27, null, 24, null, 22, 24, null, null],
  },
  lantern: {
    label: 'Lantern Alley', bpm: 140, roots: [26, 26, 29, 25], wave: 'triangle', drive: 2,
    bass: 'x.....x...x.....', kick: 'x.....x...x..x..', snare: '........x.......', hat: 'x.xxx.x.x.xxxxxx',
    lead: [24, null, null, 25, null, null, 24, null, null, null, 19, null, null, 20, null, null],
  },
  giant: {
    label: 'Giant Drums', bpm: 148, roots: [26, 26, 24, 29], wave: 'sawtooth', drive: 4,
    bass: 'x..x..x.x..x..x.', kick: 'x..x..x.x..x.xx.', snare: '....x..x....x...', hat: '..x...x...x...x.',
    lead: [24, null, 27, null, 29, 27, null, 24, null, 31, null, 29, 27, null, 22, null],
  },
};
export const TRACK_LIST: { id: TrackId; label: string }[] = [
  { id: 'off', label: 'No music' },
  ...(Object.keys(TRACKS) as (keyof typeof TRACKS)[]).map((id) => ({ id, label: TRACKS[id].label })),
];

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export class AudioEngine {
  private ac: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noiseBuf!: AudioBuffer;
  private analyser!: AnalyserNode;
  private enabled = true;

  private track: TrackId = 'off';
  private stepIndex = 0;
  private nextStep = 0;
  private timer = 0;
  private overdrive = false;
  private kicks: number[] = [];
  private clip: AudioBuffer | null = null;
  private clipNode: AudioBufferSourceNode | null = null;
  private driveNode: WaveShaperNode | null = null;
  private hum: { stop: (t: number) => void } | null = null;

  /** Browsers only allow sound after a click or key press, so call this from one. */
  unlock() {
    if (!this.ac) {
      const ac = new AudioContext();
      this.ac = ac;
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 5;
      this.master = ac.createGain();
      this.master.gain.value = this.enabled ? 0.85 : 0;
      this.sfx = ac.createGain();
      this.music = ac.createGain();
      this.music.gain.value = 0.34;
      this.analyser = ac.createAnalyser();
      this.analyser.fftSize = 256;
      this.sfx.connect(comp);
      this.music.connect(this.analyser);
      this.music.connect(comp);
      comp.connect(this.master).connect(ac.destination);
      this.noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (this.ac) this.master.gain.setTargetAtTime(on ? 0.85 : 0, this.ac.currentTime, 0.03);
  }

  dispose() {
    clearInterval(this.timer);
    void this.ac?.close();
    this.ac = null;
  }

  /* ------------------------------ Voices ------------------------------ */

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, gain: number, at = 0, attack = 0.005, out: AudioNode = this.sfx) {
    const ac = this.ac!;
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(type: BiquadFilterType, f0: number, f1: number, dur: number, gain: number, at = 0, q = 1, attack = 0.004, out: AudioNode = this.sfx) {
    const ac = this.ac!;
    const t = ac.currentTime + at;
    const s = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    s.buffer = this.noiseBuf;
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  private crackle(dur: number, density: number, gain: number, at = 0) {
    for (let t = 0; t < dur; t += Math.random() / density) {
      const f = 1800 + Math.random() * 6500;
      this.noise('bandpass', f, f * 0.6, 0.02 + Math.random() * 0.05, gain * (0.4 + Math.random() * 0.8), at + t, 3, 0.001);
    }
  }

  private boom(gain = 1, at = 0) {
    this.tone(150, 32, 0.7, 'sine', 0.9 * gain, at);
    this.noise('lowpass', 900, 60, 0.45, 0.6 * gain, at);
  }

  /** Extra bass hit that lands on the next sixteenth note while music is playing. */
  private syncedDrop() {
    if (!this.ac || this.track === 'off' || this.track === 'upload') return;
    const at = Math.max(0, this.nextStep - this.ac.currentTime);
    this.tone(98, 34, 0.5, 'sine', 0.8, at);
    this.kicks.push(this.ac.currentTime + at);
  }

  /* ------------------------------ Effects ------------------------------ */

  /** Struck metal: partials that do not line up, the way a real bell rings. */
  private struck(f: number, dur: number, gain: number, at = 0) {
    for (const [k, g, d] of [[0.5, 0.5, 1.2], [1, 1, 1], [1.19, 0.6, 0.8], [1.56, 0.4, 0.6], [2, 0.5, 0.5], [2.74, 0.3, 0.32], [3.76, 0.2, 0.2]]) this.tone(f * k, f * k * 0.997, dur * d, 'sine', gain * g, at, 0.003);
    this.noise('highpass', 5200, 3800, 0.03, gain, at);
  }
  /** Paper wings or cloth, beating `n` times. */
  private flutter(n: number, gap: number, gain: number, at = 0) {
    for (let i = 0; i < n; i++) this.noise('bandpass', 1500 + Math.random() * 1200, 700, 0.06, gain * (0.6 + Math.random() * 0.5), at + i * gap * (0.85 + Math.random() * 0.3), 1.6, 0.012);
  }
  private gust(dur: number, gain: number, at = 0, low = 320, high = 1900) {
    this.noise('bandpass', low, high, dur * 0.45, gain, at, 1.8, dur * 0.3);
    this.noise('bandpass', high, low, dur * 0.7, gain * 0.8, at + dur * 0.35, 1.8, dur * 0.12);
  }
  private clank(gain: number, at = 0, pitch = 1) {
    for (const f of [430, 1130, 1810, 2690]) this.tone(f * pitch, f * pitch * 0.985, 0.32, 'triangle', gain * 0.22, at, 0.002);
    this.noise('bandpass', 3600, 1500, 0.07, gain * 0.7, at, 2, 0.001);
  }
  private gallop(beats: number, gap: number, at = 0) {
    for (let i = 0; i < beats; i++) for (const [d, g] of [[0, 1], [0.09, 0.7], [0.17, 0.85]]) this.tone(120, 45, 0.11, 'sine', 0.6 * g, at + i * gap + d);
  }
  private splash(dur: number, gain: number, at = 0) {
    this.noise('lowpass', 500, 2600, dur * 0.4, gain, at, 0.8, dur * 0.25);
    this.noise('highpass', 2200, 900, dur, gain * 0.5, at + dur * 0.3, 0.8, dur * 0.1);
  }
  private blaze(dur: number, gain: number, at = 0) {
    this.noise('lowpass', 260, 1500, dur * 0.25, gain, at, 1, 0.1);
    this.noise('lowpass', 1500, 240, dur, gain * 0.9, at + dur * 0.2, 1, 0.05);
    this.crackle(dur, 14, gain * 0.24, at + 0.2);
  }
  /** Plucked notes, for lanterns, stars and other small bright things. */
  private pluck(notes: number[], gap: number, gain: number, at = 0) {
    notes.forEach((n, i) => {
      this.tone(hz(n), hz(n) * 0.999, 0.55, 'triangle', gain, at + i * gap, 0.003);
      this.tone(hz(n) * 3, hz(n) * 3, 0.12, 'sine', gain * 0.35, at + i * gap, 0.002);
    });
  }

  cast(kind: VfxKind) {
    if (!this.ac) return;
    this.chargeStop();
    this.syncedDrop();
    switch (kind) {
      case 'eclipse':
      case 'ring':
        // Sub-bass void hum with a reversed swell.
        this.boom(0.9);
        this.tone(55, 41, 2.6, 'sine', 0.7, 0.05, 0.4);
        this.tone(82.5, 62, 2.4, 'triangle', 0.28, 0.05, 0.6);
        this.tone(1240, 310, 1.8, 'sine', 0.07, 0.1, 0.5);
        this.noise('bandpass', 260, 90, 2.2, 0.25, 0, 4, 0.7);
        break;
      case 'bell':
        this.tone(220, 880, 0.75, 'sawtooth', 0.13, 0, 0.4);
        this.tone(330, 60, 0.75, 'sawtooth', 0.13, 0, 0.4);
        this.boom(1.2, 0.75);
        this.tone(70, 38, 1.8, 'sine', 0.7, 0.78, 0.05);
        this.crackle(1.3, 28, 0.22, 0.8);
        break;
      case 'inkbreak':
        this.noise('highpass', 5200, 900, 0.09, 1);
        this.boom(1.4, 0.02);
        this.tone(70, 28, 0.9, 'square', 0.22, 0.02);
        this.crackle(0.45, 50, 0.4, 0.04);
        break;
      case 'stag':
        this.gallop(3, 0.3);
        this.tone(330, 180, 0.9, 'sawtooth', 0.07, 0.15, 0.2);
        this.gust(1.1, 0.4, 0.2);
        break;
      case 'lantern':
        this.pluck([74, 77, 81, 84, 86, 89], 0.1, 0.15);
        this.blaze(0.9, 0.3, 0.1);
        break;
      case 'cranes':
      case 'orb':
        // Wind rush with a fast wobble.
        this.noise('bandpass', 420, 2400, 1.7, 0.55, 0, 2.5, 0.12);
        this.noise('bandpass', 1900, 900, 1.7, 0.25, 0, 6, 0.2);
        for (let i = 0; i < 14; i++) this.tone(300 + i * 34, 520 + i * 40, 0.11, 'sine', 0.09, i * 0.09);
        this.tone(110, 70, 0.4, 'sine', 0.5);
        break;
      case 'needle':
      case 'lightning':
        this.crackle(1.5, 60, 0.55);
        this.noise('highpass', 3200, 5200, 1.4, 0.16, 0, 1, 0.02);
        // A thousand birds: quick, uneven chirps.
        for (let t = 0; t < 1.3; t += 0.045 + Math.random() * 0.03) this.tone(2700 + Math.random() * 1500, 4600, 0.035, 'triangle', 0.06, t);
        this.boom(0.55);
        break;
      case 'spire':
        this.gust(2, 0.75, 0, 240, 2600);
        this.noise('bandpass', 700, 3400, 1.6, 0.3, 0.1, 8, 0.4);
        this.boom(0.6);
        break;
      case 'kites':
        [0, 0.14, 0.28].forEach((t, i) => {
          this.noise('bandpass', 900 + i * 300, 3200, 0.3, 0.5, t, 3, 0.05);
          this.flutter(5, 0.05, 0.4, t + 0.05);
        });
        this.pluck([81, 84, 88], 0.14, 0.1);
        break;
      case 'koi':
      case 'fire':
        this.noise('lowpass', 260, 1500, 0.4, 0.8, 0, 1, 0.1);
        this.noise('lowpass', 1500, 240, 1.7, 0.75, 0.35, 1, 0.05);
        this.tone(75, 42, 1.4, 'sawtooth', 0.16, 0.1, 0.2);
        this.crackle(1.6, 14, 0.18, 0.3);
        break;
      case 'river':
      case 'beam':
        this.noise('bandpass', 900, 2600, 0.12, 0.7);
        this.boom(1.1, 0.02);
        this.tone(190, 95, 1.7, 'sawtooth', 0.26, 0.03, 0.03);
        this.tone(382, 190, 1.7, 'sawtooth', 0.12, 0.03, 0.03);
        this.noise('lowpass', 3200, 700, 1.7, 0.6, 0.03, 1, 0.04);
        break;
      case 'hammer':
        this.tone(130, 520, 2.1, 'sine', 0.24, 0, 1.2);
        this.tone(196, 784, 2.1, 'triangle', 0.13, 0, 1.4);
        for (let i = 0; i < 12; i++) this.tone(880 + i * 90, 1320 + i * 90, 0.3, 'sine', 0.05, i * 0.16);
        break;
      case 'furnace':
      case 'aura':
        // Rising ki scream over a burning floor.
        this.tone(140, 1100, 0.6, 'sawtooth', 0.2, 0, 0.3);
        this.boom(1, 0.5);
        this.noise('bandpass', 500, 1400, 2.4, 0.4, 0.4, 1.4, 0.15);
        for (let i = 0; i < 16; i++) this.tone(420, 620, 0.09, 'sawtooth', 0.045, 0.55 + i * 0.12);
        break;
      case 'rivets':
        [0, 0.12, 0.24].forEach((t) => {
          this.noise('bandpass', 2600, 700, 0.06, 0.9, t);
          this.tone(210, 70, 0.1, 'square', 0.2, t);
        });
        this.clank(0.5, 0.4, 1.4);
        break;
      case 'guard':
        this.clank(1.1, 0, 0.5);
        this.struck(147, 1.2, 0.2);
        break;
      case 'pistol':
        // A twang as it stretches, the smack, and the snap home.
        this.tone(130, 620, 0.18, 'triangle', 0.4, 0.08, 0.02);
        this.boom(1.1, 0.26);
        this.noise('bandpass', 1800, 500, 0.12, 1, 0.26, 1.5);
        for (let i = 0; i < 5; i++) this.tone(320 - i * 30, 210 - i * 20, 0.1, 'triangle', 0.16 - i * 0.025, 0.36 + i * 0.09);
        this.tone(640, 120, 0.16, 'triangle', 0.3, 1.1);
        break;
      default:
        this.ultimate(kind);
    }
  }

  /** Every ultimate opens on the same drawn breath, then sounds like what it is. */
  private ultimate(kind: VfxKind) {
    this.noise('highpass', 6000, 1200, 0.12, 0.9);
    this.tone(60, 300, 0.55, 'triangle', 0.24, 0, 0.4);
    const land = (at: number, g = 1.7) => {
      this.boom(g, at);
      this.tone(62, 24, 1.8, 'sine', 0.9, at, 0.01);
    };
    switch (kind) {
      case 'nightfall': this.tone(220, 880, 1.4, 'sawtooth', 0.12, 0, 0.6); this.tone(330, 60, 1.4, 'sawtooth', 0.12, 0, 0.6); land(1.45); return this.crackle(1.6, 40, 0.35, 1.45);
      case 'migration': this.flutter(40, 0.06, 0.5); this.gust(2, 0.5); land(1.7); return this.struck(110, 3, 0.3, 1.7);
      case 'cyclone': this.gust(3, 0.9, 0.1, 700, 3400); for (let i = 0; i < 26; i++) this.tone(900 + (i % 4) * 160, 500, 0.09, 'sawtooth', 0.05, 0.2 + i * 0.1); return [0.5, 1.05, 1.6].forEach((t) => land(t, 1));
      case 'festival': this.gust(2.6, 0.6, 0.1); this.flutter(24, 0.08, 0.5, 0.2); this.pluck([76, 79, 81, 84, 81, 88], 0.15, 0.13, 0.2); return [0.5, 1.05, 1.6].forEach((t) => land(t, 0.9));
      case 'typhoon': this.gust(3, 1, 0, 160, 1300); this.gust(2.4, 0.7, 0.5, 300, 2600); return land(2.2);
      case 'molten': this.tone(140, 1100, 0.7, 'sawtooth', 0.16, 0, 0.4); this.tone(190, 80, 2.4, 'sawtooth', 0.26, 0.7, 0.03); this.noise('lowpass', 3200, 600, 2.4, 0.7, 0.7, 1, 0.04); this.crackle(2, 30, 0.25, 0.8); return land(0.7);
      case 'gatling': for (let i = 0; i < 30; i++) { this.noise('bandpass', 1500 + (i % 5) * 200, 500, 0.06, 0.7, 0.25 + i * 0.06, 1.4); this.tone(150, 60, 0.07, 'sine', 0.4, 0.25 + i * 0.06); } this.tone(120, 700, 0.25, 'triangle', 0.4, 2.05); return land(2.3, 1.9);
      case 'bazooka': this.tone(110, 760, 0.85, 'triangle', 0.3, 0, 0.3); this.noise('bandpass', 500, 3000, 0.2, 0.7, 0.92, 2); return land(1.12, 2);
      case 'redhawk': this.blaze(2.2, 1, 0.1); this.tone(130, 700, 0.22, 'triangle', 0.35, 0.4); land(0.62, 1.2); this.tone(1900, 900, 0.7, 'sawtooth', 0.07, 1.05, 0.05); return land(1.05, 1.8);
      case 'ascend': this.splash(1, 0.8); this.blaze(2.4, 0.8, 0.8); this.tone(82, 330, 1.4, 'triangle', 0.25, 0.4, 0.3); return land(1.3);
      case 'wave': this.splash(1.4, 1); this.splash(1.6, 1, 1.2); return land(1.35);
      case 'hunt': this.gallop(8, 0.27, 0.1); this.tone(262, 392, 0.7, 'sawtooth', 0.09, 0.1, 0.2); return land(1.6, 1.2);
      case 'anvils': return [0.55, 0.97, 1.39, 1.81].forEach((t, i) => { this.clank(1.1, t, 0.8 - i * 0.12); land(t, i === 3 ? 1.8 : 0.9); });
      case 'gears': for (let i = 0; i < 16; i++) this.clank(0.45, 0.4 + i * 0.13, 0.55 + (i % 3) * 0.14); return land(2.05);
      case 'fortress': [0.35, 0.75].forEach((t) => this.clank(1.2, t, 0.35)); this.struck(131, 2, 0.25, 1.3); return land(1.3, 1.3);
      case 'colossus': this.tone(180, 40, 1, 'sawtooth', 0.2, 0.1, 0.5); this.clank(1.6, 1.05, 0.3); return land(1.05, 2);
      case 'serpent': this.blaze(2.8, 0.9); this.noise('bandpass', 5200, 3000, 1.2, 0.35, 0.6, 5, 0.4); return land(1.75, 1.3);
      case 'eruption': this.tone(38, 52, 0.9, 'sawtooth', 0.4, 0, 0.5); this.blaze(2.4, 1, 0.75); return [0.75, 1.15, 1.6].forEach((t) => land(t, 1.3));
      case 'fireworks': return [0.55, 0.95, 1.35, 1.75, 2.3].forEach((t, i) => { this.tone(700, 2100, 0.4, 'sine', 0.06, t - 0.45, 0.2); this.boom(i === 4 ? 1.5 : 0.9, t); this.crackle(0.7, 38, 0.3, t + 0.08); });
      case 'papermoon': this.pluck([74, 77, 81, 86, 89, 93], 0.16, 0.16, 0.2); this.struck(147, 2.4, 0.25, 1.3); return land(1.3, 1.1);
      case 'tide': this.splash(1.6, 0.7); this.pluck([69, 72, 76, 81, 84, 88, 93], 0.2, 0.14, 0.4); return land(1.9, 0.9);
      case 'toll': [0.35, 0.85, 1.35].forEach((t) => this.struck(233, 1.4, 0.24, t)); this.struck(98, 3.5, 0.5, 2.3); return land(2.3);
      case 'inktide': this.splash(1.1, 1, 0.1); this.noise('highpass', 7000, 2600, 0.14, 1, 1.85); return land(1.87);
      case 'moonfall': this.crackle(0.6, 40, 0.4, 0.2); return [0.75, 1.5, 1.8, 2.1].forEach((t) => land(t, 1.2));
      case 'screens': this.clank(0.7, 0.42, 0.7); this.gallop(5, 0.28, 0.6); this.noise('highpass', 7000, 2600, 0.16, 1, 2.1); return land(2.12, 1.4);
      case 'loom': for (let i = 0; i < 22; i++) this.tone(900 + i * 90, 1500 + i * 90, 0.12, 'triangle', 0.09, i * 0.038 + 0.05); this.tone(2600, 5200, 0.2, 'sine', 0.2, 1.35); return land(1.35, 1.2);
      case 'comet': this.tone(5200, 900, 0.3, 'sine', 0.22); this.noise('highpass', 7600, 1500, 0.5, 0.8, 0.02); return land(0.26, 1.3);
      case 'stars': this.pluck([72, 76, 79, 83, 86, 88, 91, 95, 98], 0.12, 0.13, 0.1); return [1.45, 2.05].forEach((t) => land(t, 1.2));
      case 'feathers': this.flutter(30, 0.06, 0.45); return [0.7, 0.95, 1.2, 1.45, 1.7, 2.05].forEach((t, i) => { this.noise('highpass', 6500, 2200, 0.12, 0.8, t); if (i === 5) land(t, 1.3); });
      case 'daynight': this.tone(131, 262, 1.2, 'triangle', 0.22, 0, 0.6); this.tone(392, 262, 1.2, 'sine', 0.16, 0, 0.6); this.struck(131, 2.6, 0.35, 1.2); return land(1.2);
      case 'antlers': this.crackle(2, 50, 0.5); return [0.45, 0.8, 1.15, 1.6].forEach((t) => { this.noise('highpass', 5200, 700, 0.22, 1, t); land(t, 1.2); });
      case 'dragon': for (let i = 0; i < 9; i++) { this.tone(130, 70, 0.16, 'sine', 0.7, 0.2 + i * 0.3); this.clank(0.35, 0.35 + i * 0.3, 1.7); } this.pluck([81, 84, 81, 79, 76, 79, 81, 88], 0.15, 0.12, 0.3); return land(2.7, 1.3);
      default: return land(0.6);
    }
  }

  /** The dummy takes a blow. */
  straw(strength = 1) {
    if (!this.ac) return;
    this.noise('bandpass', 1500, 500, 0.12, 0.8 * strength, 0, 0.8);
    this.tone(170, 70, 0.14, 'sine', 0.7 * strength);
    this.noise('highpass', 4200, 5200, 0.16, 0.2 * strength, 0.03);
  }
  collapse() {
    if (!this.ac) return;
    for (let i = 0; i < 9; i++) this.tone(260 + Math.random() * 320, 120, 0.09, 'triangle', 0.35, i * 0.055 + Math.random() * 0.03);
    this.noise('bandpass', 1400, 400, 0.5, 0.7, 0.05);
    this.pluck([60, 64, 67, 72], 0.09, 0.16, 1.95);
  }
  clang() {
    if (this.ac) this.clank(1.1, 0, 0.7);
  }

  /** Rising hum while a sign is held. */
  chargeStart(seconds: number) {
    if (!this.ac || this.hum) return;
    const ac = this.ac;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(620, t + seconds + 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + seconds);
    o.connect(g).connect(this.sfx);
    o.start(t);
    this.hum = {
      stop: (at) => {
        g.gain.cancelScheduledValues(at);
        g.gain.setTargetAtTime(0.0001, at, 0.03);
        o.stop(at + 0.2);
      },
    };
  }
  chargeStop() {
    if (this.ac && this.hum) this.hum.stop(this.ac.currentTime);
    this.hum = null;
  }

  /** Crisp chime. Each step of the chain is a note higher. */
  seal(step: number) {
    if (!this.ac) return;
    const f = [880, 1174.7, 1568][Math.min(step, 3) - 1] ?? 880;
    this.tone(f, f, 0.5, 'sine', 0.28);
    this.tone(f * 2.01, f * 2, 0.35, 'sine', 0.1);
    this.noise('highpass', 7000, 9000, 0.05, 0.25);
  }
  combo() {
    if (!this.ac) return;
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.22, 'square', 0.1, i * 0.06));
    this.boom(0.8, 0.24);
  }
  hit(strength = 1) {
    if (!this.ac) return;
    this.noise('bandpass', 2400, 300, 0.16, 0.9 * strength);
    this.boom(strength);
  }
  clash() {
    if (!this.ac) return;
    this.noise('highpass', 2600, 700, 0.3, 0.9);
    this.boom(1.6);
    this.tone(48, 48, 2, 'sawtooth', 0.22, 0, 0.05);
    this.tone(880, 1760, 2, 'sawtooth', 0.05, 0, 1);
    this.crackle(2, 48, 0.4);
  }
  ko() {
    if (!this.ac) return;
    this.boom(1.8);
    for (let i = 0; i < 30; i++) this.tone(1600 + Math.random() * 5200, 900 + Math.random() * 1200, 0.1 + Math.random() * 0.3, 'triangle', 0.09, 0.03 + Math.random() * 0.5);
    this.noise('highpass', 4200, 2600, 0.8, 0.5, 0.02);
    this.tone(90, 22, 2.4, 'sine', 0.9, 0.1);
  }
  shutter() {
    if (!this.ac) return;
    this.noise('bandpass', 3400, 2800, 0.03, 0.9, 0, 2, 0.001);
    this.noise('bandpass', 2000, 1500, 0.045, 0.8, 0.075, 2, 0.001);
  }
  scan() {
    if (this.ac) this.tone(1500, 1900, 0.05, 'square', 0.06);
  }
  tick() {
    if (this.ac) this.tone(1200, 900, 0.03, 'square', 0.05);
  }
  denied() {
    if (!this.ac) return;
    this.tone(180, 140, 0.12, 'square', 0.12);
    this.tone(150, 110, 0.14, 'square', 0.12, 0.1);
  }

  /* ------------------------------- Realm ------------------------------- */

  private rising: { stop: (t: number) => void } | null = null;

  /** Power swelling in the hand. It climbs until the spell is let go. */
  swell(kind: Flavour, seconds: number) {
    if (!this.ac) return;
    this.swellStop();
    const ac = this.ac;
    const t = ac.currentTime;
    const [low, high, wave, breath] = ({ wind: [120, 520, 'sine', 2600], spark: [180, 1400, 'sawtooth', 6400], fire: [70, 230, 'sawtooth', 1300], void: [48, 330, 'sawtooth', 900], metal: [160, 640, 'square', 3000], rubber: [130, 700, 'triangle', 1500], light: [150, 900, 'triangle', 3600] } as const)[kind];
    const out = ac.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.12, t + 0.06);
    out.gain.exponentialRampToValueAtTime(0.34, t + seconds);
    out.connect(this.sfx);
    const voices = [1, 1.007, 1.5].map((k) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = wave;
      o.frequency.setValueAtTime(low * k, t);
      o.frequency.exponentialRampToValueAtTime(high * k, t + seconds);
      g.gain.value = k === 1.5 ? 0.12 : 0.24;
      o.connect(g).connect(out);
      o.start(t);
      return o;
    });
    const n = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    n.buffer = this.noiseBuf;
    n.loop = true;
    f.type = 'bandpass';
    f.Q.value = 1.6;
    f.frequency.setValueAtTime(breath * 0.2, t);
    f.frequency.exponentialRampToValueAtTime(breath, t + seconds);
    // A flutter that quickens, like something about to break loose.
    const lfo = ac.createOscillator();
    const deep = ac.createGain();
    lfo.frequency.setValueAtTime(7, t);
    lfo.frequency.linearRampToValueAtTime(26, t + seconds);
    deep.gain.value = 0.09;
    lfo.connect(deep).connect(out.gain);
    lfo.start(t);
    n.connect(f).connect(out);
    n.start(t);
    this.rising = {
      stop: (at) => {
        out.gain.cancelScheduledValues(at);
        out.gain.setTargetAtTime(0.0001, at, 0.025);
        for (const x of [...voices, n, lfo]) x.stop(at + 0.2);
      },
    };
  }
  swellStop() {
    if (this.ac && this.rising) this.rising.stop(this.ac.currentTime);
    this.rising = null;
  }

  /** The spell leaves the hand. */
  launch(kind: Flavour, weight: number) {
    if (!this.ac) return;
    this.swellStop();
    const g = Math.min(1.2, weight);
    this.noise('bandpass', 700, 4200, 0.16, 0.9 * g, 0, 1.2);
    this.noise('bandpass', 3800, 500, 0.4, 0.5 * g, 0.05, 1.2);
    this.tone(210, 55, 0.24, 'sine', 0.75 * g);
    if (kind === 'spark') this.crackle(0.3, 70, 0.5 * g);
    else if (kind === 'fire') this.noise('lowpass', 1800, 260, 0.6, 0.8 * g, 0, 1, 0.02);
    else if (kind === 'void') this.tone(700, 50, 0.6, 'sawtooth', 0.18 * g);
    else if (kind === 'metal') this.noise('highpass', 4200, 1600, 0.07, 0.7 * g);
    else if (kind === 'rubber') this.tone(150, 820, 0.15, 'triangle', 0.5 * g, 0, 0.01);
    else if (kind === 'light') this.tone(500, 1700, 0.25, 'sine', 0.2 * g);
  }

  /** The spell lands. A sharp crack first, then the body of it, then the tail. */
  land(kind: Flavour, weight: number) {
    if (!this.ac) return;
    const g = Math.min(1.7, weight);
    const long = 0.35 + g * 0.7;
    this.noise('highpass', 3000, 700, 0.07, 0.9 * g, 0, 1, 0.001);
    this.tone(170, 30, long, 'sine', g);
    this.noise('lowpass', 1500, 70, long, 0.75 * g, 0.01);
    if (g > 0.9) {
      this.tone(58, 22, long * 1.7, 'sine', 0.8 * g, 0.03, 0.01);
      this.noise('lowpass', 320, 60, long * 2, 0.5 * g, 0.1, 1, 0.15);
    }
    if (kind === 'spark') this.crackle(long, 55, 0.4 * g);
    else if (kind === 'fire') this.blaze(long * 1.2, 0.5 * g);
    else if (kind === 'void') this.tone(420, 34, long * 1.5, 'sawtooth', 0.2 * g);
    else if (kind === 'metal') this.clank(0.6 * g, 0, 1.2);
    else if (kind === 'rubber') this.noise('bandpass', 1900, 500, 0.13, g, 0, 1.4);
    else if (kind === 'light') this.tone(1300, 320, long, 'triangle', 0.14 * g);
    else if (kind === 'wind') this.gust(long * 1.4, 0.45 * g);
  }
  beam(seconds: number) {
    if (!this.ac) return;
    this.swellStop();
    this.boom(1.3);
    this.tone(210, 95, seconds, 'sawtooth', 0.26, 0, 0.02);
    this.tone(317, 142, seconds, 'sawtooth', 0.15, 0, 0.02);
    this.noise('lowpass', 4200, 900, seconds * 1.1, 0.75, 0, 1, 0.02);
    this.noise('bandpass', 700, 380, seconds, 0.4, 0, 3, 0.05);
  }
  gale(seconds: number) {
    if (this.ac) this.gust(seconds * 1.1, 0.7, 0, 260, 1500);
  }
  gallopOn() {
    if (this.ac) this.gallop(4, 0.26);
  }
  /** Drawn steel, and the note that hangs in the air when it met something. */
  slash(hit: boolean) {
    if (!this.ac) return;
    this.noise('highpass', 2400, 9000, 0.13, 0.75, 0, 1.4, 0.004);
    this.tone(3100, 5200, 0.12, 'sine', 0.09);
    if (!hit) return;
    this.tone(2093, 2070, 0.9, 'sine', 0.12, 0.05);
    this.tone(3136, 3110, 0.6, 'sine', 0.07, 0.05);
    this.noise('bandpass', 1400, 260, 0.3, 0.8, 0.2);
    this.tone(120, 38, 0.4, 'sine', 0.7, 0.2);
  }
  /** Loose stones and beams. */
  crumble(n: number) {
    if (!this.ac) return;
    for (let i = 0; i < Math.min(12, n); i++) {
      const at = Math.random() * 0.5 + i * 0.03;
      this.tone(90 + Math.random() * 240, 50, 0.08, 'triangle', 0.22, at, 0.002);
      this.noise('bandpass', 400 + Math.random() * 1500, 240, 0.09, 0.3, at, 1.5, 0.002);
    }
  }
  /** One footfall on grass. */
  step() {
    if (!this.ac) return;
    this.noise('lowpass', 520, 160, 0.09, 0.1);
  }
  thump(weight: number) {
    if (!this.ac) return;
    this.tone(105, 26, 0.55, 'sine', 1.1 * weight);
    this.noise('lowpass', 420, 70, 0.4, 0.8 * weight);
    this.tone(310, 170, 0.07, 'square', 0.14 * weight);
  }
  /** The giant's voice: hollow wood and a long breath. */
  roar() {
    if (!this.ac) return;
    this.tone(88, 47, 1.1, 'sawtooth', 0.34, 0, 0.12);
    this.tone(131, 66, 1, 'sawtooth', 0.2, 0.03, 0.12);
    this.noise('bandpass', 520, 240, 1, 0.5, 0, 2, 0.15);
    for (let i = 0; i < 5; i++) this.tone(420 - i * 40, 230, 0.06, 'triangle', 0.3, i * 0.07);
  }
  spit() {
    if (!this.ac) return;
    this.tone(300, 900, 0.12, 'sine', 0.2);
    this.noise('bandpass', 900, 1900, 0.1, 0.2);
  }
  pop() {
    if (!this.ac) return;
    this.tone(260, 1300, 0.09, 'sine', 0.42);
    this.noise('bandpass', 1300, 380, 0.16, 0.6, 0.03);
    this.tone(1568, 1568, 0.2, 'triangle', 0.1, 0.06);
  }
  ouch() {
    if (!this.ac) return;
    this.boom(1.5);
    this.tone(330, 110, 0.4, 'sawtooth', 0.22);
    this.noise('bandpass', 1700, 300, 0.22, 0.9);
  }

  /* ------------------------------- Music ------------------------------- */

  get currentTrack() {
    return this.track;
  }

  play(track: TrackId) {
    this.unlock();
    clearInterval(this.timer);
    this.clipNode?.stop();
    this.clipNode = null;
    this.track = track;
    if (track === 'off') return;
    if (track === 'upload') {
      if (!this.clip) {
        this.track = 'off';
        return;
      }
      const s = this.ac!.createBufferSource();
      s.buffer = this.clip;
      s.loop = true;
      s.playbackRate.value = this.overdrive ? 1.12 : 1;
      s.connect(this.music);
      s.start();
      this.clipNode = s;
      return;
    }
    this.stepIndex = 0;
    this.nextStep = this.ac!.currentTime + 0.06;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  /** Decodes a clip chosen by the user. It never leaves the browser. */
  async loadClip(file: File) {
    this.unlock();
    this.clip = await this.ac!.decodeAudioData(await file.arrayBuffer());
    this.play('upload');
  }

  setOverdrive(on: boolean) {
    this.overdrive = on;
    this.clipNode?.playbackRate.setTargetAtTime(on ? 1.12 : 1, this.ac!.currentTime, 0.15);
  }

  private schedule() {
    const ac = this.ac;
    if (!ac || this.track === 'off' || this.track === 'upload') return;
    const T = TRACKS[this.track];
    // After a background tab wakes up, skip ahead instead of rushing to catch up.
    if (this.nextStep < ac.currentTime - 0.3) this.nextStep = ac.currentTime + 0.05;
    while (this.nextStep < ac.currentTime + 0.12) {
      const at = Math.max(0, this.nextStep - ac.currentTime);
      const i = this.stepIndex % 16;
      const bar = Math.floor(this.stepIndex / 16) % T.roots.length;
      const root = T.roots[bar];
      const sixteenth = 60 / (T.bpm * (this.overdrive ? 1.18 : 1)) / 4;
      const on = (p: string) => p[i] === 'x';
      const drive = this.driven(T.drive);
      if (on(T.kick)) {
        this.tone(140, 42, 0.26, 'sine', 1, at, 0.002, this.music);
        this.kicks.push(this.nextStep);
      }
      if (on(T.snare)) {
        this.noise('bandpass', 1900, 1300, 0.18, 0.9, at, 0.8, 0.002, this.music);
        this.tone(230, 150, 0.1, 'triangle', 0.4, at, 0.002, this.music);
      }
      if (on(T.hat)) this.noise('highpass', 8200, 8200, 0.045, this.overdrive ? 0.38 : 0.24, at, 1, 0.001, this.music);
      if (on(T.bass)) this.tone(hz(root), hz(root), sixteenth * 1.5, T.wave, 0.34, at, 0.004, drive);
      if (this.track === 'sakuga' && i % 4 === 0) for (const n of [12, 19, 24]) this.tone(hz(root + n), hz(root + n), sixteenth * 3.4, 'sawtooth', 0.13, at, 0.004, drive);
      if (this.track === 'neon' && i === 0) for (const n of [24, 27, 31]) this.tone(hz(root + n), hz(root + n), sixteenth * 15, 'sawtooth', 0.045, at, 0.3, this.music);
      const lead = T.lead[i];
      if (lead !== null && (bar % 2 === 1 || this.overdrive)) this.tone(hz(root + lead + 12), hz(root + lead + 12), sixteenth * 2.6, 'square', 0.085, at, 0.006, this.music);
      this.nextStep += sixteenth;
      this.stepIndex++;
    }
  }

  private driven(amount: number): AudioNode {
    if (amount <= 1) return this.music;
    if (!this.driveNode) {
      this.driveNode = this.ac!.createWaveShaper();
      const lp = this.ac!.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      const g = this.ac!.createGain();
      g.gain.value = 0.5;
      this.driveNode.connect(lp).connect(g).connect(this.music);
    }
    const curve = new Float32Array(257);
    for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * amount);
    if (!this.driveNode.curve || Math.abs(this.driveNode.curve[200] - curve[200]) > 1e-4) this.driveNode.curve = curve;
    return this.driveNode;
  }

  /** 0 to 1 pulse that peaks on each kick. The grid lines breathe with it. */
  beat(): number {
    if (!this.ac || this.track === 'off') return 0;
    const now = this.ac.currentTime;
    if (this.track === 'upload') {
      const bins = new Uint8Array(this.analyser.frequencyBinCount);
      this.analyser.getByteFrequencyData(bins);
      return clamp(((bins[1] + bins[2] + bins[3]) / 3 / 255 - 0.45) * 2.2);
    }
    this.kicks = this.kicks.filter((k) => now - k < 0.4);
    const last = this.kicks.filter((k) => k <= now).pop();
    return last === undefined ? 0 : Math.exp(-(now - last) * 9);
  }
}
