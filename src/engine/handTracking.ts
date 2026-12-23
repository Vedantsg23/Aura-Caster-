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

  private matchHands(found: Omit<Hand, 'id'>[], now: number) {
    const old = [...this.hands];
    const next: Hand[] = [];
    for (const f of found) {
      let best = -1;
      let bestD = 0.22;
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
        next.push({ ...f, id: o.id, pts: f.pts.map((p, i) => mix(o.pts[i], p, k)) });
      } else next.push({ ...f, id: this.nextId++ });
    }
    // Keep a just-lost hand for a moment, which rides out overlap between two hands.
    // Cupped hands hide each other for longer, so a hand lost right beside another is kept longer too.
    for (const o of old) {
      const beside = next.some((n) => dist(n.pts[9], o.pts[9]) < dist(n.pts[0], n.pts[9]) * 2.8);
      if (now - (this.lastSeen.get(o.id) ?? 0) < (beside ? 700 : 130)) next.push(o);
    }
    const kept = new Set(old.map((o) => o.id));
    this.lastSeen = new Map(next.map((h) => [h.id, kept.has(h.id) ? (this.lastSeen.get(h.id) ?? now) : now]));
    this.hands = next;
  }

  close() {
    this.handModel?.close();
    this.faceModel?.close();
    this.handModel = null;
    this.faceModel = null;
  }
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
