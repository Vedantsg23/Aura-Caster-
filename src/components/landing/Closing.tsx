import { motion } from 'framer-motion';
import { Icon } from '../ui';
import { modeLink } from './openMode';

/** Printed souvenirs, then the last call and the small print. */
export function Closing() {
  return (
    <>
      <section className="relative overflow-hidden bg-forge px-4 py-24 text-ink sm:px-6 sm:py-32">
        <div aria-hidden className="absolute inset-0 opacity-25" style={{ backgroundImage: 'radial-gradient(#0A0A0C 26%, transparent 28%)', backgroundSize: '14px 14px', maskImage: 'linear-gradient(115deg, transparent 30%, #000)' }} />
        <div className="relative grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div>
            <h2 className="display text-[clamp(2.8rem,7vw,6.5rem)]">Leave with the page</h2>
            <p className="mt-6 max-w-sm text-xl leading-snug">Any cast can be inked as a manga panel. Pick black and white or full color, wide or story size, then save or copy it.</p>
          </div>
          <div className="relative min-h-[320px] sm:min-h-[460px]">
            <motion.img src="/media/panel-wide.jpg" alt="Exported manga panel in black and white with colored energy" loading="lazy" initial={{ rotate: -14, x: -60, opacity: 0 }} whileInView={{ rotate: -5, x: 0, opacity: 1 }} viewport={{ once: true, amount: 0.3 }} whileHover={{ rotate: 0, scale: 1.03 }} className="absolute left-0 top-[8%] w-[78%] shadow-[14px_14px_0_#0A0A0C]" />
            <motion.img src="/media/panel-story.jpg" alt="Exported manga panel in color, story size" loading="lazy" initial={{ rotate: 18, x: 80, opacity: 0 }} whileInView={{ rotate: 6, x: 0, opacity: 1 }} viewport={{ once: true, amount: 0.3 }} transition={{ delay: 0.12 }} whileHover={{ rotate: 0, scale: 1.03 }} className="absolute right-[3%] top-0 w-[31%] shadow-[14px_14px_0_#0A0A0C]" />
          </div>
        </div>
      </section>
      <footer className="bg-ink px-4 pb-8 pt-24 sm:px-6">
        <a {...modeLink('solo')} className="group flex items-center justify-between gap-6">
          <span className="display whitespace-nowrap text-[clamp(1.9rem,7.8vw,10rem)] transition-colors group-hover:text-dojo">Raise a hand</span>
          <span className="grid h-[clamp(3rem,7vw,7rem)] w-[clamp(3rem,7vw,7rem)] shrink-0 place-items-center rounded-full bg-dojo text-ink transition-transform duration-300 group-hover:-rotate-45"><Icon name="arrow" size={44} /></span>
        </a>
        <div className="mt-20 grid gap-6 border-t border-white/15 pt-6 text-[15px] leading-snug text-ash sm:grid-cols-3">
          <p>Hand tracking runs on your device. Your video is never uploaded. Chant Boost is off until you turn it on, because some browsers send speech to their maker to recognize it.</p>
          <p>A fan project, not affiliated with or endorsed by the owners of Jujutsu Kaisen, Naruto, Dragon Ball or One Piece. Technique names belong to their creators and publishers. Oboro, Hayate, Kaji, Moku and Dondaru are original characters, and every effect is drawn in code.</p>
          <p className="sm:text-right"><a className="text-bone underline underline-offset-4" href="https://github.com/Vedantsg23/Aura-Caster-">Source on GitHub</a><br />Contains flashing effects. They are toned down when your system asks for reduced motion.</p>
        </div>
      </footer>
    </>
  );
}
