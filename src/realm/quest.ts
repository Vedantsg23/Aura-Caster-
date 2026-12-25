/** The rules of a quest: stages, hearts, score and stars. No drawing, so the rules can be tested. */
export type StageId = 'towers' | 'valley' | 'imps' | 'giant' | 'playground';

export interface StageInfo {
  id: StageId;
  name: string;
  goal: string;
  tip: string;
  /** Seconds for three stars. */
  par: number;
}
export const STAGES: StageInfo[] = [
  { id: 'towers', name: 'Topple Yard', goal: 'Bring down the three towers', tip: 'Pinch thumb and index, drag a line across a tower, let go', par: 45 },
  { id: 'valley', name: 'Lantern Valley', goal: 'Walk the valley and find the 7 lost lanterns', tip: 'Follow the lantern marker. If a light sits on a roof, bring the roof down', par: 90 },
  { id: 'imps', name: 'Inkling Raid', goal: 'Send 18 inklings home', tip: 'Aim with your hand. Cut or guard against the ink they throw', par: 70 },
  { id: 'giant', name: 'Dondaru', goal: 'Knock the Stacked Giant down to his head', tip: 'Cut his boulders in the air. Hit him while he winds up to stagger him', par: 80 },
  { id: 'playground', name: 'Playground', goal: 'Break anything you like', tip: 'Nothing fights back here. Press R to put it all back', par: 0 },
];
export const HEARTS = 5;
export const INKLINGS = 18;
export const SEGMENTS = 5;
export const LANTERNS = 7;

export type QuestPhase = 'menu' | 'playing' | 'won' | 'lost';
export type Records = Partial<Record<StageId, { stars: number; seconds: number; score: number }>>;

export interface QuestView {
  phase: QuestPhase;
  stage: StageId;
  hearts: number;
  seconds: number;
  score: number;
  /** Hits in a row without a pause. */
  chain: number;
  done: number;
  total: number;
  stars: number;
  /** Health of the giant's segments, from the ground up. */
  boss: number[];
  best: Records;
  loading: boolean;
}

export class Quest {
  phase: QuestPhase = 'menu';
  stage: StageId = 'towers';
  hearts = HEARTS;
  seconds = 0;
  score = 0;
  chain = 0;
  done = 0;
  total = 0;
  stars = 0;
  private chainLeft = 0;
  /** A moment of safety after each hit, so one volley cannot take everything. */
  private safe = 0;

  constructor(private store: Pick<Storage, 'getItem' | 'setItem'> | null = null, public best: Records = {}) {
    try {
      this.best = JSON.parse(store?.getItem(KEY) ?? '{}') ?? {};
    } catch {
      this.best = {};
    }
  }

  start(stage: StageId) {
    this.stage = stage;
    this.phase = 'playing';
    this.hearts = HEARTS;
    this.seconds = this.score = this.chain = this.done = this.stars = this.chainLeft = this.safe = 0;
    this.total = { towers: 3, valley: LANTERNS, imps: INKLINGS, giant: SEGMENTS, playground: 0 }[stage];
  }
  leave() {
    this.phase = 'menu';
  }

  tick(dt: number) {
    if (this.phase !== 'playing') return;
    this.seconds += dt;
    this.safe = Math.max(0, this.safe - dt);
    this.chainLeft -= dt;
    if (this.chainLeft <= 0) this.chain = 0;
  }

  /** Points for a hit. A chain of hits is worth more and more. */
  hit(points: number) {
    if (this.phase !== 'playing') return 0;
    this.chain++;
    this.chainLeft = 3.2;
    const gain = Math.round(points * (1 + Math.min(this.chain - 1, 20) * 0.1));
    this.score += gain;
    return gain;
  }

  /** One goal met: a tower down, an inkling gone, a segment knocked out. Returns true when that wins. */
  advance(): boolean {
    if (this.phase !== 'playing' || !this.total) return false;
    this.done = Math.min(this.total, this.done + 1);
    if (this.done < this.total) return false;
    this.phase = 'won';
    this.stars = this.starsNow();
    const old = this.best[this.stage];
    this.best = {
      ...this.best,
      [this.stage]: {
        stars: Math.max(old?.stars ?? 0, this.stars),
        seconds: Math.min(old?.seconds ?? Infinity, Math.round(this.seconds * 10) / 10),
        score: Math.max(old?.score ?? 0, this.score),
      },
    };
    try {
      this.store?.setItem(KEY, JSON.stringify(this.best));
    } catch {
      // Private windows refuse storage. The record still shows until the page closes.
    }
    return true;
  }

  /** Returns false when the hit did not count. */
  hurt(): boolean {
    if (this.phase !== 'playing' || this.stage === 'playground' || this.safe > 0) return false;
    this.hearts--;
    this.safe = 1.2;
    this.chain = 0;
    if (this.hearts <= 0) this.phase = 'lost';
    return true;
  }

  heal() {
    if (this.phase === 'playing') this.hearts = Math.min(HEARTS, this.hearts + 1);
  }

  /** One star for winning, one for speed, one for keeping most of your hearts. */
  private starsNow() {
    const par = STAGES.find((s) => s.id === this.stage)!.par;
    return 1 + (this.seconds <= par ? 1 : 0) + (this.hearts >= HEARTS - 1 ? 1 : 0);
  }

  view(boss: number[], loading: boolean): QuestView {
    const { phase, stage, hearts, seconds, score, chain, done, total, stars, best } = this;
    return { phase, stage, hearts, seconds: Math.floor(seconds), score, chain, done, total, stars, boss, best, loading };
  }
}
const KEY = 'aura-caster/quest/v1';
