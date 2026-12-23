/** Full-frame lettering for big moments: ultimates, clashes, K.O. and combos. */
import { AnimatePresence, motion } from 'framer-motion';
import type { Banner } from '../../engine/castSession';

export function BannerSlam({ banner }: { banner: Banner | null }) {
  const quiet = banner?.kind === 'info';
  const huge = banner?.kind === 'ko' || banner?.kind === 'fight';
  return (
    <div aria-live="polite" className={`pointer-events-none absolute inset-x-0 z-20 grid place-items-center ${quiet ? 'top-[24%]' : huge ? 'inset-y-0' : 'top-[15%]'}`}>
      <AnimatePresence mode="popLayout">
        {banner && (
          <motion.div
            key={banner.key}
            initial={{ scale: quiet ? 0.7 : 3, rotate: quiet ? 0 : -14, opacity: 0 }}
            animate={{ scale: 1, rotate: quiet ? 0 : -4, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0, y: -40 }}
            transition={{ type: 'spring', stiffness: 520, damping: 24 }}
            className="flex flex-col items-center gap-2 px-4 text-center"
          >
            <span
              className={`block font-kanji uppercase leading-[0.95] ${quiet ? 'text-3xl' : huge ? 'text-[clamp(5rem,20vw,16rem)]' : 'text-[clamp(2rem,6.4vw,6rem)]'}`}
              style={{ color: banner.color, WebkitTextStroke: quiet ? '6px #0A0A0C' : '14px #0A0A0C', paintOrder: 'stroke fill' }}
            >
              {banner.text}
            </span>
            {banner.sub && <span className="readout rounded-full bg-ink px-4 py-1.5 text-[13px] text-bone">{banner.sub}</span>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
