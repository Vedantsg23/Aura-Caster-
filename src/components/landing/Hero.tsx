import { AnimatePresence, motion } from 'framer-motion';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { HEROES } from '../../heroes/roster';
import { Corners, Icon, SPRING } from '../ui';
import { modeLink } from './openMode';

const HeroStage = lazy(() => import('./HeroStage'));
const REPO = 'https://github.com/Vedantsg23/Aura-Caster-';

export function Hero() {
  const [active, setActive] = useState(1);
  const [ready, setReady] = useState(false);
  const touched = useRef(false);
  const drag = useRef<number | null>(null);
  const f = HEROES[active];
  const n = HEROES.length;
  const go = (step: number) => {
    touched.current = true;
    setActive((a) => (a + step + n) % n);
  };

  // The line-up introduces itself until somebody takes over.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => {
      if (!touched.current && !document.hidden && scrollY < innerHeight / 2) setActive((a) => (a + 1) % n);
    }, 5200);
    return () => clearInterval(t);
  }, [n]);

  return (
    <motion.section
      className="relative h-[100svh] min-h-[620px] overflow-hidden text-ink"
      initial={false} animate={{ backgroundColor: f.color }} transition={{ duration: 0.5 }}
      onPointerDown={(e) => (drag.current = e.clientX)}
      onPointerUp={(e) => {
        const d = drag.current === null ? 0 : e.clientX - drag.current;
        drag.current = null;
        if (Math.abs(d) > 50) go(d > 0 ? -1 : 1);
      }}
      style={{ touchAction: 'pan-y' }}
    >
      {/* Halftone sun and structural lines */}
      <motion.div aria-hidden initial={false} animate={{ backgroundColor: f.deep }} transition={{ duration: 0.5 }}
        className="absolute left-1/2 top-[45%] aspect-square w-[min(78vh,96vw)] -translate-x-1/2 -translate-y-1/2 rounded-full" />
      <div aria-hidden className="absolute inset-0 opacity-25" style={{ backgroundImage: 'radial-gradient(#0A0A0C 26%, transparent 28%)', backgroundSize: '12px 12px', maskImage: 'linear-gradient(to top, #000, transparent 55%)' }} />
      <div aria-hidden className="absolute inset-0 grid grid-cols-4">
        {[0, 1, 2, 3].map((i) => <span key={i} className="border-r border-ink/20 last:border-0" />)}
      </div>

      <div className="pointer-events-none absolute inset-0">
        <Suspense fallback={null}>
          <HeroStage active={active} onReady={() => setReady(true)} />
        </Suspense>
        <motion.div initial={false} animate={{ opacity: ready ? 0 : 1 }} className="absolute inset-0 grid place-items-center">
          <span className="readout rounded-full bg-ink px-4 py-2 text-bone">SUMMONING…</span>
        </motion.div>
      </div>

      {/* The h1 spans the full width, in front of the hero */}
      <h1 className="pointer-events-none absolute inset-x-0 bottom-[0.02em] select-none whitespace-nowrap text-center font-display text-[8.3vw] font-extrabold leading-[0.8] tracking-[-0.05em] text-bone"
        style={{ WebkitTextStroke: '0.17em #0A0A0C', paintOrder: 'stroke fill' }}>
        AURA CASTER
      </h1>

      <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 p-4 sm:p-6">
        <span className="font-kanji text-2xl leading-none" aria-hidden>術</span>
        <nav aria-label="Main" className="flex rounded-full bg-ink p-1 text-[14px] font-medium text-bone">
          {[['Modes', '#modes'], ['Signs', '#signs'], ['Ultimates', '#ultimates']].map(([t, h]) => (
            <a key={h} href={h} className="rounded-full px-3.5 py-2 transition-colors hover:bg-bone hover:text-ink sm:px-5">{t}</a>
          ))}
        </nav>
        <a href={REPO} className="hidden rounded-full bg-ink px-5 py-3 text-[14px] font-medium text-bone transition-colors hover:bg-bone hover:text-ink sm:block">GitHub</a>
        <span className="w-6 sm:hidden" />
      </header>

      <div className="absolute left-4 top-[15%] z-10 max-w-[17rem] sm:left-6 sm:top-[17%] sm:max-w-xs">
        {/* A manga caption: ink behind every line keeps it readable over any aura */}
        <p className="text-[clamp(1.1rem,1.7vw,1.5rem)] font-medium leading-[1.42] tracking-[-0.02em] text-bone">
          <span className="box-decoration-clone bg-ink px-2 py-1">Make the hand sign. Your webcam casts the technique.</span>
        </p>
        <motion.a {...modeLink('solo')} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} transition={SPRING}
          className="mt-5 inline-flex h-14 items-center gap-4 rounded-full bg-ink pl-6 pr-2 font-semibold text-bone">
          Start casting
          <motion.span initial={false} animate={{ backgroundColor: f.color }} className="grid h-10 w-10 place-items-center rounded-full text-ink"><Icon name="camera" /></motion.span>
        </motion.a>
        <motion.a {...modeLink('quest')} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} transition={SPRING}
          className="mt-2.5 flex h-14 w-fit items-center gap-4 rounded-full bg-bone pl-6 pr-2 font-semibold text-ink">
          Play the 3D quest
          <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-bone"><Icon name="arrow" /></span>
        </motion.a>
      </div>

      {/* Hero card and controls */}
      <div className="absolute inset-x-4 bottom-[calc(9vw+14px)] z-10 flex items-end justify-between gap-4 sm:inset-x-6">
        <div className="min-w-0 max-w-[16rem]" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={f.id} initial={{ y: 26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -26, opacity: 0 }} className="relative bg-ink p-4 text-bone">
              <Corners className="text-ink" />
              <p className="flex items-center justify-between gap-4"><span className="display text-[1.7rem]">{f.name}</span><span aria-hidden className="font-kanji text-3xl leading-none" style={{ color: f.color }}>{f.kanji}</span></p>
              <p className="mt-1.5 text-[15px] leading-snug">{f.line}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex shrink-0 gap-2">
          {([[-1, 'back', 'Previous hero'], [1, 'arrow', 'Next hero']] as const).map(([d, icon, label]) => (
            <motion.button key={d} type="button" whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.86, x: d * 8 }} transition={SPRING} onClick={() => go(d)} aria-label={label}
              className="grid h-13 w-13 place-items-center rounded-full bg-ink text-bone">
              <Icon name={icon} size={22} />
            </motion.button>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
