/**
 * The Training Hall: a list of short lessons, and the bookkeeping that knows what to do next.
 * It hears about every seal, ultimate and point of damage, and decides when a goal is met.
 */
import { COMBOS, POWERS } from '../data/presets';

export type Goal =
  | { kind: 'sign'; id: string; reps: number }
  | { kind: 'combo'; id: string; reps: number }
  /** Deal this much damage to the dummy, any way you like. */
  | { kind: 'damage'; reps: number }
  /** Land this many different ultimates. */
  | { kind: 'ultimates'; reps: number };

export interface Lesson {
  id: string;
  name: string;
  line: string;
  goals: Goal[];
}

const sign = (id: string, reps = 2): Goal => ({ kind: 'sign', id, reps });
const combo = (id: string, reps = 1): Goal => ({ kind: 'combo', id, reps });

export const LESSONS: Lesson[] = [
  { id: 'open', name: 'First three signs', line: 'An open palm, two fingers and a fist.', goals: [sign('cranes'), sign('needle'), sign('inkbreak')] },
  { id: 'thumb', name: 'Thumbs out', line: 'Three signs where the thumb does the work.', goals: [sign('guard'), sign('rivets'), sign('lantern')] },
  { id: 'count', name: 'Count to three', line: 'Raise one finger, then two, then three.', goals: [sign('spire'), sign('needle', 1), sign('kites'), sign('stag')] },
  { id: 'fine', name: 'Careful fingers', line: 'Touch, cross, then tip the crossed hand.', goals: [sign('bell'), sign('eclipse'), sign('koi')] },
  { id: 'punch', name: 'Stretch your arm', line: 'One fist, two ways up. Sideways, it flies.', goals: [sign('inkbreak', 1), sign('pistol', 3), combo('u-bazooka')] },
  { id: 'both', name: 'Both hands', line: 'Two fists, two cupped hands, one high palm.', goals: [sign('furnace'), sign('river'), sign('hammer')] },
  { id: 'chain2', name: 'Your first chains', line: 'Two signs in a row. Let go, then make the next.', goals: [combo('u-loom'), combo('u-tide'), combo('u-gears')] },
  { id: 'river', name: 'Beam chains', line: 'End with cupped hands and push the beam out.', goals: [combo('u-wave'), combo('u-molten'), combo('u-ascend')] },
  { id: 'rubber', name: 'Rubber chains', line: 'A burning punch, then more punches than anyone can count.', goals: [combo('u-redhawk'), combo('u-gatling')] },
  { id: 'chain3', name: 'Three in a row', line: 'Longer chains, bigger endings.', goals: [combo('u-cyclone'), combo('u-hunt'), combo('u-night'), combo('u-festival')] },
  { id: 'spar', name: 'Spar with Moku', line: 'No list this time. Knock it down your way.', goals: [{ kind: 'damage', reps: 400 }, { kind: 'ultimates', reps: 3 }] },
];

export interface TrainingView {
  lesson: Lesson;
  /** Position in the lesson list, or -1 for a practice picked from the guide. */
  index: number;
  goal: number;
  reps: number;
  /** Signs already linked toward the current combo goal. */
  linked: number;
  finished: boolean;
  done: string[];
}

export type TrainEvent = 'rep' | 'goal' | 'lesson' | null;

const KEY = 'aura-caster/training/v1';

export class Trainer {
  private lesson = LESSONS[0];
  private index = 0;
  private goal = 0;
  private reps = 0;
  private linked = 0;
  private finished = false;
  private seen = new Set<string>();
  private done: Set<string>;

  constructor(private store: Pick<Storage, 'getItem' | 'setItem'> | null = null) {
    let saved: unknown = [];
    try {
      saved = JSON.parse(store?.getItem(KEY) ?? '[]');
    } catch {
      // A blocked or damaged store only loses the ticks.
    }
    this.done = new Set(Array.isArray(saved) ? saved.filter((x): x is string => LESSONS.some((l) => l.id === x)) : []);
    this.start(Math.max(0, LESSONS.findIndex((l) => !this.done.has(l.id))));
  }

  start(index: number) {
    this.index = index;
    this.begin(LESSONS[index]);
  }
  /** One sign or one combo, chosen by the player. */
  practise(id: string) {
    const c = COMBOS.find((x) => x.id === id);
    const p = POWERS.find((x) => x.id === id);
    const name = (c ?? p)?.name;
    if (!name) return;
    this.index = -1;
    this.begin({ id: `practice-${id}`, name, line: 'Practice until it feels easy.', goals: [c ? combo(id, 3) : sign(id, 3)] });
  }
  next() {
    this.start(this.index < 0 ? 0 : (this.index + 1) % LESSONS.length);
  }
  skip() {
    if (!this.finished) this.advance();
  }
  private begin(l: Lesson) {
    this.lesson = l;
    this.goal = this.reps = this.linked = 0;
    this.finished = false;
    this.seen.clear();
  }

  get current(): Goal | null {
    return this.finished ? null : this.lesson.goals[this.goal];
  }

  /** The sign to make right now, if the goal asks for a particular one. */
  get target(): string | null {
    const g = this.current;
    if (g?.kind === 'sign') return g.id;
    if (g?.kind === 'combo') return COMBOS.find((c) => c.id === g.id)?.sequence[this.linked] ?? null;
    return null;
  }

  /** Follows the open chain, so the next sign to make is always known. */
  follow(chain: string[]) {
    const g = this.current;
    if (g?.kind !== 'combo') return;
    const seq = COMBOS.find((c) => c.id === g.id)?.sequence ?? [];
    let n = Math.min(chain.length, seq.length - 1);
    // The tail of the chain may already be the start of this combo.
    while (n > 0 && !seq.slice(0, n).every((s, i) => s === chain[chain.length - n + i])) n--;
    this.linked = n;
  }

  onSeal(id: string): TrainEvent {
    const g = this.current;
    return g?.kind === 'sign' && g.id === id ? this.count(1) : null;
  }
  onUltimate(id: string): TrainEvent {
    const g = this.current;
    if (g?.kind === 'combo' && g.id === id) return this.count(1);
    if (g?.kind === 'ultimates' && !this.seen.has(id)) {
      this.seen.add(id);
      return this.count(1);
    }
    return null;
  }
  onDamage(n: number): TrainEvent {
    return this.current?.kind === 'damage' ? this.count(n) : null;
  }

  private count(n: number): TrainEvent {
    this.reps += n;
    this.linked = 0;
    return this.reps >= this.current!.reps ? this.advance() : 'rep';
  }
  private advance(): TrainEvent {
    this.reps = this.linked = 0;
    if (this.goal < this.lesson.goals.length - 1) {
      this.goal++;
      return 'goal';
    }
    this.finished = true;
    if (this.index >= 0) {
      this.done.add(this.lesson.id);
      try {
        this.store?.setItem(KEY, JSON.stringify([...this.done]));
      } catch {
        // Private windows may refuse. The lesson still counts for this visit.
      }
    }
    return 'lesson';
  }

  view(): TrainingView {
    return { lesson: this.lesson, index: this.index, goal: this.goal, reps: this.reps, linked: this.linked, finished: this.finished, done: [...this.done] };
  }
}
