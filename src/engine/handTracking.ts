/**
 * MediaPipe wrapper. Finds up to four hands and two faces, mirrors them into selfie space
 * and keeps stable ids and smoothing between frames. Everything runs on this device.
 */
import type { FaceLandmarker, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { dist, lerp } from './math';
import type { Face, Hand, Pt } from './types';

export type Delegate = 'GPU' | 'CPU';

export class Tracker {
  hands: Hand[] = [];
  faces: Face[] = [];
  delegate: Delegate = 'GPU';
  private handModel: HandLandmarker | null = null;
  private faceModel: FaceLandmarker | null = null;
  private nextId = 1;
  private lastVideoTime = -1;
  private lastStamp = 0;
  private tickCount = 0;
  private lastSeen = new Map<number, number>();
  /** How far a hidden hand has been carried along by its neighbour. */
  private drift = new Map<number, { x: number; y: number }>();

  /** Downloads the models. `onStep` reports progress for the loading screen. */
  async load(players: 1 | 2, onStep: (label: string) => void) {
    onStep('Loading the vision runtime');
    const { FilesetResolver, HandLandmarker, FaceLandmarker } = await import('@mediapipe/tasks-vision');
    const files = await FilesetResolver.forVisionTasks('/wasm');
    const make = async (delegate: Delegate) => {
      onStep('Loading the hand model');
      const hand = await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/models/hand_landmarker.task', delegate },
        runningMode: 'VIDEO', numHands: players * 2,
        minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4,
      });
      onStep('Loading the face model');
      const face = await FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate },
        runningMode: 'VIDEO', numFaces: players,
      });
      this.handModel = hand;
      this.faceModel = face;
      this.delegate = delegate;
    };
    try {
      await make('GPU');
    } catch {
      this.close();
      await make('CPU');
    }
  }

  async setPlayers(players: 1 | 2) {
    await this.handModel?.setOptions({ numHands: players * 2 });
    await this.faceModel?.setOptions({ numFaces: players });
  }

  get ready() {
    return !!this.handModel;
  }

  /** Runs detection if the camera has a new frame. Returns true when results changed. */
  update(video: HTMLVideoElement, now: number): boolean {
    if (!this.handModel || video.readyState < 2 || video.currentTime === this.lastVideoTime) return false;
    this.lastVideoTime = video.currentTime;
    const stamp = Math.max(now, this.lastStamp + 1);
    this.lastStamp = stamp;
    const aspect = video.videoWidth / video.videoHeight || 16 / 9;
    this.tickCount++;

    const res = this.handModel.detectForVideo(video, stamp);
    this.matchHands(
      res.landmarks.map((lm, i) => ({
        pts: lm.map((p) => mirror(p, aspect)),
        label: (res.handedness[i]?.[0]?.categoryName as Hand['label']) ?? 'Right',
        score: res.handedness[i]?.[0]?.score ?? 0,
      })),
      now,
    );
    // The face moves slowly, so every third frame is enough.
    if (this.faceModel && this.tickCount % 3 === 0) {
      const f = this.faceModel.detectForVideo(video, stamp);
      const next = f.faceLandmarks.map((lm) => toFace(lm, aspect)).sort((a, b) => a.center.x - b.center.x);
      this.faces = next.map((n, i) => (this.faces[i] && dist(this.faces[i].center, n.center) < n.width ? blendFace(this.faces[i], n, 0.6) : n));
    }
    return true;
  }

  /** Links new detections to known hands. Public so tests can feed it recorded hands. */
  matchHands(found: Omit<Hand, 'id'>[], now: number) {
    found = withoutTwins(found);
    const old = [...this.hands];
    const next: Hand[] = [];
    for (const f of found) {
      let best = -1;
      // A single hand is the same hand however far it jumped between two frames.
      let bestD = found.length === 1 && this.hands.length === 1 ? 0.7 : 0.22;
      old.forEach((o, i) => {
        const d = dist(o.pts[9], f.pts[9]);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      if (best >= 0) {
        const [o] = old.splice(best, 1);
        // Smooth small jitter but follow fast moves right away.
        const k = Math.min(1, 0.45 + bestD * 14);
        next.push({ ...f, id: o.id, hidden: false, pts: f.pts.map((p, i) => mix(o.pts[i], p, k)), raw: f.pts });
      } else next.push({ ...f, id: this.nextId++ });
    }
    // A lost hand stays for a moment, which rides out single bad frames. Cupped hands cover each other for
    // much longer, so a hand lost right beside another one is remembered and follows its neighbour.
    // A hand that turns up somewhere new is the lost one coming back.
    const back = next.some((n) => !this.hands.some((h) => h.id === n.id));
    for (const o of old) {
      if (back) continue;
      const gone = now - (this.lastSeen.get(o.id) ?? 0);
      const beside = next.find((n) => !n.hidden && dist(n.pts[9], o.pts[9]) < span(n) * 4.8);
      if (beside) {
        const from = this.hands.find((h) => h.id === beside.id) ?? beside;
        const step = { x: beside.pts[9].x - from.pts[9].x, y: beside.pts[9].y - from.pts[9].y };
        // Two hands on their way to each other: the hidden one waits, and is only carried once they have met.
        const gap = dist(beside.pts[9], o.pts[9]);
        const carried = gap > dist(from.pts[9], o.pts[9]) && gap < span(beside) * 3 ? step : { x: 0, y: 0 };
        const moved = this.drift.get(o.id) ?? { x: 0, y: 0 };
        const total = { x: moved.x + carried.x, y: moved.y + carried.y };
        const patience = gap < span(beside) * 3 ? 2600 : 600;
        if (gone < patience && Math.hypot(total.x, total.y) < span(beside) * 1.8) {
          this.drift.set(o.id, total);
          next.push({ ...o, hidden: true, raw: undefined, pts: o.pts.map((p) => ({ x: p.x + carried.x, y: p.y + carried.y, z: p.z })) });
        }
      } else if (gone < (found.length ? 150 : 260)) next.push({ ...o, hidden: false });
    }
    const seen = new Set(next.filter((h) => !old.some((o) => o.id === h.id)).map((h) => h.id));
    this.lastSeen = new Map(next.map((h) => [h.id, seen.has(h.id) ? now : (this.lastSeen.get(h.id) ?? now)]));
    for (const id of this.drift.keys()) if (seen.has(id) || !this.lastSeen.has(id)) this.drift.delete(id);
    this.hands = next;
  }

  close() {
    this.handModel?.close();
    this.faceModel?.close();
    this.handModel = null;
    this.faceModel = null;
  }
}

const span = (h: Pick<Hand, 'pts'>) => Math.max(dist(h.pts[0], h.pts[9]), 0.01);

/** The model sometimes reports one hand twice. Keeps the surer copy. */
function withoutTwins(found: Omit<Hand, 'id'>[]) {
  return found.filter((f, i) =>
    !found.some((g, j) => {
      if (i === j || g.score < f.score || (g.score === f.score && j > i)) return false;
      return [0, 5, 17, 9].every((k) => dist(f.pts[k], g.pts[k]) < span(f) * 0.35);
    }));
}

const mirror = (p: NormalizedLandmark, aspect: number): Pt => ({ x: (1 - p.x) * aspect, y: p.y, z: p.z * aspect });
const mix = (a: Pt, b: Pt, k: number): Pt => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });

/** Picks eyes, forehead and chin out of the 478-point face mesh. */
function toFace(lm: NormalizedLandmark[], aspect: number): Face {
  const p = (i: number) => mirror(lm[i], aspect);
  const a = p(468);
  const b = p(473);
  const [left, right] = a.x < b.x ? [a, b] : [b, a];
  const top = p(10);
  const chin = p(152);
  return {
    left, right, top, chin,
    center: { x: (top.x + chin.x) / 2, y: (top.y + chin.y) / 2, z: 0 },
    width: Math.max(0.01, dist(p(234), p(454))),
    height: Math.max(0.01, dist(top, chin)),
    roll: Math.atan2(right.y - left.y, right.x - left.x),
  };
}

function blendFace(a: Face, b: Face, k: number): Face {
  return {
    left: mix(a.left, b.left, k), right: mix(a.right, b.right, k), top: mix(a.top, b.top, k), chin: mix(a.chin, b.chin, k),
    center: mix(a.center, b.center, k), width: lerp(a.width, b.width, k), height: lerp(a.height, b.height, k), roll: lerp(a.roll, b.roll, k),
  };
}

export type CameraError = 'denied' | 'missing' | 'busy' | 'insecure' | 'unknown';

export async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw 'insecure' satisfies CameraError;
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60, min: 15 } },
    });
  } catch (e) {
    const name = (e as DOMException).name;
    const map: Record<string, CameraError> = {
      NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'missing', OverconstrainedError: 'missing', NotReadableError: 'busy',
    };
    throw map[name] ?? 'unknown';
  }
}
