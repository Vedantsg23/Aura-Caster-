/**
 * Runs one webcam page. It connects camera, tracker, classifier, combos, battle, VFX and sound
 * in a single animation loop, and publishes a small read-only snapshot for React at 10 Hz.
 */
import { COMBOS, POWERS, RULES } from '../data/presets';
import { AudioEngine, type TrackId } from './audioEngine';
import { BattleEngine, CpuBrain, energyCost, type Attack, type BattleEvent, type Phase, type Side } from './battleEngine';
import { ChantListener, matchesChant } from './chant';
import { ChargeTracker, ComboEngine, OverdriveTracker, type SealState } from './comboEngine';
import { DEMO_MOVES, moveDemoHand, newDemoHand, toHand, type DemoHandState, type DemoStep } from './demoHands';
import { coachSign, features, isScouterPose, KnnClassifier, measure, palmCenter, palmSize, resolveSign, shapeSpeed, type Sample, type Shape } from './gestureClassifier';
import { openCamera, Tracker, type CameraError } from './handTracking';
import { clamp, lerp, pick, rand, smooth } from './math';
import type { Snapshot } from './mangaExporter';
import { emptyPack, loadPack, mergePacks, parsePack, savePack, serialisePack, type DojoPack } from './storage';
import type { Combo, Face, FranchiseFilter, Hand, Power, SignMatch } from './types';
import { VfxEngine, type EyeView, type Scene } from './vfxEngine';
import { KiCharge, type Anchor, type Effect } from './vfx/effects';
import type { DemoStage } from '../three/DemoStage';

export type Mode = 'solo' | 'versus' | 'dojo' | 'scouter';
export type Status = 'idle' | 'loading' | 'live' | 'demo';

export interface Banner {
  key: number;
  kind: 'fight' | 'combo' | 'ultimate' | 'clash' | 'ko' | 'scouter' | 'info';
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
  filter: FranchiseFilter;
  sound: boolean;
  skeleton: boolean;
  chant: boolean;
  chantNote: string;
  cpu: boolean;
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
const noSeals = (): SealState => ({ chain: [], remaining: 0, target: 3 });
const isCombo = (p: Power | Combo): p is Combo => 'sequence' in p;

export class CastSession {
  readonly audio = new AudioEngine();
  private vfx: VfxEngine;
  private tracker = new Tracker();
  private stream: MediaStream | null = null;
  private stage: DemoStage | null = null;
  private knn = new KnnClassifier();
  private chargers = [new ChargeTracker(), new ChargeTracker()];
  private combos = [new ComboEngine(), new ComboEngine()];
  private drives = [new OverdriveTracker(), new OverdriveTracker()];
  private live: [Live | null, Live | null] = [null, null];
  /** Kamehameha hold state, between cupping the hands and pushing them apart. */
  private wave: [{ at: number; size: number } | null, { at: number; size: number } | null] = [null, null];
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

  constructor(
    private root: HTMLElement,
    private video: HTMLVideoElement,
    private demoCanvas: HTMLCanvasElement,
    vfxCanvas: HTMLCanvasElement,
    mode: Mode,
  ) {
    this.vfx = new VfxEngine(vfxCanvas, (c, w, h) => this.drawSource(c, w, h));
    this.battle = new BattleEngine((e) => this.onBattle(e));
    this.chantEar = new ChantListener((t) => this.onHeard(t), (why) => this.patch({ chant: false, chantNote: why }));
    this.view = {
      status: 'idle', loading: '', error: null, mode, filter: 'ALL', sound: true, skeleton: mode === 'dojo', chant: false, chantNote: '', cpu: false,
      track: 'off', fps: 0, conf: 0, sign: '', signId: '', coach: null, hands: 0, coords: '', combo: 0, overdrive: false, score: 0,
      seals: [noSeals(), noSeals()], charge: [0, 0],
      battle: { phase: 'ready', hp: [100, 100], energy: [60, 60], buff: [false, false], timer: 99, winner: null, balance: 0 },
      banner: null, pack: loadPack(), capture: { active: false, count: 0, target: SAMPLE_TARGET, hands: 0 },
      offer: null, panel: null, scan: { active: false, level: 0, best: 0 },
    };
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
    if (this.disposed) return this.tracker.close();
    this.patch({ status: 'live' });
    if (this.view.mode === 'versus' && this.view.cpu) void this.loadStage();
    this.begin();
  }

  async startDemo() {
    this.audio.unlock();
    this.patch({ status: 'loading', error: null, loading: 'Setting the stage' });
    await this.loadStage();
    if (this.disposed) return;
    this.demo.hands = [newDemoHand(-1, 0.62, 0.62, false), newDemoHand(-2, 1.16, 0.62, true)];
    this.patch({ status: 'demo', cpu: this.view.mode === 'versus' ? true : this.view.cpu });
    this.begin();
  }

  private async loadStage() {
    if (this.stage) return;
    const { DemoStage } = await import('../three/DemoStage');
    if (!this.disposed && !this.stage) this.stage = new DemoStage(this.demoCanvas);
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
    this.audio.dispose();
    this.stage?.dispose();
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
    this.patch({ mode, cpu: mode === 'versus' && this.view.status === 'demo' ? true : this.view.cpu, skeleton: mode === 'dojo' || this.view.skeleton, banner: null });
    void this.tracker.setPlayers(this.players());
    if (mode === 'versus' && this.running) this.rematch();
    if (mode === 'versus' && this.view.cpu) void this.loadStage();
  }
  setCpu(cpu: boolean) {
    // Demo mode has one mouse, so the right side always belongs to the computer.
    this.patch({ cpu: cpu || this.view.status === 'demo' });
    void this.tracker.setPlayers(this.players());
    if (this.view.cpu) void this.loadStage();
    if (this.running) this.rematch();
  }
  setFilter(filter: FranchiseFilter) {
    this.audio.tick();
    this.patch({ filter });
    this.rebuild();
  }
  toggleSound() {
    this.audio.unlock();
    this.patch({ sound: !this.view.sound });
    this.audio.setEnabled(this.view.sound);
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
    this.allowed = new Set(all.filter((p) => open || p.franchise === filter).map((p) => p.id));
    this.knn.load(pack.signs.filter((s) => this.powers.has(s.powerId)));
    const combos = [...COMBOS, ...pack.combos].filter((c) => c.sequence.every((id) => this.allowed.has(id)));
    this.combos.forEach((c) => c.setCombos(combos));
  }

  private resetRound() {
    this.vfx.clear();
    this.live = [null, null];
    this.wave = [null, null];
    this.chargers.forEach((c) => c.reset());
    this.combos.forEach((c) => c.clear());
    this.audio.chargeStop();
    this.demo.queue = [];
    this.demo.left = 0;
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
        this.faces = this.tracker.faces;
        this.updateSteady(now);
        this.record(now);
        this.measureRoom();
      }
    } else {
      this.moveDemo(dt);
      // Phones crop the sides away, so the fighter stands relative to what is visible.
      const at = mode === 'versus' ? this.vfx.unpx({ x: this.vfx.w * 0.2, y: 0 }).x / (16 / 9) : 0.5;
      this.stage?.render(now / 1000, at, this.live[0]?.power.franchise ?? null);
      this.faces = this.stage ? [this.stage.face(at)] : [];
    }
    if (this.stage && mode === 'versus' && this.view.cpu) this.stage.renderRival(now / 1000, this.live[1]?.power.franchise ?? null);

    this.trackMotion(dt);
    this.updateScouter(dt);
    this.updateSides(now);
    if (mode === 'versus') this.updateBattle(dt);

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
      this.vfx.setQuality(0.66);
      this.lowFps = -1e9;
    }
  }

  private publish(now: number) {
    const b = this.battle;
    const m = this.chargers[0].match;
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
      seals: [this.combos[0].state(now), this.combos[1].state(now)],
      charge: [this.chargers[0].fired ? 0 : this.chargers[0].progress, this.chargers[1].fired ? 0 : this.chargers[1].progress],
      battle: {
        phase: b.phase, hp: [b.fighters[0].hp, b.fighters[1].hp], energy: [b.fighters[0].energy, b.fighters[1].energy],
        buff: [b.fighters[0].buff, b.fighters[1].buff], timer: Math.ceil(b.timer), winner: b.winner, balance: b.clash?.balance ?? 0,
      },
      capture: { ...this.view.capture, hands: this.hands.length },
      scan: { ...this.view.scan, active: this.scan.t > 0, level: Math.round(this.scan.level) },
    });
    this.audio.setOverdrive(this.view.overdrive);
  }

  /** Order in which new players are shown the signs: easiest first. */
  private static readonly LESSONS = ['chidori', 'rasengan', 'blackflash', 'void', 'saiyan', 'purple', 'kamehameha', 'katon', 'spiritbomb'];
  private learned = new Set<string>();
  private quietSince = 0;

  private coach(now: number): Coach | null {
    if (this.view.status !== 'live' || this.view.mode === 'scouter' || this.view.capture.active) return null;
    const ch = this.chargers[0];
    if (ch.sign) {
      this.quietSince = now;
      return ch.fired ? null : { powerId: ch.sign, state: 'hold', tip: 'Hold it' };
    }
    // Leave room to breathe after a cast and while the hand moves between signs.
    if (now - this.quietSince < 900 || this.live[0]) return null;
    const near = coachSign(this.handsOf(0), this.allowed);
    if (near) return { ...near, state: 'fix' };
    if (now - this.quietSince < 2500) return null;
    const next = CastSession.LESSONS.find((id) => !this.learned.has(id) && this.allowed.has(id));
    return next ? { powerId: next, state: 'try', tip: this.powers.get(next)!.sign } : null;
  }

  private shapes = new Map<number, Shape>();
  private shapeAt = 0;
  private steady = new Map<number, number>();

  /** Notes how settled each hand is, once per camera frame. */
  private updateSteady(now: number) {
    const dt = (now - this.shapeAt) / 1000;
    if (dt < 0.012) return;
    this.shapeAt = now;
    const next = new Map<number, Shape>();
    const steady = new Map<number, number>();
    for (const h of this.hands) {
      const s = measure(h);
      const before = this.shapes.get(h.id);
      next.set(h.id, s);
      steady.set(h.id, before ? 1 - smooth(2, 5, shapeSpeed(s, before, dt)) : 0);
    }
    this.shapes = next;
    this.steady = steady;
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
  private followThrough: [boolean, boolean] = [false, false];
  private midline() {
    return this.vfx.unpx({ x: this.vfx.w / 2, y: 0 }).x;
  }

  private updateSides(now: number) {
    const scanning = this.scan.t > 0;
    const sides: Side[] = this.view.mode === 'versus' && !this.view.cpu ? [0, 1] : [0];
    for (const side of sides) {
      const ch = this.chargers[side];
      // While recording a new sign, casting would only get in the way.
      const quiet = scanning || this.view.capture.active;
      const hands = this.handsOf(side);
      let match = quiet ? null : resolveSign(hands, { allowed: this.allowed, knn: this.knn, face: this.faceOf(side) });
      // Pushing a wave out leaves two open palms. They have to close or drop before they count as a new sign.
      if (this.followThrough[side]) {
        if (match?.powerId === 'rasengan' || match?.powerId === 'spiritbomb') match = null;
        else if (match?.powerId !== 'kamehameha') this.followThrough[side] = false;
      }
      const before = ch.sign;
      const cast = ch.update(match, now, (id) => this.powers.get(id)?.chargeMs ?? 350, match ? Math.min(...match.handIds.map((id) => this.steady.get(id) ?? 1)) : 1);
      if (ch.sign !== before) {
        this.audio.chargeStop();
        if (ch.sign && this.mayCast(side)) this.audio.chargeStart((this.powers.get(ch.sign)?.chargeMs ?? 350) / 1000);
      }
      this.followLive(side);
      if (cast) this.lockSign(side, cast, now);
      this.updateWave(side, now, hands);
    }
    const cpu = this.live[1];
    if (cpu && this.view.cpu) cpu.effect.held = now - cpu.at < 900;
  }

  /** Keeps a live effect attached to the hand while its sign is held. */
  private followLive(side: Side) {
    const l = this.live[side];
    if (!l) return;
    const ch = this.chargers[side];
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
      if (!this.battle.canCast(side, power.power)) return this.refuse(side);
    }
    const ids = this.chargers[side].match?.handIds ?? [];
    this.followThrough[side] = id === 'kamehameha';
    const ultimate = this.combos[side].push(id, now);
    if (ultimate) return this.castAs(side, ultimate, id, ids, now);
    this.audio.seal(this.combos[side].state(now).chain.length);
    if (id === 'kamehameha') return this.startWave(side, power, ids, now);
    this.castAs(side, power, id, ids, now);
  }

  private refuse(side: Side) {
    this.audio.denied();
    this.banner({ kind: 'info', text: 'LOW ENERGY', sub: side === 0 ? 'P1' : 'P2', color: '#FF9100' }, 700);
  }

  private anchorOf(side: Side, live: { ids: number[] }): () => Anchor {
    let last: Anchor | null = null;
    return () => {
      if (side === 1 && this.view.cpu) return this.rivalAnchor();
      const mine = this.hands.filter((h) => live.ids.includes(h.id));
      if (mine.length || !last) {
        const x = this.view.mode === 'versus' ? (side === 0 ? 0.25 : 0.75) : 0.5;
        last = this.vfx.anchorFor(mine, this.faceOf(side), { x: this.vfx.w * x, y: this.vfx.h * 0.55 });
      }
      return last;
    };
  }
  private rivalAnchor(): Anchor {
    const { w, h } = this.vfx;
    const a = this.vfx.anchorFor([], null, { x: w * 0.7, y: h * 0.56 });
    a.body = { x: w * 0.81, top: h * 0.2, head: h * 0.3, hasFace: false };
    return a;
  }

  private startWave(side: Side, power: Power, ids: number[], now: number) {
    const mine = this.hands.filter((h) => ids.includes(h.id));
    this.wave[side] = { at: now, size: mine.length ? mine.reduce((n, h) => n + palmSize(h), 0) / mine.length : 0 };
    const live = { ids } as Live;
    const o = { anchor: this.anchorOf(side, live), palette: power.palette, size: 1, dir: this.dirOf(side, ids), owner: side };
    const effect = this.vfx.spawn('charge', o, new KiCharge(o));
    this.live[side] = Object.assign(live, { effect, powerId: power.id, at: now, power, shot: false, boosted: false });
    this.audio.chargeStart(1.8);
  }

  /** Fires the wave when the hands part, push toward the camera, or have been held long enough. */
  private updateWave(side: Side, now: number, hands: Hand[]) {
    const w = this.wave[side];
    if (!w) return;
    const ch = this.chargers[side];
    const mine = hands.filter((h) => this.live[side]?.ids.includes(h.id));
    const size = mine.length ? mine.reduce((n, h) => n + palmSize(h), 0) / mine.length : w.size;
    const held = now - w.at;
    if (!(ch.sign !== 'kamehameha' || (held > 250 && size > w.size * 1.28) || held > 2300)) return;
    this.wave[side] = null;
    const power = this.powers.get('kamehameha');
    if (power) this.castAs(side, power, 'kamehameha', this.live[side]?.ids ?? [], now);
  }

  private dirOf(side: Side, ids: number[]): 1 | -1 {
    if (this.view.mode === 'versus') return side === 0 ? 1 : -1;
    const mine = this.hands.filter((h) => ids.includes(h.id));
    const x = this.vfx.anchorFor(mine, null).x;
    return x <= this.vfx.w / 2 ? 1 : -1;
  }

  /** Spawns the effect and settles score, combo, sound, lettering and battle for one cast. */
  private castAs(side: Side, power: Power | Combo, signId: string, ids: number[], now: number) {
    const versus = this.view.mode === 'versus';
    const boosted = this.takeChant(power.chants, now);
    const ultimate = isCombo(power);
    if (versus && !this.battle.cast(side, this.attackOf(power, boosted))) return this.refuse(side);

    const live = { ids } as Live;
    const effect = this.vfx.spawn(power.vfx, {
      anchor: this.anchorOf(side, live), palette: power.palette, size: boosted ? 1.35 : 1, dir: this.dirOf(side, ids), owner: side,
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
        this.after(power.vfx === 'overdrive' ? 1900 : 1200, () => this.offerPanel(power.name, power.palette.main, side));
      } else if (over) {
        this.audio.combo();
        this.banner({ kind: 'combo', text: 'COMBO x3', sub: 'OVERDRIVE', color: '#C6FF00' }, 1900);
      }
    }
  }

  private attackOf(p: Power | Combo, boosted: boolean): Attack {
    const c = isCombo(p);
    return {
      id: p.id, name: p.name, franchise: p.franchise, power: p.power, type: c ? 'ULTIMATE' : p.type, color: p.palette.main,
      ultimate: c, piercing: c && !!p.piercing, clashMultiplier: (c && p.clashMultiplier) || 1, boost: boosted ? RULES.chantBoost : 1,
    };
  }

  /** Dock click: performs the sign in demo mode, or previews the effect over the live camera. */
  trigger(id: string) {
    if (!this.running) return;
    this.audio.unlock();
    const combo = [...COMBOS, ...this.view.pack.combos].find((c) => c.id === id);
    const moves = (x: string) => DEMO_MOVES[x];
    if (this.view.status === 'demo') {
      const ids = combo ? combo.sequence : [id];
      if (ids.every(moves)) {
        this.demo.queue = ids.flatMap((x, i) => {
          const steps = moves(x);
          // Inside a chain each seal is quick. The last one gets its full performance.
          return i < ids.length - 1 ? [{ ...steps[0], seconds: 0.85 }] : steps;
        });
        this.demo.left = 0;
        return;
      }
    }
    const power = combo ?? this.powers.get(id);
    if (!power) return;
    if (this.view.mode === 'versus' && (this.battle.phase !== 'fight' || !this.battle.canCast(0, power.power))) return this.refuse(0);
    this.castAs(0, power, `preview:${id}`, this.handsOf(0).map((h) => h.id), this.last);
  }

  /* ------------------------------ Chant ------------------------------ */

  private onHeard(text: string) {
    const now = this.last;
    this.heard = { text, at: now };
    for (const side of [0, 1] as Side[]) {
      const l = this.live[side];
      // Speech arrives late, so a chant also upgrades a cast from the last moments.
      if (l && !l.boosted && !this.wave[side] && now - l.at < 2200 && !(side === 1 && this.view.cpu) && matchesChant(text, l.power.chants)) {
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

  private updateBattle(dt: number) {
    const holding: [boolean, boolean] = [!!this.chargers[0].sign, this.view.cpu ? false : !!this.chargers[1].sign];
    this.battle.update(dt, holding);
    this.rivalHurt = Math.max(0, this.rivalHurt - dt * 2.5);
    if (this.view.cpu) this.cpuBrain.update(dt, this.battle, () => this.cpuAttack(), () => this.battle.tap(1));
  }

  private cpuAttack() {
    const pool: (Power | Combo)[] = Math.random() < 0.14 ? COMBOS.filter((c) => !c.secret) : POWERS.filter((p) => p.power > 0 || Math.random() < 0.3);
    const options = pool.filter((p) => this.battle.fighters[1].energy >= energyCost(p.power));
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
      this.banner({ kind: 'info', text: 'VOID SWALLOWS IT', sub: e.attack.name.toUpperCase(), color: '#A855F7' }, 1000);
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

  /** Pointer position in the stage, as shares of its size. */
  setPointer(x: number, y: number) {
    const p = this.vfx.unpx({ x: x * this.vfx.w, y: y * this.vfx.h });
    this.demo.pointer = p;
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
    const s = d.step;
    const size = 0.125;
    const px = clamp(d.pointer.x, view[0].x + 0.12, versus ? lerp(view[0].x, view[1].x, 0.44) : view[1].x - 0.12);
    const py = s?.raise ? 0.15 : clamp(d.pointer.y, 0.36, 0.8);
    const two = s?.hands === 2;
    const gap = ((s?.gap ?? 0) * size) / 2;
    const [a, b] = d.hands;
    moveDemoHand(a, { x: two ? px - gap : px, y: py, rot: s?.rot ?? -0.08, size, pose: s?.pose ?? 'relaxed' }, dt);
    moveDemoHand(b, { x: px + gap, y: two ? py : 1.35, rot: -(s?.rot ?? 0), size, pose: s?.pose ?? 'relaxed' }, dt);
    this.hands = b.y < 1.05 ? [toHand(a), toHand(b)] : [toHand(a)];
  }

  /* ------------------------------ Scouter ------------------------------ */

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
    this.scan.target = over ? 9001 + Math.round(Math.random() * 6500 + heat * 9000) : Math.round(900 + heat * 6200 + Math.random() * 1700);
  }
  private updateScouter(dt: number) {
    const s = this.scan;
    s.cool -= dt;
    if (this.view.mode === 'versus') return;
    const face = this.faces[0] ?? null;
    const hand = this.view.capture.active || this.view.status === 'demo' ? null : isScouterPose(this.hands, face);
    if (s.t <= 0) {
      s.since = hand && s.cool <= 0 ? s.since + dt : 0;
      if (s.since > (this.view.mode === 'scouter' ? 0.25 : 0.6)) this.beginScan(hand);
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
        if (s.target > 9000) {
          this.audio.ko();
          this.vfx.shatter('#3DFFB0');
          this.banner({ kind: 'scouter', text: 'OVER 9,000!', sub: `AURA LEVEL ${s.target.toLocaleString('en-US')}`, color: '#FFD600' }, 2400);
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
      const style = { JJK: 'six', NARUTO: 'tomoe', DBZ: 'ki', CUSTOM: 'custom' } as const;
      const color = { JJK: '#7DD3FF', NARUTO: '#FF003C', DBZ: '#7CFFD6', CUSTOM: l.power.palette.main };
      eyes.push({ face, style: style[l.power.franchise], color: color[l.power.franchise], strength: Math.min(1, (now - l.at) / 200) });
    }
    const c = this.battle.clash;
    const rivalOn = versus && this.view.cpu && this.stage;
    const s = this.scan;
    const face = this.faces[0];
    return {
      hands: this.hands,
      faces: this.faces,
      charges: this.chargers.flatMap((ch) =>
        ch.sign && !ch.fired && ch.match ? [{ handIds: ch.match.handIds, progress: ch.progress, color: this.powers.get(ch.sign)?.palette.main ?? '#fff' }] : [],
      ),
      eyes,
      scouter: s.t > 0 && face && (s.hand ?? this.hands[0]) ? { hand: s.hand ?? this.hands[0], face, level: s.level, locked: s.locked, t: s.t } : null,
      battle: versus
        ? {
            shots: this.battle.shots,
            clash: c ? { balance: c.balance, t: c.t, colors: [c.attacks[0].color, c.attacks[1].color] } : null,
            origin: [this.originOf(0), this.originOf(1)],
          }
        : null,
      rival: rivalOn ? { canvas: this.stage!.rivalCanvas, x: 0.81, hurt: this.rivalHurt } : null,
      skeleton: this.view.skeleton,
      puppetHands: this.view.status === 'demo',
    };
  }

  private drawSource(c: CanvasRenderingContext2D, w: number, h: number) {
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
    const mode = tag ?? { solo: 'SOLO', versus: 'VERSUS 2P', dojo: 'SIGN DOJO', scouter: 'SCOUTER' }[this.view.mode];
    const power = this.view.mode === 'versus' ? this.battle.fighters[side].score : Math.max(this.view.score, this.scan.locked ? this.scan.target : 0);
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
    return this.chargers[0].match;
  }
}
