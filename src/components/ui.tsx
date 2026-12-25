/** Small shared pieces: springy buttons, crosshair corners, icons and hand-sign drawings. */
import { motion, useMotionValue, useSpring, type HTMLMotionProps } from 'framer-motion';
import { useMemo, type ReactNode } from 'react';
import { DEMO_MOVES, moveDemoHand, newDemoHand, toHand, type DemoStep } from '../engine/demoHands';

export const SPRING = { type: 'spring', stiffness: 400, damping: 25 } as const;

/** A technique's colour, lightened when black text on it would be hard to read. */
export function plate(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return light < 0.24 ? `color-mix(in srgb, ${hex} ${light < 0.12 ? 62 : 78}%, white)` : hex;
}

/** Button that leans toward the pointer. */
export function Magnetic({ children, strength = 0.28, className, ...rest }: HTMLMotionProps<'button'> & { strength?: number; children: ReactNode }) {
  const x = useSpring(useMotionValue(0), SPRING);
  const y = useSpring(useMotionValue(0), SPRING);
  return (
    <motion.button
      type="button"
      style={{ x, y }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left - r.width / 2) * strength);
        y.set((e.clientY - r.top - r.height / 2) * strength);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
      whileTap={{ scale: 0.94 }}
      className={className}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

/** Corner reticles for a framed area. */
export function Corners({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 ${className}`}>
      {['-left-[6px] -top-[6px]', '-right-[6px] -top-[6px]', '-left-[6px] -bottom-[6px]', '-right-[6px] -bottom-[6px]'].map((c) => (
        <svg key={c} width="13" height="13" className={`absolute ${c}`}>
          <path d="M6.5 0v13M0 6.5h13" stroke="currentColor" strokeWidth="1" />
        </svg>
      ))}
    </div>
  );
}

const CHAINS = [[0, 1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

/** Line drawing of a built-in sign, made from the same landmarks the classifier reads. */
export function SignGlyph({ id, className, stroke = 'currentColor', fill = 'var(--color-ink)', star = stroke, part = 0 }: { id: string; className?: string; stroke?: string; fill?: string; star?: string; /** 1 shows the finishing move of a sign that has one. */ part?: number }) {
  const hands = useMemo(() => {
    const step: DemoStep | undefined = DEMO_MOVES[id]?.[part];
    if (!step) return [];
    const two = step.hands === 2;
    return (two ? [0, 1] : [0]).map((i) => {
      const h = newDemoHand(i, 0, 0, i === 1);
      const x = two ? (i ? 0.27 : -0.27) : 0;
      for (let k = 0; k < 60; k++) moveDemoHand(h, { x, y: 0, rot: (i ? -1 : 1) * step.rot, size: two ? 0.3 : 0.4, pose: step.pose }, 0.1);
      return toHand(h);
    });
  }, [id, part]);
  if (!hands.length) {
    return (
      <svg viewBox="-50 -50 100 100" className={className} aria-hidden>
        <path d="M0 -34 L9 -9 L34 0 L9 9 L0 34 L-9 9 L-34 0 L-9 -9 Z" fill={star} />
      </svg>
    );
  }
  const p = (h: (typeof hands)[number], i: number) => `${(h.pts[i].x * 100).toFixed(1)} ${(h.pts[i].y * 100).toFixed(1)}`;
  const w = hands.length === 2 ? 6 : 7.6;
  return (
    <svg viewBox="-62 -62 124 116" className={className} aria-hidden>
      {hands.map((h) => {
        const depth = (c: number[]) => c.reduce((n, i) => n + h.pts[i].z, 0);
        const palm = `M${[0, 1, 5, 9, 13, 17].map((i) => p(h, i)).join('L')}Z`;
        return (
          <g key={h.id} strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d={palm} stroke={stroke} strokeWidth={w + 3} />
            <path d={palm} stroke={fill} strokeWidth={w} fill={fill} />
            {[...CHAINS].sort((a, b) => depth(b) - depth(a)).map((c) => (
              <g key={c[0]}>
                <path d={`M${c.map((i) => p(h, i)).join('L')}`} stroke={stroke} strokeWidth={w + 3} />
                <path d={`M${c.map((i) => p(h, i)).join('L')}`} stroke={fill} strokeWidth={w} />
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

const PATHS = {
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
  bones: 'M12 20v-6M12 14l-5-4M12 14l0-8M12 14l5-4M7 10L6 5M17 10l1-5M12 20.5a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z',
  mic: 'M12 14.5a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 11.5a6 6 0 0 0 12 0M12 17.5V21',
  music: 'M9 18V6l11-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  close: 'M6 6l12 12M18 6L6 18',
  hand: 'M8 13V6.5a1.5 1.5 0 0 1 3 0V11m0-5.5v-1a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6 7s-5-1.5-7-5l-1.200-2.300a1.5 1.5 0 0 1 2.600-1.5L8 14',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  redo: 'M5 12a7 7 0 1 1 2.5 5.400M5 19v-5h5',
  book: 'M12 6.5C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500v13',
  dummy: 'M12 9.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM5 12h14M9 12v6h6v-6M12 18v3.500M8.500 21.500h7',
  check: 'M5 13l4.500 4.500L19 7',
  scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16',
  walk: 'M13 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM12.5 8l-3 5 4 3v5.500M9.500 13L7 21M12.500 8l3 3.500h3M12.500 8L8 9.500 6.500 13',
  centre: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
