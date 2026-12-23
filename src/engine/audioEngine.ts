/**
 * Procedural sound. Every effect is synthesised with the Web Audio API, so there are no
 * audio files. It also runs the beat-synced music loops and plays an uploaded clip.
 */
import { clamp } from './math';
import type { VfxKind } from './types';

export type TrackId = 'off' | 'neon' | 'sakuga' | 'domain' | 'upload';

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

const TRACKS: Record<'neon' | 'sakuga' | 'domain', Track> = {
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
  domain: {
    label: 'Domain Trap', bpm: 140, roots: [26, 26, 29, 25], wave: 'triangle', drive: 2,
    bass: 'x.....x...x.....', kick: 'x.....x...x..x..', snare: '........x.......', hat: 'x.xxx.x.x.xxxxxx',
    lead: [24, null, null, 25, null, null, 24, null, null, null, 19, null, null, 20, null, null],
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

  cast(kind: VfxKind) {
    if (!this.ac) return;
    this.chargeStop();
    this.syncedDrop();
    switch (kind) {
      case 'void':
      case 'ring':
        // Sub-bass void hum with a reversed swell.
        this.boom(0.9);
        this.tone(55, 41, 2.6, 'sine', 0.7, 0.05, 0.4);
        this.tone(82.5, 62, 2.4, 'triangle', 0.28, 0.05, 0.6);
        this.tone(1240, 310, 1.8, 'sine', 0.07, 0.1, 0.5);
        this.noise('bandpass', 260, 90, 2.2, 0.25, 0, 4, 0.7);
        break;
      case 'purple':
        this.tone(220, 880, 0.75, 'sawtooth', 0.13, 0, 0.4);
        this.tone(330, 60, 0.75, 'sawtooth', 0.13, 0, 0.4);
        this.boom(1.2, 0.75);
        this.tone(70, 38, 1.8, 'sine', 0.7, 0.78, 0.05);
        this.crackle(1.3, 28, 0.22, 0.8);
        break;
      case 'blackflash':
        this.noise('highpass', 5200, 900, 0.09, 1);
        this.boom(1.4, 0.02);
        this.tone(70, 28, 0.9, 'square', 0.22, 0.02);
        this.crackle(0.45, 50, 0.4, 0.04);
        break;
      case 'rasengan':
      case 'orb':
        // Wind rush with a fast wobble.
        this.noise('bandpass', 420, 2400, 1.7, 0.55, 0, 2.5, 0.12);
        this.noise('bandpass', 1900, 900, 1.7, 0.25, 0, 6, 0.2);
        for (let i = 0; i < 14; i++) this.tone(300 + i * 34, 520 + i * 40, 0.11, 'sine', 0.09, i * 0.09);
        this.tone(110, 70, 0.4, 'sine', 0.5);
        break;
      case 'chidori':
      case 'lightning':
        this.crackle(1.5, 60, 0.55);
        this.noise('highpass', 3200, 5200, 1.4, 0.16, 0, 1, 0.02);
        // A thousand birds: quick, uneven chirps.
        for (let t = 0; t < 1.3; t += 0.045 + Math.random() * 0.03) this.tone(2700 + Math.random() * 1500, 4600, 0.035, 'triangle', 0.06, t);
        this.boom(0.55);
        break;
      case 'katon':
      case 'fire':
        this.noise('lowpass', 260, 1500, 0.4, 0.8, 0, 1, 0.1);
        this.noise('lowpass', 1500, 240, 1.7, 0.75, 0.35, 1, 0.05);
        this.tone(75, 42, 1.4, 'sawtooth', 0.16, 0.1, 0.2);
        this.crackle(1.6, 14, 0.18, 0.3);
        break;
      case 'kamehameha':
      case 'beam':
        this.noise('bandpass', 900, 2600, 0.12, 0.7);
        this.boom(1.1, 0.02);
        this.tone(190, 95, 1.7, 'sawtooth', 0.26, 0.03, 0.03);
        this.tone(382, 190, 1.7, 'sawtooth', 0.12, 0.03, 0.03);
        this.noise('lowpass', 3200, 700, 1.7, 0.6, 0.03, 1, 0.04);
        break;
      case 'spiritbomb':
        this.tone(130, 520, 2.1, 'sine', 0.24, 0, 1.2);
        this.tone(196, 784, 2.1, 'triangle', 0.13, 0, 1.4);
        for (let i = 0; i < 12; i++) this.tone(880 + i * 90, 1320 + i * 90, 0.3, 'sine', 0.05, i * 0.16);
        break;
      case 'saiyan':
      case 'aura':
        // Rising ki scream over a burning floor.
        this.tone(140, 1100, 0.6, 'sawtooth', 0.2, 0, 0.3);
        this.boom(1, 0.5);
        this.noise('bandpass', 500, 1400, 2.4, 0.4, 0.4, 1.4, 0.15);
        for (let i = 0; i < 16; i++) this.tone(420, 620, 0.09, 'sawtooth', 0.045, 0.55 + i * 0.12);
        break;
      case 'overdrive':
      case 'shuriken':
      case 'finalbeam':
        this.ultimate(kind);
        break;
    }
  }

  private ultimate(kind: VfxKind) {
    this.noise('highpass', 6000, 1200, 0.12, 0.9);
    this.tone(60, 480, kind === 'overdrive' ? 1.4 : 0.65, 'sawtooth', 0.2, 0, 0.5);
    const at = kind === 'overdrive' ? 1.45 : kind === 'finalbeam' ? 0.7 : 0.1;
    this.boom(1.7, at);
    this.tone(62, 24, 2.2, 'sine', 1, at, 0.01);
    if (kind === 'shuriken') {
      this.noise('bandpass', 700, 3600, 2.6, 0.6, at, 3, 0.1);
      for (let i = 0; i < 26; i++) this.noise('bandpass', 3200, 1400, 0.07, 0.35, at + i * 0.09, 5);
    } else {
      this.tone(210, 90, 2.2, 'sawtooth', 0.28, at, 0.02);
      this.noise('lowpass', 4200, 500, 2.4, 0.7, at, 1, 0.03);
      this.crackle(2, 34, 0.35, at);
    }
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
