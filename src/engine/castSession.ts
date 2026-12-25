/**
 * Runs one webcam page. It connects camera, tracker, classifier, combos, battle, VFX and sound
 * in a single animation loop, and publishes a small read-only snapshot for React at 10 Hz.
 */
import { COMBOS, POWERS, RULES } from '../data/presets';
import { AudioEngine, type TrackId } from './audioEngine';
import { BattleEngine, CpuBrain, energyCost, TRAVEL, type Projectile, type Attack, type BattleEvent, type Phase, type Side } from './battleEngine';
import { ChantListener, matchesChant } from './chant';
import { OverdriveTracker, type SealState } from './comboEngine';
import { DEMO_MOVES, moveDemoHand, newDemoHand, toHand, type DemoHandState, type DemoStep } from './demoHands';
import { coachSign, features, isGaugePose, KnnClassifier, palmCenter, palmSize, type Sample } from './gestureClassifier';
import { Dummy } from './dummy';
import { openCamera, Tracker, type CameraError } from './handTracking';
import { clamp, lerp, pick, rand } from './math';
import type { Snapshot } from './mangaExporter';
import { SignReader } from './signReader';
import { Trainer, type TrainEvent, type TrainingView } from './trainer';
import { emptyPack, loadPack, mergePacks, parsePack, savePack, serialisePack, type DojoPack } from './storage';
import type { Combo, Face, SchoolFilter, Hand, Power, SignMatch } from './types';
import { DIAL_MAX, VfxEngine, type EyeView, type Scene } from './vfxEngine';
import type { Anchor, Effect } from './vfx/effect';
import { KiCharge } from './vfx/anime';
import type { DemoStage } from '../heroes/DemoStage';
import { Glide, Lead, Lean, Reach, SIGHT, SteadyHands, type Dot } from '../realm/aim';
import { PinchReader, lineOf } from '../realm/pinch';
import { edgeTurn, REST, type Steps } from '../realm/walker';
import type { QuestView, StageId } from '../realm/quest';
import type { Realm, RealmEvent } from '../realm/realm';
import type { Spell } from '../realm/spells';

export type Mode = 'quest' | 'solo' | 'training' | 'versus' | 'dojo' | 'gauge';
export type Status = 'idle' | 'loading' | 'live' | 'demo';

export interface Banner {
  key: number;
  kind: 'fight' | 'combo' | 'ultimate' | 'clash' | 'ko' | 'gauge' | 'info';
  text: string;
  sub?: string;
  color: string;
}

/** Live guidance: what is being read, or what to change. */
export interface Coach {
  powerId: string;
  state: 'try' | 'fix' | 'hold';
  tip: string;
}

export interface View {
  status: Status;
  loading: string;
  error: CameraError | 'model' | null;
  mode: Mode;
  filter: SchoolFilter;
  sound: boolean;
  skeleton: boolean;
  chant: boolean;
  chantNote: string;
  cpu: boolean;
  /** The practice dummy is on stage. */
  dummy: boolean;
  training: TrainingView | null;
  track: TrackId;
  fps: number;
  conf: number;
  sign: string;
  /** Id of the sign being read, for the dock and the coach. */
  signId: string;
  coach: Coach | null;
  hands: number;
  coords: string;
  combo: number;
  overdrive: boolean;
  score: number;
  seals: [SealState, SealState];
  charge: [number, number];
  battle: {
    phase: Phase;
    hp: [number, number];
    energy: [number, number];
    buff: [boolean, boolean];
    guard: [boolean, boolean];
    burn: [boolean, boolean];
    chill: [boolean, boolean];
    timer: number;
    winner: Side | null;
    balance: number;
  };
  banner: Banner | null;
  pack: DojoPack;
  capture: { active: boolean; count: number; target: number; hands: number };
  /** Newest automatic snapshot, offered as a small card. */
  offer: Snapshot | null;
  /** Snapshot that is open in the share modal. */
  panel: Snapshot | null;
  scan: { active: boolean; level: number; best: number };
  quest: QuestView | null;
  /** Leaning toward the camera walks forward in the quest. */
  leanWalk: boolean;
  /** This browser cannot draw the 3D world. */
  noWorld: boolean;
}

interface Live {
  effect: Effect;
  powerId: string;
  ids: number[];
  at: number;
  power: Power | Combo;
  shot: boolean;
  boosted: boolean;
}

const P1 = '#00E5FF';
const P2 = '#FF003C';
export const SAMPLE_TARGET = 24;
const noSeals = (): SealState => ({ chain: [], remaining: 0, target: 3, next: [] });
/** Reading localStorage throws in some private windows. */
function storage() {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
/** Holds are short in the quest: a spell should answer the hand at once. */
const QUEST_HOLD = 190;
/** Height of a glove's palm, as a share of the screen. */
const GLOVE_SIZE = 0.115;
const DUMMY_X = 0.83;
/** Techniques that draw more of the caster's arm, so they need its colour. */
const RUBBER: ReadonlySet<string> = new Set(['pistol', 'gatling', 'bazooka', 'redhawk']);
const isCombo = (p: Power | Combo): p is Combo => 'sequence' in p;

export class CastSession {
  readonly audio = new AudioEngine();
  private vfx: VfxEngine;
  private tracker = new Tracker();
  private stream: MediaStream | null = null;
  private stage: DemoStage | null = null;
  private knn = new KnnClassifier();
  private readers = [new SignReader(), new SignReader()];
  private drives = [new OverdriveTracker(), new OverdriveTracker()];
  private live: [Live | null, Live | null] = [null, null];
  private moku = new Dummy();
  /** Attacks on their way to the dummy, and blows still to land. */
  private thrown: Projectile[] = [];
  private blows: { at: number; damage: number; big: boolean; attack: Attack }[] = [];
  private charged = false;
  private trainer = new Trainer(storage());
  private battle: BattleEngine;
  private cpuBrain = new CpuBrain();
  private chantEar: ChantListener;
  private heard: { text: string; at: number } | null = null;

  private hands: Hand[] = [];
  private faces: Face[] = [];
  private powers = new Map<string, Power>();
  private allowed = new Set<string>();
  private listeners = new Set<() => void>();
  private view: View;
  private raf = 0;
  private last = 0;
  private lastPublish = 0;
  private frames: number[] = [];
  private bannerTimer = 0;
  private timers = new Set<number>();
  private scene: Scene | null = null;
  private disposed = false;

  private demo = {
    pointer: { x: 0.9, y: 0.62 }, hands: [] as DemoHandState[], queue: [] as DemoStep[], left: 0, step: null as DemoStep | null,
  };
  private motion = 0;
  private lastWrist = new Map<number, { x: number; y: number }>();
  private light = 0.5;
  private lightCanvas = document.createElement('canvas');
  private scan = { since: 0, t: 0, level: 0, target: 0, locked: false, cool: 0, hand: null as Hand | null };
  private samples: Sample[] = [];
  private lastSample = 0;
  private rivalHurt = 0;
  private lowFps = 0;

  private realm: Realm | null = null;
  private realmLoading = false;
  private pinch = new PinchReader();
  /** The spell in the player's hand and the sign that holds it. */
  private spell: { spell: Spell; sign: string } | null = null;
  /** A line drawn with the mouse or a finger on the glass, in picture units. */
  private stroke: Dot[] | null = null;
  /** What a plain click casts in demo mode. */
  private favourite = 'cranes';

  constructor(
    private root: HTMLElement,
    private video: HTMLVideoElement,
    private demoCanvas: HTMLCanvasElement,
    vfxCanvas: HTMLCanvasElement,
    private worldCanvas: HTMLCanvasElement,
    mode: Mode,
  ) {
    this.vfx = new VfxEngine(vfxCanvas, (c, w, h) => this.drawSource(c, w, h));
    this.battle = new BattleEngine((e) => this.onBattle(e));
    this.chantEar = new ChantListener((t) => this.onHeard(t), (why) => this.patch({ chant: false, chantNote: why }));
    this.view = {
      status: 'idle', loading: '', error: null, mode, filter: 'ALL', sound: true, skeleton: mode === 'dojo', chant: false, chantNote: '', cpu: false, dummy: mode === 'training', training: mode === 'training' ? this.trainer.view() : null,
      track: 'off', fps: 0, conf: 0, sign: '', signId: '', coach: null, hands: 0, coords: '', combo: 0, overdrive: false, score: 0,
      seals: [noSeals(), noSeals()], charge: [0, 0],
      battle: { phase: 'ready', hp: [100, 100], energy: [60, 60], buff: [false, false], guard: [false, false], burn: [false, false], chill: [false, false], timer: 99, winner: null, balance: 0 },
      banner: null, pack: loadPack(), capture: { active: false, count: 0, target: SAMPLE_TARGET, hands: 0 },
      offer: null, panel: null, scan: { active: false, level: 0, best: 0 }, quest: null, noWorld: false, leanWalk: true,
    };
    // The world is a big download, so it starts while the player reads the first screen.
    if (mode === 'quest') import('../realm/realm').catch(() => {});
    this.rebuild();
  }

  /* ------------------------------ React store ------------------------------ */

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getView = () => this.view;
  private patch(p: Partial<View>) {
    if (this.disposed) return;
    this.view = { ...this.view, ...p };
    this.listeners.forEach((f) => f());
  }
  private after(ms: number, fn: () => void) {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      if (!this.disposed) fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  /* ------------------------------ Lifecycle ------------------------------ */

  async startCamera() {
    this.audio.unlock();
    this.patch({ status: 'loading', error: null, loading: 'Waiting for camera permission' });
    try {
      this.stream = await openCamera();
      if (this.disposed) return this.stopStream();
      this.video.srcObject = this.stream;
      await this.video.play();
    } catch (e) {
      this.stopStream();
      return this.patch({ status: 'idle', error: typeof e === 'string' ? (e as CameraError) : 'unknown' });
    }
    try {
      await this.tracker.load(this.players(), (loading) => this.patch({ loading }));
    } catch (e) {
      console.error(e);
      this.stopStream();
      return this.patch({ status: 'idle', error: 'model' });
    }
    if (this.view.mode === 'quest') {
      this.patch({ loading: 'Building the world' });
      await this.loadRealm();
    }
    if (this.disposed) return this.tracker.close();
    this.video.dataset.on = '';
    this.patch({ status: 'live' });
    if (this.view.mode === 'versus' && this.view.cpu) void this.loadStage();
    this.begin();
  }

  async startDemo() {
    this.audio.unlock();
    this.patch({ status: 'loading', error: null, loading: 'Setting the stage' });
    await (this.view.mode === 'quest' ? this.loadRealm() : this.loadStage());
    if (this.disposed) return;
    this.demo.hands = [newDemoHand(-1, 0.62, 0.62, false), newDemoHand(-2, 1.16, 0.62, true)];
    this.patch({ status: 'demo', cpu: this.view.mode === 'versus' ? true : this.view.cpu });
    this.begin();
  }

  private async loadStage() {
    if (this.stage) return;
    const { DemoStage } = await import('../heroes/DemoStage');
    if (!this.disposed && !this.stage) this.stage = new DemoStage(this.demoCanvas);
  }

  private async loadRealm() {
    if (this.realm || this.realmLoading) return;
    this.realmLoading = true;
    try {
      const { Realm } = await import('../realm/realm');
      const realm = await Realm.create(this.worldCanvas, this.audio, (e) => this.onRealm(e), storage());
      if (this.disposed) return realm.dispose();
      this.realm = realm;
      this.patch({ quest: realm.questView(), noWorld: false });
    } catch (e) {
      console.error(e);
      this.patch({ noWorld: true });
    } finally {
      this.realmLoading = false;
    }
  }

  private begin() {
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.tick(now);
    };
    this.raf = requestAnimationFrame(loop);
    if (this.view.mode === 'versus') this.rematch();
  }

  private stopStream() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.timers.forEach(clearTimeout);
    this.stopStream();
    this.tracker.close();
    this.chantEar.stop();
    this.realm?.dispose();
    this.audio.dispose();
  }

  /** Test hook: advances the whole page by one frame without waiting for real time. */
  stepFrame(ms: number) {
    cancelAnimationFrame(this.raf);
    this.tick(this.last + ms);
  }

  /* ------------------------------ Settings ------------------------------ */

  private players(): 1 | 2 {
    return this.view.mode === 'versus' && !this.view.cpu ? 2 : 1;
  }
  setMode(mode: Mode) {
    if (mode === this.view.mode) return;
    this.resetRound();
    const training = mode === 'training';
    this.patch({ filter: training ? 'ALL' : this.view.filter, training: training ? this.trainer.view() : null, dummy: training || (mode === 'solo' && this.view.dummy) });
    this.rebuild();
    this.patch({ mode, cpu: mode === 'versus' && this.view.status === 'demo' ? true : this.view.cpu, skeleton: mode === 'dojo' || this.view.skeleton, banner: null });
    void this.tracker.setPlayers(this.players());
    if (mode === 'versus' && this.running) this.rematch();
    if (mode === 'versus' && this.view.cpu) void this.loadStage();
    if (mode === 'quest') {
      this.realm?.menu();
      if (this.running) void this.loadRealm();
    } else if (this.view.status === 'demo') void this.loadStage();
  }
  setCpu(cpu: boolean) {
    // Demo mode has one mouse, so the right side always belongs to the computer.
    this.patch({ cpu: cpu || this.view.status === 'demo' });
    void this.tracker.setPlayers(this.players());
    if (this.view.cpu) void this.loadStage();
    if (this.running) this.rematch();
  }
  setFilter(filter: SchoolFilter) {
    this.audio.tick();
    this.patch({ filter });
    this.rebuild();
  }
  toggleSound() {
    this.audio.unlock();
    this.patch({ sound: !this.view.sound });
    this.audio.setEnabled(this.view.sound);
  }
  toggleDummy() {
    this.audio.tick();
    this.patch({ dummy: !this.view.dummy });
    this.thrown = [];
    this.blows = [];
  }

  /* ------------------------------ Training ------------------------------ */

  startLesson(index: number) {
    this.trainer.start(index);
    this.freshLesson();
  }
  /** Practises one sign or combo, from the guide. */
  practise(id: string) {
    if (this.view.mode !== 'training') this.setMode('training');
    this.trainer.practise(id);
    this.freshLesson();
  }
  nextLesson() {
    this.trainer.next();
    this.freshLesson();
  }
  skipGoal() {
    this.trainer.skip();
    this.freshLesson();
  }
  private freshLesson() {
    this.audio.tick();
    this.readers[0].combos.clear();
    this.patch({ training: this.trainer.view() });
  }
  private trained(e: TrainEvent) {
    if (!e || this.view.mode !== 'training') return;
    this.patch({ training: this.trainer.view() });
    if (e === 'goal') {
      this.audio.seal(3);
      this.banner({ kind: 'info', text: 'GOT IT', color: '#C6FF00' }, 900);
    } else if (e === 'lesson') {
      this.after(700, () => {
        this.audio.combo();
        this.banner({ kind: 'combo', text: 'LESSON DONE', sub: this.trainer.view().lesson.name.toUpperCase(), color: '#C6FF00' }, 2000);
      });
    }
  }

  toggleSkeleton() {
    this.patch({ skeleton: !this.view.skeleton });
  }
  toggleChant() {
    if (this.view.chant) {
      this.chantEar.stop();
      return this.patch({ chant: false, chantNote: '' });
    }
    this.patch({ chant: true, chantNote: '' });
    this.chantEar.start();
  }
  setTrack(track: TrackId) {
    this.audio.play(track);
    this.patch({ track: this.audio.currentTrack });
  }
  async uploadTrack(file: File) {
    await this.audio.loadClip(file);
    this.patch({ track: 'upload' });
  }
  get running() {
    return this.view.status === 'live' || this.view.status === 'demo';
  }

  /** Rebuilds the sign table after a filter or Dojo change. */
  private rebuild() {
    const { pack, filter } = this.view;
    const all = [...POWERS, ...pack.powers];
    this.powers = new Map(all.map((p) => [p.id, p]));
    const open = filter === 'ALL' || filter === 'ULTIMATES';
    this.allowed = new Set(all.filter((p) => open || p.school === filter).map((p) => p.id));
    this.knn.load(pack.signs.filter((s) => this.powers.has(s.powerId)));
    const combos = [...COMBOS, ...pack.combos].filter((c) => c.sequence.every((id) => this.allowed.has(id)));
    this.readers.forEach((r) => r.combos.setCombos(combos));
  }

  private resetRound() {
    this.vfx.clear();
    this.live = [null, null];
    this.thrown = [];
    this.blows = [];
    this.readers.forEach((r) => r.reset());
    this.audio.chargeStop();
    this.demo.queue = [];
    this.demo.left = 0;
    this.dropSpell();
    this.stroke = null;
    this.pinch.reset();
    this.aimGlide.reset();
    this.steady.reset();
    this.pointed = null;
    this.realm?.draw(null);
  }
  rematch() {
    this.resetRound();
    this.cpuBrain.reset();
    this.battle.start();
    this.patch({ offer: null, panel: null });
    this.banner({ kind: 'fight', text: 'READY', sub: this.view.cpu ? 'P1 VS CPU' : 'P1 VS P2', color: '#ffffff' }, 1700);
  }

  /* ------------------------------ Main loop ------------------------------ */

  private tick(now: number) {
    const dt = Math.min(0.1, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    const { mode, status } = this.view;
    const rect = this.root.getBoundingClientRect();
    const aspect = status === 'live' ? this.video.videoWidth / this.video.videoHeight || 16 / 9 : 16 / 9;
    this.vfx.resize(rect.width, rect.height, aspect);

    if (status === 'live') {
      if (this.tracker.update(this.video, now)) {
        this.hands = this.tracker.hands;
        if (mode === 'quest') this.steady.read(this.hands, now);
        this.faces = this.tracker.faces;
        this.record(now);
        this.measureRoom();
      }
    } else {
      this.moveDemo(dt);
      if (mode === 'quest') this.faces = [];
      else {
        // Phones crop the sides away, so the fighter stands relative to what is visible.
        const at = mode === 'versus' ? this.vfx.unpx({ x: this.vfx.w * 0.2, y: 0 }).x / (16 / 9) : 0.5;
        this.stage?.render(now / 1000, at, this.live[0]?.power.school ?? null);
        this.faces = this.stage ? [this.stage.face(at)] : [];
      }
    }
    if (this.stage && mode === 'versus' && this.view.cpu) this.stage.renderRival(now / 1000, this.live[1]?.power.school ?? null);

    this.trackMotion(dt);
    this.updateGauge(dt);
    this.updateSides(now);
    if (mode === 'versus') this.updateBattle(dt);
    else if (mode === 'quest') this.updateRealm(dt, now);
    else if (this.view.dummy) this.updateDummy(dt);

    this.scene = this.buildScene(now);
    this.vfx.frame(dt, this.scene);
    const o = this.vfx.offset;
    this.root.style.transform = o.x || o.y ? `translate(${o.x}px, ${o.y}px) rotate(${o.r}deg) scale(1.015)` : '';
    document.documentElement.style.setProperty('--beat', this.audio.beat().toFixed(3));

    this.measureFps(now);
    if (now - this.lastPublish > 100) {
      this.lastPublish = now;
      this.publish(now);
    }
  }

  private measureFps(now: number) {
    this.frames.push(now);
    while (this.frames.length && now - this.frames[0] > 1000) this.frames.shift();
    // Three slow seconds in a row lower the canvas resolution one step.
    if (this.frames.length < 38 && document.visibilityState === 'visible') this.lowFps++;
    else this.lowFps = 0;
    if (this.lowFps > 110) {
      if (this.view.mode === 'quest' && this.realm?.view.lower()) this.lowFps = 0;
      else {
        this.vfx.setQuality(0.66);
        this.lowFps = -1e9;
      }
    }
  }

  private publish(now: number) {
    if (this.view.mode === 'training') this.trainer.follow(this.readers[0].combos.state(now).chain);
    const b = this.battle;
    const m = this.readers[0].charge.match;
    const h = this.hands[0];
    const c = h && palmCenter(h);
    this.patch({
      fps: this.frames.length,
      conf: m ? Math.round(m.conf * 100) : 0,
      sign: m ? (this.powers.get(m.powerId)?.name ?? '') : '',
      signId: m?.powerId ?? '',
      coach: this.coach(now),
      hands: this.hands.length,
      coords: c ? `${c.x.toFixed(2)}, ${c.y.toFixed(2)}` : '',
      combo: this.drives[0].combo(now),
      overdrive: this.drives.some((d) => d.active(now)),
      seals: [this.readers[0].combos.state(now), this.readers[1].combos.state(now)],
      charge: [this.readers[0].charge.fired ? 0 : this.readers[0].charge.progress, this.readers[1].charge.fired ? 0 : this.readers[1].charge.progress],
      battle: {
        phase: b.phase, hp: [b.fighters[0].hp, b.fighters[1].hp], energy: [b.fighters[0].energy, b.fighters[1].energy],
        buff: [b.fighters[0].buff, b.fighters[1].buff],
        guard: [b.fighters[0].guard > 0, b.fighters[1].guard > 0], burn: [b.fighters[0].burn > 0, b.fighters[1].burn > 0], chill: [b.fighters[0].chill > 0, b.fighters[1].chill > 0],
        timer: Math.ceil(b.timer), winner: b.winner, balance: b.clash?.balance ?? 0,
      },
      capture: { ...this.view.capture, hands: this.hands.length },
      scan: { ...this.view.scan, active: this.scan.t > 0, level: Math.round(this.scan.level) },
      training: this.view.mode === 'training' ? this.trainer.view() : null,
      quest: this.realm?.questView() ?? null,
    });
    this.audio.setOverdrive(this.view.overdrive);
  }

  /** Order in which new players are shown the signs: easiest first. */
  private static readonly FIRST_SIGNS = ['cranes', 'needle', 'inkbreak', 'pistol', 'guard', 'spire', 'kites', 'rivets', 'stag', 'lantern', 'furnace', 'river', 'eclipse', 'bell', 'koi', 'hammer'];
  private learned = new Set<string>();
  private quietSince = 0;

  private coach(now: number): Coach | null {
    if (this.view.status !== 'live' || this.view.mode === 'gauge' || this.view.capture.active) return null;
    if (this.view.mode === 'quest' && (this.view.quest?.phase !== 'playing' || this.pinching)) return null;
    const ch = this.readers[0].charge;
    const target = this.view.mode === 'training' ? this.trainer.target : null;
    if (target && ch.sign !== target) {
      if (this.live[0] && now - this.live[0].at < 900) return null;
      const fix = coachSign(this.handsOf(0), this.allowed, target);
      return fix ? { ...fix, state: 'fix' } : { powerId: target, state: 'try', tip: this.powers.get(target)!.sign };
    }
    if (ch.sign) {
      this.quietSince = now;
      return ch.fired ? null : { powerId: ch.sign, state: 'hold', tip: 'Hold it' };
    }
    // Leave room to breathe after a cast and while the hand moves between signs.
    if (now - this.quietSince < 900 || this.live[0]) return null;
    // In the quest a hand spends most of its time walking and aiming. Those who know a few signs are left alone.
    if (this.view.mode === 'quest' && this.learned.size > 1) return null;
    const near = coachSign(this.handsOf(0), this.allowed);
    if (near) return { ...near, state: 'fix' };
    if (now - this.quietSince < 2500) return null;
    const next = CastSession.FIRST_SIGNS.find((id) => !this.learned.has(id) && this.allowed.has(id));
    return next ? { powerId: next, state: 'try', tip: this.powers.get(next)!.sign } : null;
  }

  /* ------------------------------ Players ------------------------------ */

  /** Splits hands and faces between the players by the wrist's side of the frame. */
  private handsOf(side: Side): Hand[] {
    if (this.view.mode !== 'versus' || this.view.cpu) return side === 0 ? this.hands : [];
    const mid = this.midline();
    return this.hands.filter((h) => (side === 0 ? h.pts[0].x < mid : h.pts[0].x >= mid));
  }
  private faceOf(side: Side): Face | null {
    if (this.view.mode !== 'versus' || this.view.cpu) return side === 0 ? (this.faces[0] ?? null) : null;
    const mid = this.midline();
    return this.faces.find((f) => (side === 0 ? f.center.x < mid : f.center.x >= mid)) ?? null;
  }
  private midline() {
    return this.vfx.unpx({ x: this.vfx.w / 2, y: 0 }).x;
  }

  private updateSides(now: number) {
    const scanning = this.scan.t > 0;
    const sides: Side[] = this.view.mode === 'versus' && !this.view.cpu ? [0, 1] : [0];
    for (const side of sides) {
      const reader = this.readers[side];
      const ch = reader.charge;
      const hands = this.handsOf(side);
      // While recording a new sign, casting would only get in the way. Before the bell, a hold must not be
      // used up, so that a sign held through the countdown goes off when the fight starts.
      const quest = this.view.mode === 'quest';
      const quiet = scanning || (quest && (this.pinching || !this.stageOn)) || this.view.capture.active || (this.view.mode === 'versus' && (this.battle.phase === 'ready' || this.battle.phase === 'intro'));
      const { cast, changed, fire } = reader.read(hands, now, {
        allowed: this.allowed, knn: this.knn, face: this.faceOf(side), quiet,
        hint: this.view.mode === 'training' && side === 0 ? this.trainer.target : null, chargeMs: (id) => (quest ? Math.min(QUEST_HOLD, this.powers.get(id)?.chargeMs ?? 350) : (this.powers.get(id)?.chargeMs ?? 350)),
      });
      if (changed) {
        this.audio.chargeStop();
        if (ch.sign && !quest && this.mayCast(side)) this.audio.chargeStart((this.powers.get(ch.sign)?.chargeMs ?? 350) / 1000);
      }
      if (quest) this.followSpell();
      else this.followLive(side);
      if (cast) this.lockSign(side, cast, now);
      if (fire) this.releaseWave(side, now);
    }
    const cpu = this.live[1];
    if (cpu && this.view.cpu) cpu.effect.held = now - cpu.at < 900;
  }

  /** Keeps a live effect attached to the hand while its sign is held. */
  private followLive(side: Side) {
    const l = this.live[side];
    if (!l) return;
    const ch = this.readers[side].charge;
    const same = ch.sign === l.powerId;
    if (same && ch.match) l.ids = ch.match.handIds;
    if (!isCombo(l.power)) l.effect.held = same;
    if (l.effect.dead) this.live[side] = null;
  }

  private mayCast(side: Side) {
    return this.view.mode !== 'versus' || (this.battle.phase === 'fight' && side in this.battle.fighters);
  }

  /** A hold completed: lock the seal, then cast the technique or the ultimate it completes. */
  private lockSign(side: Side, id: string, now: number) {
    const power = this.powers.get(id);
    if (!power) return;
    this.learned.add(id);
    const versus = this.view.mode === 'versus';
    if (versus) {
      if (this.battle.phase !== 'fight') return;
    }
    const ids = this.readers[side].charge.match?.handIds ?? [];
    const ultimate = this.readers[side].combos.push(id, now);
    if (side === 0) this.trained(this.trainer.onSeal(id));
    if (this.view.mode === 'quest') {
      this.audio.seal(this.readers[side].combos.state(now).chain.length || 3);
      return this.castInRealm(ultimate ?? power, id, ids, now);
    }
    if (ultimate) return this.castAs(side, ultimate, id, ids, now);
    this.audio.seal(this.readers[side].combos.state(now).chain.length);
    // The seal still counts without the energy to cast it, so a chain survives an empty bar.
    if (versus && !this.battle.canCast(side, power)) return this.refuse(side);
    if (id === 'river') return this.startWave(side, power, ids, now);
    this.castAs(side, power, id, ids, now);
  }

  private refuse(side: Side) {
    this.audio.denied();
    this.banner({ kind: 'info', text: 'LOW ENERGY', sub: side === 0 ? 'P1' : 'P2', color: '#FF9100' }, 700);
  }

  private anchorOf(side: Side, live: Pick<Live, 'ids'>): () => Anchor {
    let last: Anchor | null = null;
    return () => {
      if (side === 1 && this.view.cpu) return this.rivalAnchor();
      const mine = this.hands.filter((h) => live.ids.includes(h.id));
      if (mine.length || !last) {
        const x = this.view.mode === 'versus' ? (side === 0 ? 0.25 : 0.75) : 0.5;
        last = this.vfx.anchorFor(mine, this.faceOf(side), { x: this.vfx.w * x, y: this.vfx.h * 0.55 });
      }
      return last!;
    };
  }
  private rivalAnchor(): Anchor {
    const { w, h } = this.vfx;
    const a = this.vfx.anchorFor([], null, { x: w * 0.7, y: h * 0.56 });
    a.body = { x: w * 0.81, top: h * 0.2, head: h * 0.3, hasFace: false };
    return a;
  }

  private startWave(side: Side, power: Power, ids: number[], now: number) {
    this.readers[side].startWave(now, this.hands.filter((h) => ids.includes(h.id)));
    const live = { ids } as Live;
    const o = { anchor: this.anchorOf(side, live), palette: power.palette, size: 1, dir: this.dirOf(side, ids), owner: side };
    const effect = this.vfx.spawn('charge', o, new KiCharge(o));
    this.live[side] = Object.assign(live, { effect, powerId: power.id, at: now, power, shot: false, boosted: false });
    this.audio.chargeStart(1.8);
  }

  private releaseWave(side: Side, now: number) {
    if (this.view.mode === 'quest') {
      this.waveUntil = now + 1900;
      return this.dropSpell();
    }
    const power = this.powers.get('river');
    if (power) this.castAs(side, power, 'river', this.live[side]?.ids ?? [], now);
  }

  private dirOf(side: Side, ids: number[], signId = ''): 1 | -1 {
    if (this.view.mode === 'versus') return side === 0 ? 1 : -1;
    if (this.view.dummy) return 1;
    const mine = this.hands.filter((h) => ids.includes(h.id));
    // A punch goes the way the fist points.
    if (signId === 'pistol' && mine.length) return mine[0].pts[9].x >= mine[0].pts[0].x ? 1 : -1;
    const x = this.vfx.anchorFor(mine, null).x;
    return x <= this.vfx.w / 2 ? 1 : -1;
  }

  /** Spawns the effect and settles score, combo, sound, lettering and battle for one cast. */
  private castAs(side: Side, power: Power | Combo, signId: string, ids: number[], now: number) {
    const versus = this.view.mode === 'versus';
    const boosted = this.takeChant(power.chants, now);
    const ultimate = isCombo(power);
    const attack = this.attackOf(power, boosted);
    if (versus && !this.battle.cast(side, attack)) return this.refuse(side);
    if (!versus && this.view.dummy) this.throwAt(attack);
    if (side === 0 && ultimate) this.trained(this.trainer.onUltimate(power.id));

    const live = { ids } as Live;
    const effect = this.vfx.spawn(power.vfx, {
      anchor: this.anchorOf(side, live), palette: power.palette, size: boosted ? 1.35 : 1, dir: this.dirOf(side, ids, signId), owner: side,
      skin: RUBBER.has(power.vfx) && this.view.status === 'live' && !(side === 1 && this.view.cpu) ? this.vfx.skinOf(this.hands.filter((h) => ids.includes(h.id))) : undefined,
    });
    this.live[side] = Object.assign(live, { effect, powerId: signId, at: now, power, shot: versus, boosted });
    this.audio.cast(power.vfx);
    const a = this.vfx.anchorFor(this.hands.filter((h) => ids.includes(h.id)), null);
    const textSide = versus ? (side === 0 ? -1 : 1) : a.x < this.vfx.w / 2 ? 1 : -1;
    this.vfx.title(power.kanji, power.name, power.palette, textSide, boosted);
    navigator.vibrate?.(ultimate ? [40, 30, 90] : 30);

    if (side === 0 || !this.view.cpu) {
      const over = this.drives[side].push(power.id, now);
      const gain = (power.power || 40) * 10 * (boosted ? RULES.chantBoost : 1) * (1 + this.drives[side].streak * 0.1);
      this.patch({ score: this.view.score + Math.round(gain) });
      if (ultimate) {
        this.banner({ kind: 'ultimate', text: power.name, sub: `ULTIMATE UNLEASHED // POWER ${power.power}`, color: power.palette.main }, 2200);
        this.after(power.vfx === 'nightfall' ? 1900 : 1200, () => this.offerPanel(power.name, power.palette.main, side));
      } else if (over) {
        this.audio.combo();
        this.banner({ kind: 'combo', text: 'COMBO x3', sub: 'OVERDRIVE', color: '#C6FF00' }, 1900);
      }
    }
  }

  private attackOf(p: Power | Combo, boosted: boolean): Attack {
    const c = isCombo(p);
    return {
      id: p.id, name: p.name, school: p.school, power: p.power, type: c ? 'ULTIMATE' : p.type, color: p.palette.main,
      vfx: p.vfx, palette: p.palette, hits: p.hits ?? 1, style: c ? p.style : undefined,
      ultimate: c, piercing: c && !!p.piercing, clashMultiplier: (c && p.clashMultiplier) || 1, boost: boosted ? RULES.chantBoost : 1,
    };
  }

  /** Dock click: performs the sign in demo mode, or previews the effect over the live camera. */
  trigger(id: string) {
    if (!this.running) return;
    this.audio.unlock();
    if (this.view.mode === 'quest' && !this.stageOn) return;
    const combo = [...COMBOS, ...this.view.pack.combos].find((c) => c.id === id);
    if (!combo) this.favourite = id;
    const moves = (x: string) => DEMO_MOVES[x];
    if (this.view.status === 'demo') {
      const quest = this.view.mode === 'quest';
      const ids = combo ? combo.sequence : [id];
      if (ids.every(moves)) {
        this.demo.queue = ids.flatMap((x, i) => {
          const steps = moves(x);
          // Inside a chain each seal is quick. The last one gets its full performance.
          const first = i === 0 ? 0.25 : 0;
          const reach = steps[0].raise || steps[0].hands === 2 ? 0.55 : 0;
          return i < ids.length - 1 ? [{ ...steps[0], seconds: 0.85 + first + reach }] : steps.map((s) => (quest && x !== 'river' && x !== 'hammer' ? { ...s, seconds: Math.min(s.seconds, 1.2) } : s));
        });
        this.demo.left = 0;
        return;
      }
    }
    const power = combo ?? this.powers.get(id);
    if (!power) return;
    if (this.view.mode === 'quest') {
      this.castInRealm(power, `preview:${id}`, [], this.last);
      this.after(isCombo(power) ? 50 : 700, () => this.dropSpell());
      return;
    }
    if (this.view.mode === 'versus' && (this.battle.phase !== 'fight' || !this.battle.canCast(0, power))) return this.refuse(0);
    this.castAs(0, power, `preview:${id}`, this.handsOf(0).map((h) => h.id), this.last);
  }

  /* ------------------------------ Chant ------------------------------ */

  private onHeard(text: string) {
    const now = this.last;
    this.heard = { text, at: now };
    for (const side of [0, 1] as Side[]) {
      const l = this.live[side];
      // Speech arrives late, so a chant also upgrades a cast from the last moments.
      if (l && !l.boosted && !this.readers[side].charging && now - l.at < 2200 && !(side === 1 && this.view.cpu) && matchesChant(text, l.power.chants)) {
        this.heard = null;
        l.boosted = true;
        l.effect.o.size = 1.35;
        this.vfx.title(l.power.kanji, l.power.name, l.power.palette, side === 0 ? 1 : -1, true);
        this.vfx.shake(24);
        this.audio.combo();
        for (const s of this.battle.shots) if (s.from === side) s.boost *= RULES.chantBoost;
        this.patch({ score: this.view.score + l.power.power * 5 });
      }
    }
  }
  private takeChant(chants: string[], now: number) {
    if (!this.heard || now - this.heard.at > 3000 || !matchesChant(this.heard.text, chants)) return false;
    this.heard = null;
    return true;
  }

  /* ------------------------------ Versus ------------------------------ */

  /** Sends a technique at the dummy. The effect of an ultimate is its own flight, so only blows are planned. */
  private throwAt(a: Attack) {
    if (a.type === 'GUARD') return;
    if (a.power === 0) {
      this.charged = true;
      return;
    }
    if (this.charged) a = { ...a, boost: a.boost * 1.4 };
    this.charged = false;
    const travel = a.style === 'SWIFT' ? 0.3 : a.style === 'TRAP' ? 1.9 : a.ultimate ? 1.25 : TRAVEL * 0.62;
    if (!a.ultimate) this.thrown.push({ ...a, from: 0, age: 0, travel });
    const damage = (a.power * 0.3 * a.boost * (a.style === 'TRAP' ? 1.25 : 1)) / a.hits;
    const gap = a.ultimate ? Math.min(0.34, 1.4 / a.hits) : 0.13;
    for (let i = 0; i < a.hits; i++) this.blows.push({ at: travel + i * gap, damage, big: a.ultimate && i === a.hits - 1, attack: a });
  }
  private chest() {
    const b = this.vfx.dummyBox(DUMMY_X);
    return { x: b.x, y: b.chest };
  }
  private updateDummy(dt: number) {
    const v = this.vfx;
    const box = v.dummyBox(DUMMY_X);
    for (const s of this.thrown) s.age += dt;
    this.thrown = this.thrown.filter((s) => s.age < s.travel);
    const due: typeof this.blows = [];
    this.blows = this.blows.filter((b) => {
      b.at -= dt;
      if (b.at > 0) return true;
      due.push(b);
      return false;
    });
    for (const b of due) {
      const { damage, broke } = this.moku.hit({ damage: b.damage, dir: 1, big: b.big, style: b.attack.style });
      if (!damage) continue;
      const p = { x: box.x + rand(-0.1, 0.1) * box.H, y: box.chest + rand(-0.12, 0.12) * box.H };
      v.shake(b.big ? 40 : 18);
      if (b.big) v.hitstop(0.07);
      v.pulse(p.x, p.y, b.attack.color, b.big ? 4 : 2);
      v.fx.explode(p.x, p.y, b.big ? 40 : 18, v.h * 1.1, [b.attack.color, '#ffffff', '#E9BE62'], 'streak', v.h * 0.014, 0.6);
      v.fx.explode(p.x, p.y, b.big ? 20 : 8, v.h * 0.6, ['#E9BE62', '#B07B2C', '#FFE3A1'], 'shard', v.h * 0.018, 0.9);
      v.damage(p.x, p.y - v.h * 0.05, damage, b.attack.color, b.big);
      this.audio.straw(b.big ? 1.4 : 0.8);
      this.trained(this.trainer.onDamage(damage));
      if (broke) {
        this.blows = [];
        this.audio.collapse();
        v.shake(50);
        v.fx.explode(box.x, box.chest, 60, v.h * 1.3, ['#E9BE62', '#B07B2C', '#FFE3A1', '#C8324B'], 'shard', v.h * 0.024, 1.4);
      }
    }
    const burnt = this.moku.update(dt);
    if (burnt) v.damage(box.x + rand(-0.15, 0.15) * box.H, box.chest, burnt, '#FF6A1A');
  }

  private updateBattle(dt: number) {
    const holding: [boolean, boolean] = [!!this.readers[0].charge.sign, this.view.cpu ? false : !!this.readers[1].charge.sign];
    this.battle.update(dt, holding);
    this.rivalHurt = Math.max(0, this.rivalHurt - dt * 2.5);
    if (this.view.cpu) this.cpuBrain.update(dt, this.battle, () => this.cpuAttack(), () => this.battle.tap(1));
  }

  private cpuAttack() {
    const pool: (Power | Combo)[] = Math.random() < 0.14 ? COMBOS.filter((c) => !c.secret) : POWERS.filter((p) => p.power > 0 || Math.random() < 0.3);
    const options = pool.filter((p) => this.battle.fighters[1].energy >= energyCost(p));
    if (options.length) this.castAs(1, pick(options), 'cpu', [], this.last);
  }

  tapClash(side: Side) {
    if (this.battle.phase !== 'clash' || (side === 1 && this.view.cpu)) return;
    this.battle.tap(side);
    this.audio.tick();
    this.vfx.shake(8);
  }

  /** Where a fighter is struck: the face when it is visible, otherwise the middle of their half. */
  private targetOf(side: Side) {
    if (side === 1 && this.view.cpu) return { x: this.vfx.w * 0.8, y: this.vfx.h * 0.42 };
    const f = this.faceOf(side);
    return f ? this.vfx.px(f.center) : { x: this.vfx.w * (side === 0 ? 0.24 : 0.76), y: this.vfx.h * 0.45 };
  }
  private originOf(side: Side) {
    const l = this.live[side];
    if (l) {
      const a = l.effect.o.anchor();
      return { x: a.x, y: a.y };
    }
    return this.targetOf(side);
  }

  private onBattle(e: BattleEvent) {
    const v = this.vfx;
    if (e.type === 'fight') {
      this.audio.combo();
      return this.banner({ kind: 'fight', text: 'FIGHT', color: '#FFD600' }, 900);
    }
    if (e.type === 'burn' || e.type === 'heal') {
      const p = this.targetOf(e.to);
      if (e.type === 'burn') v.damage(p.x + rand(-1, 1) * v.h * 0.06, p.y, e.damage, '#FF6A1A');
      else v.damage(p.x, p.y - v.h * 0.1, -e.amount, '#C6FF00');
      return;
    }
    if (e.type === 'hit' && (e.blocked || !e.last)) {
      const p = this.targetOf(e.to);
      const at = { x: p.x + rand(-1, 1) * v.h * 0.07, y: p.y + rand(-1, 1) * v.h * 0.07 };
      v.shake(e.blocked ? 12 : 22);
      v.pulse(at.x, at.y, e.blocked ? '#FFC83D' : e.attack.color, 2);
      v.fx.explode(at.x, at.y, 20, v.h * 1.2, [e.blocked ? '#FFC83D' : e.attack.color, '#ffffff'], 'streak', v.h * 0.014, 0.6);
      v.damage(at.x, at.y - v.h * 0.05, e.damage, e.to === 0 ? P2 : P1);
      if (e.to === 1) this.rivalHurt = Math.max(this.rivalHurt, 0.6);
      if (e.blocked) {
        this.audio.clang();
        if (e.last) this.banner({ kind: 'info', text: 'BLOCKED', sub: this.nameOf(e.to), color: '#FFC83D' }, 700);
      } else this.audio.hit(0.6);
      return;
    }
    if (e.type === 'hit' || e.type === 'clash-end') {
      const to: Side = e.type === 'hit' ? e.to : e.winner === 0 ? 1 : 0;
      const p = this.targetOf(to);
      const big = e.type === 'clash-end' || e.attack.ultimate;
      v.hitstop(big ? 0.12 : 0.05);
      v.impact(big ? 'invert' : 'mono', big ? 0.09 : 0.05);
      v.impact('chroma', big ? 0.3 : 0.14);
      v.shake(big ? 58 : 30);
      v.pulse(p.x, p.y, e.attack.color, big ? 6 : 3);
      v.fx.explode(p.x, p.y, big ? 80 : 42, v.h * (big ? 2.2 : 1.5), [e.attack.color, '#ffffff', '#0A0A0C'], 'streak', v.h * 0.018, 0.8);
      v.fx.explode(p.x, p.y, 14, v.h * 0.8, ['#ffffff', e.attack.color], 'shard', v.h * 0.03, 0.8);
      v.damage(p.x, p.y - v.h * 0.06, e.damage, to === 0 ? P2 : P1, big);
      if (to === 1) this.rivalHurt = 1;
      this.audio.hit(big ? 1.6 : 1);
      if (e.type === 'clash-end') {
        this.banner({ kind: 'clash', text: `${this.nameOf(e.winner)} BREAKS THROUGH`, color: e.winner === 0 ? P1 : P2 }, 1300);
        if (this.battle.phase !== 'ko') this.after(120, () => this.offerPanel(e.attack.name, e.attack.color, e.winner, 'CLASH WINNER'));
      }
    } else if (e.type === 'negate') {
      this.banner({ kind: 'info', text: 'THE DOMAIN SWALLOWS IT', sub: e.attack.name.toUpperCase(), color: '#A855F7' }, 1000);
    } else if (e.type === 'clash-start') {
      this.audio.clash();
      v.impact('invert', 0.1);
      v.impact('chroma', 0.25);
      v.shake(50);
      v.hitstop(0.08);
      this.banner({ kind: 'clash', text: e.ultimate ? 'ULTIMATE CLASH!' : 'CLASH!', sub: this.view.cpu ? 'MASH A OR HOLD YOUR SIGN' : 'P1 MASH A // P2 MASH L', color: '#FFD600' }, 1500);
    } else if (e.type === 'ko') {
      this.audio.ko();
      v.slowmo(1.6);
      v.shatter(e.winner === 0 ? P1 : P2);
      this.banner({ kind: 'ko', text: 'K.O.', color: e.winner === 0 ? P1 : P2 }, 2200);
      const l = this.live[e.winner];
      this.after(260, () => this.offerPanel(l?.power.name ?? 'Final Blow', l?.power.palette.main ?? P1, e.winner, 'K.O. WINNER'));
    } else if (e.type === 'timeup') {
      this.audio.hit(1.4);
      this.banner({ kind: 'ko', text: 'TIME UP', color: '#ffffff' }, 2000);
    }
  }
  private nameOf(side: Side) {
    return side === 0 ? 'P1' : this.view.cpu ? 'CPU' : 'P2';
  }

  /* ------------------------------ Demo hands ------------------------------ */

  /* ------------------------------ Quest ------------------------------ */

  private get stageOn() {
    return this.realm?.quest.phase === 'playing';
  }
  /** Both hands steer the wave until it has burned out. */
  private waveUntil = 0;
  /** A cut is being drawn, by hand or by mouse. */
  private pinching = false;

  startStage(stage: StageId) {
    if (!this.realm) return;
    this.resetRound();
    this.audio.unlock();
    this.realm.start(stage);
    this.lean.forget();
    this.stick = { x: 0, y: 0 };
    this.patch({ score: 0, offer: null, quest: this.realm.questView() });
    if (this.view.track === 'off' || this.view.track === 'giant' || this.view.track === 'sakuga') this.setTrack(stage === 'giant' ? 'giant' : 'sakuga');
  }
  leaveStage() {
    this.resetRound();
    this.realm?.menu();
    this.setTrack('off');
    this.patch({ quest: this.realm?.questView() ?? null });
  }
  rebuildStage() {
    if (this.realm?.quest.stage === 'playground') this.realm.rebuild();
  }

  private updateRealm(dt: number, now: number) {
    const r = this.realm;
    if (!r) return;
    const { w, h } = this.vfx;
    const screen = w / h;
    const live = this.view.status === 'live';
    r.view.resize(this.root.clientWidth, this.root.clientHeight);
    const face = this.faces[0] ?? null;
    if (live) {
      this.reach.update(dt, face, this.video.videoWidth / this.video.videoHeight || 16 / 9, screen, this.pinching || !!this.spell);
      this.lean.update(dt, face);
    }

    // Everything below is in shares of the screen.
    const hands = live ? this.steady.show(now) : this.hands;
    const spot = (d: Dot): Dot => {
      if (live) return this.reach.onScreen(d, screen);
      const p = this.vfx.px(d);
      return { x: p.x / w, y: p.y / h };
    };
    const ids = this.readers[0].charge.match?.handIds ?? [];
    const pair = this.spell?.sign === 'river' || now < this.waveUntil ? hands.slice(0, 2) : hands.filter((q) => ids.includes(q.id));
    if (pair.length === 1) this.lead.keep(pair[0].id);
    const first = this.lead.pick(hands, now);
    const both = pair.length > 1;
    const leads = both ? pair : first ? [first] : [];
    const middle = (hs: Hand[]) => {
      const c = hs.map((x) => spot(palmCenter(x)));
      return { x: c.reduce((n, q) => n + q.x, 0) / c.length, y: c.reduce((n, q) => n + q.y, 0) / c.length };
    };
    const at = leads.length ? this.aimGlide.follow(middle(leads), leads.map((x) => x.id).join('+'), dt) : null;
    if (!at) this.aimGlide.reset();

    // The gloves: joints on screen, all of one size however near the camera the hands are.
    const usual = hands.length ? hands.reduce((n, x) => n + palmSize(x), 0) / hands.length : 0;
    this.palmUsual = this.palmUsual && usual ? lerp(this.palmUsual, usual, 1 - Math.exp(-dt * 0.5)) : usual || this.palmUsual;
    const drop = live ? SIGHT : 0;
    this.worn = hands.map((x) => {
      const size = palmSize(x);
      const k = live ? (GLOVE_SIZE * clamp((size / this.palmUsual) ** 0.7, 0.75, 1.35)) / size : 1 / (this.vfx.unpx({ x: 0, y: h }).y - this.vfx.unpx({ x: 0, y: 0 }).y);
      const mine = palmCenter(x);
      // Two hands of one sign keep their distance to each other, in glove sizes.
      const from = both && pair.includes(x) ? pair.map(palmCenter).reduce((p, q, _, l) => ({ x: p.x + q.x / l.length, y: p.y + q.y / l.length, z: 0 }), { x: 0, y: 0, z: 0 }) : mine;
      const base = leads.includes(x) && at ? at : spot(from);
      return { id: x.id, hand: x, joints: x.pts.map((p) => ({ x: base.x + ((p.x - from.x) * k) / screen, y: base.y + drop + (p.y - from.y) * k, z: p.z * k })) };
    });
    const tips = (id: number): Dot => {
      const j = this.worn.find((g) => g.id === id)?.joints;
      return j ? { x: ((j[4].x + j[8].x) / 2) * screen, y: (j[4].y + j[8].y) / 2 } : { x: 0, y: 0 };
    };

    // The line starts and ends at the fingertips the player sees.
    const p = this.stageOn && !this.stroke ? this.pinch.update(hands, now, (x) => tips(x.id)) : null;
    this.pinching = !!this.stroke || !!p?.drawing;
    const glass = (d: Dot): Dot => ({ x: d.x / screen, y: d.y });
    const path = this.stroke ? this.stroke.map(spot) : p?.drawing ? p.path.map(glass) : null;
    if (path && this.stageOn) {
      this.dropSpell();
      r.draw([path[0], path[path.length - 1]]);
    } else if (r.drawing) r.draw(null);
    if (p?.cut) this.cutAlong(glass(p.cut[0]), glass(p.cut[1]));

    const pointer = spot(this.demo.pointer);
    const sight = live ? at : hands.length ? pointer : null;
    // Remember where the sign pointed while it was still whole.
    const ch = this.readers[0].charge;
    if (this.spell && sight && ch.sign === this.spell.sign && ch.clear) this.pointed = { at: sight, when: now };
    // Nearly every way to point is also a sign, so a hand that holds one turns the view too. It has to stay at the edge for a moment first.
    let turn = sight && !this.pinching && (live || this.pointerIn) ? edgeTurn(sight, !!this.spell) : { turn: 0, tilt: 0 };
    this.atEdge = turn.turn || turn.tilt ? this.atEdge + dt : 0;
    if (this.spell && this.atEdge < 0.3) turn = { turn: 0, tilt: 0 };
    const k = this.keys;
    const lean = live && this.view.leanWalk ? this.lean : REST;
    const steps: Steps = {
      forward: clamp(k.forward + this.stick.y + lean.forward, -1, 1), side: k.side,
      turn: clamp(k.turn + turn.turn + lean.side + this.stick.x * 0.8, -1, 1), tilt: turn.tilt, run: k.run,
    };
    this.turning = this.stageOn ? steps.turn : 0;
    r.update(dt, {
      hand: at && { x: at.x, y: at.y + drop }, sight, steps,
      gloves: this.stageOn ? this.worn.map((g) => ({ id: g.id, joints: g.joints, charge: ids.includes(g.id) ? (ch.fired ? 1 : ch.progress) : 0 })) : [],
    });
    this.showTally();
    r.render();
  }

  private steady = new SteadyHands();
  private lead = new Lead();
  private reach = new Reach();
  private lean = new Lean();
  private aimGlide = new Glide();
  private palmUsual = 0;
  private pointed: { at: Dot; when: number } | null = null;
  /** The gloves on this frame, joint by joint, 0 to 1 across the screen. */
  private worn: { id: number; hand: Hand; joints: Hand['pts'] }[] = [];
  private keys = { ...REST };
  private stick = { x: 0, y: 0 };
  private pointerIn = false;
  /** Seconds the aim has been at the edge of the screen. */
  private atEdge = 0;
  private turning = 0;

  /** Keyboard walking. */
  setKeys(steps: Steps) {
    this.keys = steps;
  }
  /** The walking stick on touch screens, -1 to 1 both ways. Up is forward, sideways turns. */
  setStick(x: number, y: number) {
    this.stick = { x, y };
  }
  /** Drags the view, by shares of the screen. One full width is a little under half a turn. */
  look(dx: number, dy: number) {
    if (this.stageOn && !this.stroke) this.realm?.me.look(-dx * 2.8, dy * 1.6);
  }
  /** With a camera the hands do the cutting, so the mouse is free to look around. */
  get mouseLooks() {
    return this.view.mode === 'quest' && this.stageOn && this.view.status === 'live';
  }
  jump() {
    this.realm?.jump();
  }
  /** A mouse that has left the picture must not keep turning the view. */
  setPointerIn(inside: boolean) {
    this.pointerIn = inside;
  }
  /** Takes how the player sits right now as the new middle. */
  recentre() {
    this.reach.forget();
    this.lean.forget();
    this.audio.seal(1);
  }
  setLeanWalk(on: boolean) {
    this.patch({ leanWalk: on });
    this.lean.forget();
  }

  /** The gloves in picture units, for the rings drawn around charging hands. */
  private gloves(): Hand[] {
    const { w, h } = this.vfx;
    return this.worn.map((g) => ({ ...g.hand, pts: g.joints.map((j) => ({ ...this.vfx.unpx({ x: j.x * w, y: j.y * h }), z: j.z })) }));
  }
  private cutAlong(a: Dot, b: Dot) {
    this.realm?.cut(a, b);
    this.readers[0].charge.reset();
    navigator.vibrate?.(30);
  }

  private castInRealm(power: Power | Combo, sign: string, ids: number[], now: number) {
    const r = this.realm;
    if (!r || !this.stageOn) return;
    const ultimate = isCombo(power);
    const boosted = this.takeChant(power.chants, now);
    const spell = r.cast({
      id: power.id, vfx: power.vfx, palette: power.palette, power: power.power, boost: boosted ? RULES.chantBoost : 1,
      ultimate, style: ultimate ? power.style : undefined, hits: power.hits ?? 1,
    });
    this.spell = { spell, sign };
    if (sign === 'river' && !ultimate) this.readers[0].startWave(now, this.hands.filter((h) => ids.includes(h.id)));
    this.vfx.title(power.kanji, power.name, power.palette, this.view.status === 'live' || r.aim.x < 0.5 ? 1 : -1, boosted, ultimate ? 1.3 : 0.7);
    this.drives[0].push(power.id, now);
    navigator.vibrate?.(ultimate ? [40, 30, 90] : 30);
  }
  /** Lets go of what the hand holds when its sign ends. */
  private followSpell() {
    const s = this.spell;
    if (!s) return;
    if (s.spell.dead) this.spell = null;
    else if (s.sign !== 'river' && !s.sign.startsWith('preview:') && this.readers[0].charge.sign !== s.sign) this.dropSpell();
  }
  private dropSpell() {
    const p = this.pointed;
    if (this.spell && p && this.view.status === 'live' && this.last - p.when < 400) this.realm?.settle(p.at);
    this.pointed = null;
    this.spell?.spell.release();
    this.spell = null;
  }

  private onRealm(e: RealmEvent) {
    const v = this.vfx;
    if (e.type === 'damage') {
      // One blow can land on several slabs. It reads better as one number.
      const t = this.tally;
      if (t && Math.abs(t.at.x - e.at.x) < 0.12) {
        t.amount += e.amount;
        t.big ||= e.big;
      } else {
        this.showTally();
        this.tally = { ...e };
      }
    }
    else if (e.type === 'score') v.word(clamp(e.at.x, 0.12, 0.88) * v.w, clamp(e.at.y, 0.2, 0.7) * v.h, e.word, '#FFD600');
    else if (e.type === 'say') this.banner({ kind: 'info', text: e.text, sub: e.sub, color: e.color }, e.ms);
    else {
      this.dropSpell();
      if (e.won) {
        this.audio.combo();
        this.audio.ko();
      }
      this.banner({ kind: 'ko', text: e.won ? 'VICTORY' : 'KNOCKED OUT', color: e.won ? '#FFD600' : '#FF003C' }, 1500);
    }
  }

  private tally: { amount: number; at: Dot; color: string; big: boolean } | null = null;
  private showTally() {
    const t = this.tally;
    this.tally = null;
    if (t) this.vfx.damage(clamp(t.at.x, 0.1, 0.9) * this.vfx.w, clamp(t.at.y, 0.12, 0.8) * this.vfx.h, t.amount, t.color, t.big || t.amount > 70, t.amount < 20);
  }

  /** Press, drag, let go: the same cut with a mouse or a finger. A plain click casts the last technique. */
  strokeStart(x: number, y: number) {
    this.setPointer(x, y);
    if (this.view.mode === 'quest' && this.stageOn) this.stroke = [this.demo.pointer];
  }
  strokeEnd() {
    const s = this.stroke;
    this.stroke = null;
    if (!s) return;
    const line = lineOf(s);
    const on = (d: Dot): Dot => {
      const p = this.vfx.px(d);
      return { x: p.x / this.vfx.w, y: p.y / this.vfx.h };
    };
    if (line) this.cutAlong(on(line[0]), on(line[1]));
    else if (this.view.status === 'demo') this.trigger(this.favourite);
  }

  /** Pointer position in the stage, as shares of its size. */
  setPointer(x: number, y: number) {
    const p = this.vfx.unpx({ x: x * this.vfx.w, y: y * this.vfx.h });
    this.demo.pointer = p;
    if (this.stroke) this.stroke.push(p);
  }

  private moveDemo(dt: number) {
    const d = this.demo;
    d.left -= dt;
    if (d.left <= 0) {
      d.step = d.queue.shift() ?? null;
      d.left = d.step?.seconds ?? 0;
    }
    const versus = this.view.mode === 'versus';
    const view = [this.vfx.unpx({ x: 0, y: 0 }), this.vfx.unpx({ x: this.vfx.w, y: this.vfx.h })];
    const quest = this.view.mode === 'quest';
    if (this.stroke && this.stroke.length > 1) d.step = { pose: 'pinch', hands: 1, rot: -0.1, seconds: 0 };
    const s = d.step;
    const size = quest ? 0.1 : 0.125;
    const px = clamp(d.pointer.x, view[0].x + 0.12, versus ? lerp(view[0].x, view[1].x, 0.44) : view[1].x - 0.12);
    const py = s?.raise && !quest ? 0.15 : quest ? clamp(d.pointer.y + (this.stroke ? 0.1 : 0.17), 0.17, 1) : clamp(d.pointer.y, 0.36, 0.8);
    const two = s?.hands === 2;
    const gap = ((s?.gap ?? 0) * size) / 2;
    const [a, b] = d.hands;
    moveDemoHand(a, { x: two ? px - gap : px, y: py, rot: s?.rot ?? -0.08, size, pose: s?.pose ?? 'relaxed' }, dt);
    moveDemoHand(b, { x: px + gap, y: two ? py : 1.35, rot: -(s?.rot ?? 0), size, pose: s?.pose ?? 'relaxed' }, dt);
    this.hands = b.y < 1.05 ? [toHand(a), toHand(b)] : [toHand(a)];
  }

  /* ------------------------------ Gauge ------------------------------ */

  private trackMotion(dt: number) {
    let v = 0;
    for (const h of this.hands) {
      const p = h.pts[0];
      const o = this.lastWrist.get(h.id);
      if (o) v = Math.max(v, Math.hypot(p.x - o.x, p.y - o.y) / dt);
      this.lastWrist.set(h.id, { x: p.x, y: p.y });
    }
    if (this.lastWrist.size > 24) this.lastWrist.clear();
    this.motion = lerp(this.motion, clamp(v / 1.6), Math.min(1, dt * 1.6));
  }
  /** Average brightness of the picture, sampled at postage-stamp size. */
  private measureRoom() {
    if (this.frames.length % 20) return;
    const c = this.lightCanvas;
    c.width = 16;
    c.height = 9;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(this.video, 0, 0, 16, 9);
    const d = g.getImageData(0, 0, 16, 9).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    this.light = sum / (d.length / 4) / 765;
  }

  /** Demo mode has no eye to raise a hand to, so a button starts the scan there. */
  startScan() {
    if (this.running && this.scan.t <= 0) this.beginScan(this.hands[0] ?? null);
  }
  private beginScan(hand: Hand | null) {
    this.scan = { ...this.scan, t: 0.001, level: 0, locked: false, hand };
    const heat = 0.34 * this.motion + 0.22 * this.light + 0.44 * clamp(this.drives[0].combo(this.last) / 6);
    const over = Math.random() < 0.22 + heat * 0.6;
    this.scan.target = Math.round(over ? DIAL_MAX + 20 + Math.random() * 60 + heat * 110 : DIAL_MAX * (0.12 + heat * 0.62 + Math.random() * 0.2));
  }
  private updateGauge(dt: number) {
    const s = this.scan;
    s.cool -= dt;
    if (this.view.mode === 'versus' || this.view.mode === 'quest') return;
    const face = this.faces[0] ?? null;
    const hand = this.view.capture.active || this.view.status === 'demo' ? null : isGaugePose(this.hands, face);
    if (s.t <= 0) {
      s.since = hand && s.cool <= 0 ? s.since + dt : 0;
      if (s.since > (this.view.mode === 'gauge' ? 0.25 : 0.6)) this.beginScan(hand);
      return;
    }
    if (hand) s.hand = hand;
    s.t += dt;
    if (!s.locked) {
      const k = clamp(s.t / 2.4);
      s.level = s.target * k * k * rand(0.82, 1.1);
      if (Math.floor(s.t * 14) !== Math.floor((s.t - dt) * 14)) this.audio.scan();
      if (k >= 1) {
        s.locked = true;
        s.level = s.target;
        this.patch({ scan: { active: true, level: s.target, best: Math.max(this.view.scan.best, s.target) } });
        if (s.target > DIAL_MAX) {
          this.audio.ko();
          this.vfx.shatter('#FFE3A1');
          this.banner({ kind: 'gauge', text: 'OFF THE DIAL!', sub: `AURA ${s.target}`, color: '#FFD600' }, 2400);
        } else {
          this.audio.seal(2);
        }
      }
    } else if (s.t > 4.6) {
      s.t = 0;
      s.since = 0;
      s.cool = 1.5;
    }
  }

  /* ------------------------------ Scene ------------------------------ */

  private buildScene(now: number): Scene {
    const versus = this.view.mode === 'versus';
    const eyes: EyeView[] = [];
    for (const side of [0, 1] as Side[]) {
      const l = this.live[side];
      const face = this.faceOf(side);
      if (!l || !face || (side === 1 && this.view.cpu)) continue;
      const style = { VEIL: 'moon', GALE: 'feather', FORGE: 'ember', CUSTOM: 'custom' } as const;
      const color = { VEIL: '#C77DFF', GALE: '#5CF0E0', FORGE: '#FF6A1A', CUSTOM: l.power.palette.main };
      eyes.push({ face, style: style[l.power.school], color: color[l.power.school], strength: Math.min(1, (now - l.at) / 200) });
    }
    const c = this.battle.clash;
    const rivalOn = versus && this.view.cpu && this.stage;
    const s = this.scan;
    const face = this.faces[0];
    return {
      hands: this.view.mode === 'quest' ? this.gloves() : this.hands,
      faces: this.faces,
      // The gloves of the quest light up by themselves, and a ring would hide what they aim at.
      charges: this.view.mode === 'quest' ? [] : this.readers.flatMap(({ charge: ch }) =>
        ch.sign && !ch.fired && ch.match ? [{ handIds: ch.match.handIds, progress: ch.progress, color: this.powers.get(ch.sign)?.palette.main ?? '#fff' }] : [],
      ),
      eyes,
      gauge: s.t > 0 && face && (s.hand ?? this.hands[0]) ? { hand: s.hand ?? this.hands[0], face, level: s.level, locked: s.locked, t: s.t } : null,
      battle: versus
        ? {
            shots: this.battle.shots,
            clash: c ? { balance: c.balance, t: c.t, colors: [c.attacks[0].color, c.attacks[1].color] } : null,
            origin: [this.originOf(0), this.originOf(1)],
          }
        : this.view.dummy && this.thrown.length
          ? { shots: this.thrown, clash: null, origin: [this.originOf(0), this.chest()] }
          : null,
      dummy: !versus && this.view.dummy ? { state: this.moku, x: DUMMY_X } : null,
      rival: rivalOn ? { canvas: this.stage!.rivalCanvas, x: 0.81, hurt: this.rivalHurt } : null,
      skeleton: this.view.skeleton,
      puppetHands: this.view.mode !== 'quest' && this.view.status === 'demo',
      sight: this.view.mode === 'quest' && this.stageOn && !this.pinching && this.hands.length ? this.sightNow() : null,
      guides: this.view.mode === 'quest' ? (this.realm?.guides() ?? []) : [],
      turning: this.view.mode === 'quest' ? this.turning : 0,
      figure: this.view.status === 'demo' && this.view.mode !== 'quest' && this.stage ? this.stage.figure : null,
    };
  }

  /** The sight closes in on a foe when a technique would hit it from here. */
  private sightNow() {
    const r = this.realm!;
    const color = this.spell ? this.spell.spell.color : '#FFFFFF';
    const { foe } = r.target(r.sight);
    const s = foe ? r.view.onScreen(foe.pos) : null;
    return s?.seen ? { x: s.x, y: s.y, color, locked: true } : { ...r.sight, color, locked: false };
  }

  private drawSource(c: CanvasRenderingContext2D, w: number, h: number) {
    if (this.view.mode === 'quest' && this.realm) {
      // A WebGL picture is only readable right after it was drawn.
      this.realm.render();
      c.drawImage(this.worldCanvas, 0, 0, w, h);
      return;
    }
    const live = this.view.status === 'live';
    const src = live ? this.video : this.demoCanvas;
    const sw = live ? this.video.videoWidth : this.demoCanvas.width;
    const sh = live ? this.video.videoHeight : this.demoCanvas.height;
    if (!sw || !sh) return;
    const s = Math.max(w / sw, h / sh);
    c.save();
    c.translate(w / 2, h / 2);
    if (live) c.scale(-1, 1);
    c.drawImage(src, (-sw * s) / 2, (-sh * s) / 2, sw * s, sh * s);
    c.restore();
  }

  /* ------------------------------ Banners and panels ------------------------------ */

  private banner(b: Omit<Banner, 'key'>, ms: number) {
    clearTimeout(this.bannerTimer);
    this.patch({ banner: { ...b, key: (this.view.banner?.key ?? 0) + 1 } });
    this.bannerTimer = this.after(ms, () => this.patch({ banner: null }));
  }

  private snapshot(technique: string, color: string, side: Side, tag?: string): Snapshot | null {
    if (!this.scene) return null;
    const { photo, vfx } = this.vfx.freezeLayers(this.scene);
    const at = this.live[side]?.effect.o.anchor() ?? { x: this.vfx.w / 2, y: this.vfx.h * 0.45 };
    const mode = tag ?? { quest: 'QUEST', solo: 'SOLO', training: 'TRAINING', versus: 'VERSUS 2P', dojo: 'SIGN DOJO', gauge: 'GAUGE' }[this.view.mode];
    const power = this.view.mode === 'versus' ? this.battle.fighters[side].score : Math.max(this.view.score, this.view.mode === 'quest' ? (this.realm?.quest.score ?? 0) : 0, this.scan.locked ? this.scan.target * 10 : 0);
    return {
      photo, vfx, focus: { x: clamp(at.x / this.vfx.w), y: clamp(at.y / this.vfx.h) }, callout: technique, mode, technique,
      power: Math.max(power, 1000), color, at: new Date(),
    };
  }
  private offerPanel(technique: string, color: string, side: Side, tag?: string) {
    const offer = this.snapshot(technique, color, side, tag);
    if (offer) this.patch({ offer });
  }
  /** CAPTURE PANEL button. */
  capturePanel() {
    if (!this.running) return;
    const l = this.live[0] ?? this.live[1];
    const color = l && l.power.palette.main !== '#0A0A0C' ? l.power.palette.main : '#00E5FF';
    const panel = this.snapshot(l?.power.name ?? 'Aura Caster', color, 0);
    this.audio.shutter();
    this.vfx.impact('white', 0.12);
    this.patch({ panel, offer: null });
  }
  openOffer() {
    this.audio.shutter();
    this.patch({ panel: this.view.offer, offer: null });
  }
  dismissOffer() {
    this.patch({ offer: null });
  }
  closePanel() {
    this.patch({ panel: null });
  }

  /* ------------------------------ Dojo ------------------------------ */

  startCapture() {
    if (this.view.status !== 'live') return;
    if (this.samples.length >= SAMPLE_TARGET) this.samples = [];
    this.patch({ capture: { ...this.view.capture, active: true, count: this.samples.length } });
  }
  stopCapture() {
    if (this.view.capture.active) this.patch({ capture: { ...this.view.capture, active: false } });
  }
  clearCapture() {
    this.samples = [];
    this.patch({ capture: { ...this.view.capture, active: false, count: 0 } });
  }
  private record(now: number) {
    if (!this.view.capture.active || now - this.lastSample < 70 || !this.hands.length) return;
    const v = features(this.hands.slice(0, 2));
    // A sign is one-handed or two-handed. If the hand count changes, start over.
    if (this.samples.length && this.samples[0].v.length !== v.length) this.samples = [];
    this.lastSample = now;
    this.samples.push({ v });
    this.audio.tick();
    const count = this.samples.length;
    if (count >= SAMPLE_TARGET) this.audio.seal(3);
    this.patch({ capture: { ...this.view.capture, count, active: count < SAMPLE_TARGET } });
  }
  get recordedHands(): 1 | 2 {
    return this.samples[0]?.v.length > 200 ? 2 : 1;
  }

  /** Saves the recorded samples for a power and puts them in the classifier straight away. */
  saveSign(power: Power | null, powerId: string): string | null {
    if (this.samples.length < 15) return 'Record at least 15 samples first.';
    const hands = this.recordedHands;
    const pack = this.view.pack;
    const next: DojoPack = {
      ...pack,
      powers: power ? [...pack.powers.filter((p) => p.id !== power.id), { ...power, hands }] : pack.powers,
      signs: [...pack.signs.filter((s) => s.powerId !== powerId), { powerId, hands, samples: this.samples.map((s) => ({ v: s.v })) }],
    };
    this.clearCapture();
    return this.commit(next);
  }
  saveCombo(combo: Combo): string | null {
    return this.commit({ ...this.view.pack, combos: [...this.view.pack.combos.filter((c) => c.id !== combo.id), combo] });
  }
  /** Deletes a trained sign. Combos that need it are removed too. */
  deleteSign(id: string) {
    const p = this.view.pack;
    const isCustom = p.powers.some((x) => x.id === id);
    this.commit({
      ...p,
      powers: p.powers.filter((x) => x.id !== id),
      signs: p.signs.filter((s) => s.powerId !== id),
      combos: isCustom ? p.combos.filter((c) => !c.sequence.includes(id)) : p.combos,
    });
  }
  deleteCombo(id: string) {
    this.commit({ ...this.view.pack, combos: this.view.pack.combos.filter((c) => c.id !== id) });
  }
  exportPack() {
    return serialisePack(this.view.pack);
  }
  importPack(text: string): string | null {
    try {
      return this.commit(mergePacks(this.view.pack, parsePack(text)));
    } catch (e) {
      return (e as Error).message;
    }
  }
  resetPack() {
    this.commit(emptyPack());
  }
  private commit(pack: DojoPack): string | null {
    this.patch({ pack });
    this.rebuild();
    return savePack(pack) ? null : 'Saved for now, but this browser would not store it. It will be gone after a reload.';
  }

  /** The match shown in the HUD, for tests. */
  get currentMatch(): SignMatch | null {
    return this.readers[0].charge.match;
  }
}
