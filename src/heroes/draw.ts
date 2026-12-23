/**
 * Three original heroes, drawn in code and animated part by part: breath, hair, cloth, eyes and aura
 * all move on their own. Units are about a pixel at full size. The head sits at 0,0 and is 330 tall.
 */
import { TAU, easeOut, rgba, seeded } from '../engine/math';
import { burst, lick, lightning, seal, swoosh, type Ctx, type V2 } from '../engine/vfx/draw';
import { flock } from '../engine/vfx/shapes';
import {
  INK, cel, crossedHand, disc, ear, face, fist, glow, hair, line, mirror, openHand, streamer, tube,
  type FaceStyle, type HairColors, type Lock,
} from './kit';
import type { HeroId } from './roster';

export interface HeroFrame {
  t: number;
  /** 0 at rest, 1 at full power. Drives the aura and the hand energy. */
  power: number;
  /** Where the hero looks, from -1 to 1 on each axis. */
  look: V2;
  /** `act` throws the sign at the viewer. `rest` keeps the arms down, for demo mode. */
  pose: 'act' | 'rest';
}

const twos = (t: number, fps = 14) => Math.floor(t * fps) / fps;

/** Both arms hanging, for the resting pose. */
function restArms(c: Ctx, fill: string, shade: string, x: number, r: number) {
  mirror(c, () => tube(c, [[x, 300, r], [x + 34, 470, r * 0.95], [x + 40, 660, r * 0.9], [x + 26, 860, r * 0.9]], fill, shade, 7));
}

/* -------------------------------- Oboro -------------------------------- */

const OBORO_FACE: FaceStyle = {
  skin: '#F6D9C6', shade: '#D49AA6', blush: '#F28CA0', iris: '#FFC94A', irisDark: '#9A3D12', brow: '#1D1740', open: 1.06, scowl: 0, mouth: 'smile', lashes: true,
};
const OBORO_HAIR: HairColors = { base: '#2B2460', shade: '#17123A', shine: '#8C7BFF' };
const OBORO_INNER: HairColors = { base: '#F0409A', shade: '#A81766', shine: '#FF9CCB' };
const OBORO_FRINGE: Lock[] = [
  [-128, -70, -86, -128, -122, 74, 14, 5], [-100, -112, -52, -150, -70, 22, 12, 4], [-62, -140, -4, -160, -22, 8, 12, 4],
  [-14, -158, 40, -156, 34, 2, -8, 4], [30, -156, 84, -130, 84, 30, -12, 4], [74, -138, 126, -66, 126, 96, -16, 5],
];

function oboro(c: Ctx, { t, power, look, pose }: HeroFrame) {
  const breath = Math.sin(t * 1.9) * 5;
  // Back hair: a heavy bob with a bright lining that shows when it lifts.
  const lift = 14 + power * 26;
  hair(c, [
    [-60, -60, -130, 20, -236, 214 - lift, 26, 14], [-30, 0, -110, 60, -196, 262 - lift, 22, 14], [60, -60, 130, 20, 232, 222 - lift, -26, 14], [30, 0, 110, 60, 190, 268 - lift, -22, 14],
  ], OBORO_INNER, t, 8);
  hair(c, [
    [-60, -150, -128, 40, -254, 170 - lift, 46, 14], [-90, -40, -134, 90, -210, 236 - lift, 30, 12], [60, -150, 128, 40, 250, 178 - lift, -46, 14], [90, -40, 134, 90, 206, 242 - lift, -30, 12],
  ], OBORO_HAIR, t, 8);

  c.save();
  c.translate(0, breath);
  // White storm coat, open over a black suit.
  streamer(c, -190, 640, 420, 190, 2.55, t, '#EDEAF6', '#8E7FC4', 34);
  streamer(c, 190, 640, 430, 190, 0.5, t + 0.6, '#EDEAF6', '#8E7FC4', 34);
  cel(c, 'M-92,196 C-190,214 -262,250 -282,330 L-250,640 L-270,960 L270,960 L250,640 L282,330 C262,250 190,214 92,196 Z', '#F4F1FB', [
    ['M40,180 L300,180 L300,980 L60,980 C110,760 120,480 40,180 Z', '#B3A6DE'], ['M-290,560 C-230,590 -190,570 -160,520 L-170,700 L-290,700 Z', '#B3A6DE'],
  ], 9);
  cel(c, 'M-70,196 L-96,960 L104,960 L70,196 Z', '#1C1830', [['M10,190 L120,190 L120,970 L30,970 Z', '#0E0B1C']], 7);
  line(c, 'M4,250 L6,960', 4, '#5B4BB0');
  for (let i = 0; i < 4; i++) {
    disc(c, -26, 330 + i * 92, 11, INK);
    disc(c, -26, 330 + i * 92, 7, '#F0C34A');
  }
  // Sash with a crescent clasp.
  cel(c, 'M-250,622 C-100,664 100,664 250,622 L256,690 C110,730 -110,730 -256,690 Z', '#F0409A', [['M40,600 L260,600 L260,740 L20,740 Z', '#A81766']], 8);
  cel(c, 'M-34,640 A44,44 0 1 0 34,640 A34,36 0 1 1 -34,640 Z', '#F0C34A', [], 6);

  if (pose === 'rest') restArms(c, '#F4F1FB', '#B3A6DE', 236, 66);
  else {
    // The far arm holds the coat back.
    tube(c, [[-238, 318, 66], [-330, 460, 62], [-318, 600, 72]], '#F4F1FB', '#B3A6DE', 8);
    tube(c, [[-316, 640, 32], [-280, 690, 34], [-244, 700, 26]], OBORO_FACE.skin, OBORO_FACE.shade, 7);
  }
  // Neck and tall collar.
  cel(c, 'M-46,120 L-54,230 L54,230 L46,120 Z', OBORO_FACE.shade, [], 6);
  mirror(c, () => cel(c, 'M10,252 C40,226 70,190 84,140 L150,166 C150,226 118,300 40,340 Z', '#F4F1FB', [['M70,230 L160,150 L160,310 L30,350 Z', '#B3A6DE']], 8));
  cel(c, 'M-44,214 L44,214 L34,262 L-34,262 Z', '#1C1830', [], 6);
  c.restore();

  c.save();
  c.translate(0, breath * 0.6);
  c.rotate(pose === 'act' ? look.x * 0.04 - 0.05 : 0);
  face(c, OBORO_FACE, t, look, OBORO_FRINGE, power);
  // Moon mark on one cheek.
  c.fillStyle = '#F0409A';
  c.fill(new Path2D(`M${-74 + look.x * 12},70 a17,17 0 1 0 22,14 a14,14 0 1 1 -22,-14 Z`));
  // Side locks frame the jaw at two different lengths.
  hair(c, [[-132, -60, -92, -20, -138, 268, 14, 8], [94, -30, 134, -60, 118, 150, -14, 8]], OBORO_HAIR, t, 7);
  cel(c, 'M-136,-26 C-140,-120 -92,-186 0,-188 C92,-186 140,-120 136,-26 C110,-90 70,-132 0,-136 C-70,-132 -110,-90 -136,-26 Z', OBORO_HAIR.base, [
    ['M20,-190 L150,-190 L150,0 C120,-90 70,-130 20,-136 Z', OBORO_HAIR.shade], ['M-104,-116 C-80,-152 -40,-166 0,-168 L-4,-152 C-40,-150 -74,-136 -94,-106 Z', OBORO_HAIR.shine],
  ], 7);
  hair(c, OBORO_FRINGE, OBORO_HAIR, t, 5);
  // Crescent comb.
  c.save();
  c.translate(112, -146);
  c.rotate(0.5 + Math.sin(t * 2) * 0.03);
  cel(c, 'M-10,-60 A58,58 0 1 0 46,26 A44,46 0 1 1 -10,-60 Z', '#F0C34A', [['M0,0 L60,0 L60,60 L-40,60 Z', '#B9791A']], 7);
  for (let i = 0; i < 2; i++) {
    const s = 14 + Math.sin(t * 3 + i) * 8;
    line(c, `M${20 + i * 22},48 Q${22 + i * 22 + s},84 ${20 + i * 22 + s * 1.6},${112 + i * 14}`, 9);
    line(c, `M${20 + i * 22},48 Q${22 + i * 22 + s},84 ${20 + i * 22 + s * 1.6},${112 + i * 14}`, 4, '#F0409A');
    disc(c, 20 + i * 22 + s * 1.6, 118 + i * 14, 12, INK);
    disc(c, 20 + i * 22 + s * 1.6, 118 + i * 14, 8, '#F0C34A');
  }
  c.restore();
  c.restore();

  if (pose === 'act') {
    c.save();
    c.translate(18 + look.x * 16, 520 + breath * 1.4);
    // Sleeve rushing up from the lower right.
    cel(c, 'M70,360 C190,330 300,180 296,20 L196,-20 C150,20 100,60 -70,96 C-110,180 -60,330 70,360 Z', '#F4F1FB', [['M300,0 C240,120 120,240 -40,250 L60,380 L320,240 Z', '#B3A6DE']], 9);
    cel(c, 'M-84,98 C-40,60 60,60 96,98 C100,150 40,180 0,178 C-50,176 -90,150 -84,98 Z', '#1C1830', [], 8);
    c.rotate(-0.07);
    glow(c, 0, -120, 330 + power * 60, '#A855F7', 0.5 + power * 0.4);
    seal(c, -4, -110, 236 + Math.sin(t * 3) * 5, t * 0.5, '#ffffff', 0.35 + power * 0.6);
    crossedHand(c, OBORO_FACE);
    c.fillStyle = '#ffffff';
    burst(c, -8, -236, 34 + power * 22 * (1 + Math.sin(t * 20) * 0.2), 4, 3, 0.18);
    c.fill();
    c.restore();
  }
}

/* -------------------------------- Hayate ------------------------------- */

const HAYATE_FACE: FaceStyle = {
  skin: '#A9683F', shade: '#74402C', blush: '#D9684A', iris: '#4DF0C8', irisDark: '#0B5B6E', brow: '#2A1712', open: 0.98, scowl: -2, mouth: 'grin', lashes: false,
};
const HAYATE_HAIR: HairColors = { base: '#4A2A20', shade: '#2A1512', shine: '#B8704A' };

/** One rope of hair: a chain of segments with a copper ring near the end. */
function loc(c: Ctx, x: number, y: number, len: number, angle: number, t: number, i: number, r = 17) {
  const pts: [number, number, number][] = [];
  const n = 7;
  let px = x;
  let py = y;
  let a = angle;
  for (let k = 0; k <= n; k++) {
    pts.push([px, py, r * (1 - (k / n) * 0.38)]);
    a += Math.sin(t * 2.6 + i * 1.3 - k * 0.7) * 0.07 + 0.045 * Math.sign(Math.cos(angle)) * (k > 2 ? 1 : 0);
    px += (Math.cos(a) * len) / n;
    py += (Math.sin(a) * len) / n;
  }
  tube(c, pts, HAYATE_HAIR.base, HAYATE_HAIR.shade, 6);
  for (let k = 1; k < n; k++) line(c, `M${pts[k][0] - 9},${pts[k][1] + 5} Q${pts[k][0]},${pts[k][1] - 4} ${pts[k][0] + 9},${pts[k][1] - 7}`, 2.4, HAYATE_HAIR.shine);
  const [ex, ey] = pts[n - 1];
  disc(c, ex, ey, r * 0.95, INK);
  disc(c, ex, ey, r * 0.68, '#FF9A4D');
}

function hayate(c: Ctx, { t, power, look, pose }: HeroFrame) {
  const breath = Math.sin(t * 2.2) * 5;
  const wind = power * 0.12;
  // High tail of locs, thrown back by the wind.
  c.save();
  c.translate(0, breath * 0.6);
  for (let i = 0; i < 9; i++) loc(c, -14 + i * 7, -168, 250 + ((i * 53) % 90), -2.75 + i * 0.27 - wind + Math.sin(t * 1.4 + i) * 0.04, t, i, 18);
  c.restore();
  // Scarf tails.
  streamer(c, -90, 236, 470, 92, 3.0 + wind, t * 1.1, '#FF5A3C', '#B3261E', 44);
  streamer(c, -70, 262, 380, 78, 2.72 + wind, t * 1.1 + 1, '#FF5A3C', '#B3261E', 38);

  c.save();
  c.translate(0, breath);
  // Courier jacket: navy, cream panels, one strap across.
  cel(c, 'M-96,204 C-200,220 -276,262 -292,340 L-244,620 L-230,960 L230,960 L244,620 L292,340 C276,262 200,220 96,204 Z', '#22407E', [
    ['M60,190 L310,190 L310,980 L70,980 C130,760 130,440 60,190 Z', '#14264F'],
  ], 9);
  cel(c, 'M-98,206 C-60,340 -60,340 0,420 C60,340 60,340 98,206 Z', '#FFF3DC', [['M20,200 L110,200 L110,430 L10,430 Z', '#D8BE98']], 7);
  line(c, 'M0,420 L0,960', 7);
  line(c, 'M0,424 L0,960', 3, '#FFF3DC');
  mirror(c, () => {
    cel(c, 'M150,560 L226,540 L232,676 L148,690 Z', '#1B3266', [], 6);
    cel(c, 'M144,548 L232,526 L234,574 L146,594 Z', '#FFF3DC', [], 6);
  });
  cel(c, 'M-250,268 L-196,236 L236,664 L236,744 Z', '#8A4B2A', [['M-250,276 L236,752 L236,712 L-240,262 Z', '#5E2E1A']], 7);
  cel(c, 'M-14,470 L62,452 L84,536 L6,556 Z', '#F0C34A', [['M40,440 L100,440 L100,560 L40,560 Z', '#B9791A']], 6);

  if (pose === 'rest') restArms(c, '#22407E', '#14264F', 244, 68);
  else {
    // The far arm is cocked back, ready to follow.
    tube(c, [[-250, 332, 68], [-356, 440, 62], [-392, 330, 56]], '#22407E', '#14264F', 8);
    tube(c, [[-396, 292, 50], [-400, 268, 48]], '#FFF3DC', '#D8BE98', 7);
    c.save();
    c.translate(-402, 208);
    c.rotate(-0.25);
    c.scale(0.56, 0.56);
    fist(c, HAYATE_FACE);
    c.restore();
  }
  cel(c, 'M-50,120 L-60,230 L60,230 L50,120 Z', HAYATE_FACE.shade, [], 6);
  cel(c, 'M-132,206 C-120,150 -70,170 0,186 C70,170 124,150 134,204 C140,262 70,300 0,302 C-72,300 -142,264 -132,206 Z', '#FF5A3C', [
    ['M10,186 L150,150 L150,310 L-10,310 C50,290 60,230 10,186 Z', '#B3261E'], ['M-126,232 C-70,262 -20,262 40,240 L36,258 C-20,282 -80,278 -124,250 Z', '#B3261E'],
  ], 8);
  c.restore();

  c.save();
  c.translate(0, breath * 0.6);
  c.rotate(pose === 'act' ? look.x * 0.045 + 0.05 : 0);
  mirror(c, () => ear(c, HAYATE_FACE));
  face(c, HAYATE_FACE, t, look, [], power);
  // Freckles.
  c.fillStyle = '#5C2F1E';
  for (const [x, y] of [[-24, 62], [-10, 70], [14, 66], [28, 60], [-36, 72], [38, 72]]) {
    c.beginPath();
    c.arc(x + look.x * 12, y + look.y * 7, 3, 0, TAU);
    c.fill();
  }
  // Short sides, hair pulled up and back.
  cel(c, 'M-118,24 C-134,-60 -112,-176 0,-184 C112,-176 134,-60 118,24 L104,-22 C96,-74 60,-104 0,-106 C-60,-104 -96,-74 -104,-22 Z', HAYATE_HAIR.base, [
    ['M20,-190 L140,-190 L140,40 L104,-22 C96,-74 60,-104 20,-106 Z', HAYATE_HAIR.shade],
  ], 7);
  for (let i = 0; i < 7; i++) {
    const x = -84 + i * 28;
    line(c, `M${x},${-88 - Math.cos((x / 90) * 1.3) * 18} Q${x * 0.6},-150 ${x * 0.12},-182`, 4);
    line(c, `M${x + 6},${-92 - Math.cos((x / 90) * 1.3) * 18} Q${x * 0.6 + 5},-146 ${x * 0.12 + 2},-176`, 2.4, HAYATE_HAIR.shine);
  }
  cel(c, 'M-34,-196 C-30,-216 30,-216 34,-196 L30,-166 C14,-158 -14,-158 -30,-166 Z', '#FF9A4D', [['M6,-220 L40,-220 L40,-150 L6,-150 Z', '#C2571A']], 6);
  // Wind goggles pushed up on the forehead.
  c.save();
  c.translate(look.x * 7, -74 + look.y * 4);
  cel(c, 'M-126,-16 C-60,-44 60,-44 126,-16 L124,12 C60,-14 -60,-14 -124,12 Z', '#8A4B2A', [], 6);
  mirror(c, (s) => {
    cel(c, 'M8,-34 C34,-50 84,-46 98,-22 C104,8 82,32 52,32 C22,32 4,8 8,-34 Z', '#F0C34A', [['M60,-60 L110,-60 L110,40 L40,40 Z', '#B9791A']], 6);
    cel(c, 'M22,-24 C40,-36 74,-34 84,-16 C88,6 72,20 52,20 C32,20 18,4 22,-24 Z', '#00C2E8', [[s > 0 ? 'M20,0 L90,-10 L90,30 L20,30 Z' : 'M20,4 L90,4 L90,30 L20,30 Z', '#0077A8'], ['M34,-24 L48,-28 L36,2 L28,0 Z M56,-30 L62,-30 L48,8 L44,6 Z', '#D6FBFF']], 5);
  });
  c.restore();
  c.restore();

  if (pose === 'act') {
    c.save();
    c.translate(222 + look.x * 22, 420 + breath * 1.6);
    // Foreshortened sleeve: shoulder behind, cuff in front.
    tube(c, [[10, -70, 70], [30, 30, 104], [24, 84, 112]], '#22407E', '#14264F', 9);
    tube(c, [[20, 88, 100], [14, 100, 100]], '#FFF3DC', '#D8BE98', 8);
    const tt = twos(t, 18);
    for (let i = 0; i < 5; i++) {
      const k = (tt * 0.9 + i / 5) % 1;
      const r = 190 + k * 260;
      swoosh(c, 0, 0, r, k * 4 + i * 1.5, 2.4, 40 * (1 - k), INK, { flat: 0.8, tilt: -0.3, grow: 0.12 });
      swoosh(c, 0, 0, r, k * 4 + i * 1.5, 2.4, 26 * (1 - k), i % 2 ? '#ffffff' : '#00E5FF', { flat: 0.8, tilt: -0.3, grow: 0.12 });
    }
    c.rotate(0.12);
    c.scale(1.16, 1.16);
    openHand(c, HAYATE_FACE);
    // Paper cranes circle the open palm.
    const pal = { main: '#00E5FF', accent: '#0A7BE0', core: '#ffffff' };
    glow(c, 0, 0, 150 + power * 60, '#00E5FF', 0.7);
    for (const near of [false, true]) flock(c, 0, 0, 104 + power * 34, tt * 0.8, 11, 62, near, pal);
    c.restore();
  }
}

/* --------------------------------- Kaji -------------------------------- */

const KAJI_FACE: FaceStyle = {
  skin: '#F0BE93', shade: '#C67C5E', blush: '#F0764A', iris: '#FF8A1F', irisDark: '#8A1E08', brow: '#5E1A10', open: 1, scowl: 5, mouth: 'shout', lashes: true,
};
const KAJI_HAIR: HairColors = { base: '#C2391F', shade: '#7D1A18', shine: '#FF8E4A' };
const KAJI_FRINGE: Lock[] = [
  [-40, -168, 30, -176, -128, 26, 40, 7], [-10, -174, 60, -170, -62, -8, 34, 5], [40, -174, 104, -138, 128, 14, -30, 7], [20, -178, 78, -164, 78, -32, -22, 5],
];

function kaji(c: Ctx, { t, power, look, pose }: HeroFrame) {
  const breath = Math.sin(t * 2.6) * 6;
  const heat = 0.5 + 0.5 * Math.sin(t * 7);
  // Loose crown of hair, pushed upward by the heat.
  c.save();
  c.translate(0, breath * 0.6);
  hair(c, [
    [-60, -120, -116, -20, -214, -96, 20, 12], [-50, -150, -110, -70, -196, -196, 24, 14], [-10, -160, -80, -120, -118, -276, 20, 16], [40, -160, -30, -160, 4, -300, 14, 18],
    [90, -120, 20, -160, 128, -268, -18, 16], [110, -70, 50, -150, 204, -184, -24, 14], [116, -20, 60, -120, 214, -84, -20, 12],
  ], KAJI_HAIR, t * 1.5, 8);
  c.restore();

  c.save();
  c.translate(0, breath);
  // Broad shoulders, sleeveless teal work suit, leather apron.
  cel(c, 'M-100,196 C-210,206 -300,250 -318,340 C-300,430 -262,480 -236,520 L-220,960 L220,960 L236,520 C262,480 300,430 318,340 C300,250 210,206 100,196 Z', KAJI_FACE.skin, [
    ['M80,180 L330,180 L330,980 L120,980 C170,700 160,400 80,180 Z', KAJI_FACE.shade],
  ], 9);
  cel(c, 'M-126,200 C-150,300 -200,400 -238,470 L-224,960 L224,960 L238,470 C200,400 150,300 126,200 C80,270 -80,270 -126,200 Z', '#0F6B74', [
    ['M60,190 L260,190 L260,980 L80,980 C130,760 140,460 60,190 Z', '#084049'],
  ], 8);
  cel(c, 'M-128,380 C-60,400 60,400 128,380 C150,520 190,600 200,960 L-200,960 C-190,600 -150,520 -128,380 Z', '#7B4628', [
    ['M40,370 L220,370 L220,980 L60,980 C100,760 90,560 40,370 Z', '#4E2817'],
  ], 8);
  mirror(c, () => {
    cel(c, 'M96,196 L144,200 L128,394 L86,392 Z', '#4E2817', [], 6);
    disc(c, 106, 398, 19, INK);
    disc(c, 106, 398, 13, '#F0C34A');
  });
  // Hammer brand glowing on the apron.
  c.save();
  c.translate(0, 560);
  glow(c, 0, 0, 130, '#FF7A00', 0.35 + power * 0.45 * heat);
  cel(c, 'M-62,-46 L62,-46 L62,0 L20,0 L16,84 L-16,84 L-20,0 L-62,0 Z', power > 0.5 ? '#FFB340' : '#E0702A', [['M10,-50 L70,-50 L70,90 L10,90 Z', '#C2391F']], 6);
  c.restore();

  const gauntlet = (x: number, y: number, a: number, k: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(k, k);
    cel(c, 'M-92,70 L-112,230 L112,230 L92,70 Z', '#4A4F63', [['M20,60 L130,60 L130,240 L30,240 Z', '#2A2D3D']], 9);
    cel(c, 'M-106,54 C-40,84 40,84 106,54 L110,112 C40,142 -40,142 -110,112 Z', '#6D748F', [['M30,50 L120,50 L120,150 L30,150 Z', '#3E4358']], 8);
    line(c, 'M-104,170 C-40,196 40,196 104,170', 13);
    line(c, 'M-104,170 C-40,196 40,196 104,170', 6, power > 0.4 ? '#FFD600' : '#FF7A00');
    fist(c, KAJI_FACE);
    c.restore();
  };
  if (pose === 'rest') restArms(c, KAJI_FACE.skin, KAJI_FACE.shade, 262, 72);
  else {
    tube(c, [[-276, 334, 82], [-372, 474, 74], [-352, 560, 60]], KAJI_FACE.skin, KAJI_FACE.shade, 9);
    gauntlet(-330, 420, 0.12, 0.92);
  }
  // Neck, bandage collar.
  cel(c, 'M-60,110 L-78,232 C-30,262 30,262 78,232 L60,110 Z', KAJI_FACE.shade, [], 7);
  cel(c, 'M-78,196 C-30,226 30,226 78,196 L88,232 C30,266 -30,266 -88,232 Z', '#FFF3DC', [['M20,190 L100,190 L100,270 L20,270 Z', '#D8BE98']], 7);
  // Braid over one shoulder, with a hot tip.
  for (let i = 0; i < 6; i++) {
    const u = i / 5;
    const x = -118 - Math.sin(u * 2.4) * 62 + Math.sin(t * 2.2 - u * 3) * 10 * u;
    const y = 150 + u * 340;
    const r = 50 - u * 12;
    c.save();
    c.translate(x, y);
    c.rotate(i % 2 ? 0.55 : -0.55);
    cel(c, 'M0,-52 C40,-40 46,30 0,56 C-46,30 -40,-40 0,-52 Z', KAJI_HAIR.base, [['M4,-60 L60,-60 L60,60 L0,60 C20,20 20,-20 4,-60 Z', KAJI_HAIR.shade], ['M-24,-20 L-12,-30 L-16,6 L-26,10 Z', KAJI_HAIR.shine]], 7 * (50 / r) * 0.9);
    c.restore();
  }
  const bx = -118 - Math.sin(2.4) * 62 + Math.sin(t * 2.2 - 3) * 10;
  cel(c, `M${bx - 34},520 L${bx + 34},520 L${bx + 30},556 L${bx - 30},556 Z`, '#F0C34A', [], 6);
  hair(c, [[bx - 28, 556, bx + 6, 556, bx - 34, 650, 8, 10], [bx + 28, 556, bx - 6, 556, bx + 40, 644, -8, 10], [bx - 16, 556, bx + 18, 556, bx + 4, 680, 4, 12]], { base: '#FF9A2E', shade: '#E0502A', shine: '#FFE27A' }, t * 2, 6);
  c.restore();

  c.save();
  c.translate(0, breath * 0.6);
  c.rotate(pose === 'act' ? look.x * 0.045 - 0.03 : 0);
  mirror(c, () => ear(c, KAJI_FACE));
  face(c, KAJI_FACE, t, look, KAJI_FRINGE, power);
  // Plaster across the nose.
  c.save();
  c.translate(2 + look.x * 13, 50 + look.y * 7);
  c.rotate(-0.08);
  cel(c, 'M-30,-9 L30,-9 L30,11 L-30,11 Z', '#FFF3DC', [], 4);
  c.restore();
  cel(c, 'M-118,10 C-136,-90 -100,-184 0,-190 C100,-184 136,-90 118,10 C112,-60 70,-128 0,-132 C-70,-128 -112,-60 -118,10 Z', KAJI_HAIR.base, [
    ['M30,-200 L140,-200 L140,20 C112,-60 70,-128 30,-132 Z', KAJI_HAIR.shade],
  ], 7);
  hair(c, KAJI_FRINGE, KAJI_HAIR, t, 6);
  cel(c, 'M-122,-62 C-60,-116 60,-116 122,-62 L126,-28 C60,-84 -60,-84 -126,-28 Z', '#0F6B74', [['M30,-120 L140,-120 L140,-20 C100,-60 60,-80 30,-82 Z', '#084049']], 6);
  c.restore();

  if (pose === 'act') {
    c.save();
    c.translate(196 + look.x * 24, 500 + breath * 1.8);
    tube(c, [[84, -176, 84], [118, -40, 96]], KAJI_FACE.skin, KAJI_FACE.shade, 9);
    const tt = twos(t, 14);
    // Sparks and flame jets leave the gauntlet.
    glow(c, 0, 0, 420, '#FF7A00', 0.45 + power * 0.4);
    for (const [fill, k] of [[INK, 1.1], ['#E8381A', 1], ['#FF9100', 0.76], ['#FFE84A', 0.48]] as const) {
      for (let i = 0; i < 13; i++) {
        const rnd = seeded(i * 7 + 3);
        const a = -2.9 + (i / 12) * 2.7;
        const len = (190 + rnd() * 130 + 60 * Math.sin(tt * 11 + i * 2)) * k * (0.6 + power * 0.55);
        lick(c, Math.cos(a) * 70, Math.sin(a) * 60 + 20, a, len, 84 * k, Math.sin(tt * 9 + i) * 26, fill);
      }
    }
    gauntlet(0, 0, -0.16, 1.42);
    c.restore();
  }
}

/* -------------------------------- Shared ------------------------------- */

const DRAW: Record<HeroId, (c: Ctx, f: HeroFrame) => void> = { oboro, hayate, kaji };

const AURA: Record<HeroId, [string, string, string]> = {
  oboro: ['#5B13B8', '#A855F7', '#F0409A'], hayate: ['#0A5FBF', '#00B8E6', '#D6FBFF'], kaji: ['#C2391F', '#FF9100', '#FFE84A'],
};

/** The energy behind a hero, in the same units as the body. Each hero's aura moves in its own way. */
export function drawAura(c: Ctx, id: HeroId, { t, power }: HeroFrame) {
  if (power < 0.02) return;
  const tt = twos(t, 14);
  const [dark, main, light] = AURA[id];
  c.save();
  c.globalAlpha = Math.min(1, power * 1.4);
  if (id === 'hayate') {
    for (let i = 0; i < 9; i++) {
      const rnd = seeded(i + 4);
      const r = 330 + i * 46;
      const from = tt * (2.6 + rnd()) + i * 2.1;
      const sweep = 1.3 + rnd() * 1.3;
      swoosh(c, 0, 300, r * power, from, sweep, 62, INK, { flat: 0.8, tilt: -0.2, grow: 0.08 });
      swoosh(c, 0, 300, r * power, from, sweep, 46, [dark, main, light][i % 3], { flat: 0.8, tilt: -0.2, grow: 0.08 });
    }
  } else if (id === 'kaji') {
    for (const [fill, k] of [[INK, 1.06], [dark, 1], [main, 0.82], [light, 0.58]] as const) {
      for (let i = 0; i < 23; i++) {
        const rnd = seeded(i * 3 + 1);
        const u = (i / 22) * 2 - 1;
        const rise = (tt * (1 + rnd() * 0.8) + rnd()) % 1;
        const len = (250 + rnd() * 270) * (0.55 + Math.sin(rise * Math.PI) * 0.7) * k * power;
        const x = u * 330 * (0.4 + k * 0.6);
        const y = 760 - Math.sqrt(1 - u * u) * 820 * k;
        lick(c, x, y + len * 0.3, -Math.PI / 2 + u * 0.42, len, 150 * k, -u * 60 + Math.sin(tt * 9 + i) * 34, fill);
      }
      c.fillStyle = fill;
      c.beginPath();
      c.ellipse(0, 760, 340 * k, 830 * k, 0, 0, TAU);
      c.fill();
    }
  } else {
    glow(c, 0, 200, 760, main, 0.7);
    for (let i = 0; i < 12; i++) {
      const rnd = seeded(i + 12);
      const from = tt * (0.9 + rnd() * 0.8) + rnd() * TAU;
      const r = (380 + rnd() * 170) * easeOut(power);
      swoosh(c, 0, 160, r, from, 1.2 + rnd() * 1.4, 60, INK, { grow: 0.06 });
      swoosh(c, 0, 160, r, from, 1.2 + rnd() * 1.4, 42, [dark, light, main][i % 3], { grow: 0.06 });
    }
    disc(c, 0, 160, 372 * easeOut(power), INK);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 8;
    c.beginPath();
    c.arc(0, 160, 372 * easeOut(power), 0, TAU);
    c.stroke();
    const step = Math.floor(t * 9);
    for (let i = 0; i < 3; i++) {
      const a = seeded(step * 3 + i)() * TAU;
      lightning(c, { x: Math.cos(a) * 372, y: 160 + Math.sin(a) * 372 }, { x: Math.cos(a + 0.4) * 640, y: 160 + Math.sin(a + 0.4) * 640 }, { spread: 70, width: 7, color: main, seed: step * 5 + i, branches: 2, ink: rgba(INK, 0.6) });
    }
  }
  c.restore();
}

export function drawHero(c: Ctx, id: HeroId, f: HeroFrame) {
  c.save();
  DRAW[id](c, f);
  c.restore();
}
