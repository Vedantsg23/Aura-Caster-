import { AnimatePresence, motion } from 'framer-motion';
import { POWERS } from '../../data/presets';
import type { View } from '../../engine/castSession';
import { SignGlyph } from '../ui';

const HEAD = { try: 'Try', fix: 'Almost', hold: 'Hold' } as const;

/** Shows the sign being read as it locks in, or the one thing to change when it is close. */
export function SignCoach({ view }: { view: View }) {
  const c = view.coach;
  const power = c && [...POWERS, ...view.pack.powers].find((p) => p.id === c.powerId);
  return (
    <div className="pointer-events-none absolute bottom-40 left-3 z-10" aria-live="polite">
      <AnimatePresence mode="popLayout">
        {c && power && (
          <motion.div key={power.id} initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }}
            className="glass relative flex w-[min(330px,80vw)] items-center gap-3 overflow-hidden rounded-3xl p-3 pr-5 text-bone">
            <span aria-hidden className="absolute inset-0 origin-left transition-transform duration-100 ease-linear" style={{ background: power.palette.main, opacity: 0.55, transform: `scaleX(${c.state === 'hold' ? view.charge[0] : 0})` }} />
            <SignGlyph id={power.id} className="relative h-20 w-24 shrink-0" stroke="#0A0A0C" fill={power.palette.main} />
            <span className="relative">
              <span className="block text-lg font-semibold leading-tight">{HEAD[c.state]} {power.name}</span>
              {c.state !== 'hold' && <span className="mt-1 block text-[15px] leading-snug text-bone/80">{c.tip}</span>}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
