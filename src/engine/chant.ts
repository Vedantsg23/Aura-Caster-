/**
 * Chant Boost: listens for technique names with the Web Speech API.
 * Some browsers send this audio to their own speech service, so it is off until asked for.
 */
interface SpeechResult { isFinal: boolean; [i: number]: { transcript: string } }
interface SpeechEvent { resultIndex: number; results: { length: number; [i: number]: SpeechResult } }
interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  abort(): void;
}
type Ctor = new () => Recognizer;

const ctor = (): Ctor | undefined => {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const chantSupported = () => !!ctor();

export class ChantListener {
  private rec: Recognizer | null = null;
  private on = false;

  constructor(
    private heard: (text: string) => void,
    private failed: (reason: string) => void,
  ) {}

  start() {
    const C = ctor();
    if (!C) return this.failed('This browser has no speech recognition. Chrome, Edge and Safari do.');
    this.on = true;
    const rec = new C();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) this.heard(e.results[i][0].transcript.toLowerCase());
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        this.on = false;
        this.failed('Microphone access is blocked. Allow it in the address bar to use Chant Boost.');
      } else if (e.error === 'network') {
        this.on = false;
        this.failed('The speech service cannot be reached right now.');
      }
    };
    // Recognition ends itself after silence, so start it again.
    rec.onend = () => {
      if (this.on) setTimeout(() => this.on && rec.start(), 250);
    };
    rec.start();
    this.rec = rec;
  }

  stop() {
    this.on = false;
    this.rec?.abort();
    this.rec = null;
  }
}

/** True when any chant phrase appears in what was heard. */
export const matchesChant = (text: string, chants: string[]) => {
  const flat = text.replace(/[^\p{L}\p{N}]+/gu, '');
  return chants.some((c) => flat.includes(c.replace(/[^\p{L}\p{N}]+/gu, '')));
};
