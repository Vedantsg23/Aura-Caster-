import { motion } from 'framer-motion';
import { useState } from 'react';
import { MODES } from '../../data/modes';
import { Icon } from '../ui';
import { modeLink } from './openMode';

/** Five doors. The open one shows the mode itself. Each opens in its own window. */
export function Modes() {
  const [open, setOpen] = useState(1);
  return (
    <section id="modes" className="bg-ink px-4 pb-24 pt-24 sm:px-6 sm:pt-32">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <h2 className="display text-[clamp(2.8rem,8vw,7.5rem)]">Five windows</h2>
        <p className="max-w-xs text-lg leading-snug text-ash">Every mode opens in its own window. Keep the Dojo beside the Arena if you like.</p>
      </div>
      <div className="flex flex-col gap-2 lg:h-[600px] lg:flex-row">
        {MODES.map((m, i) => {
          const on = i === open;
          return (
            <motion.a key={m.id} {...modeLink(m.id)} onPointerEnter={() => setOpen(i)} onFocus={() => setOpen(i)} initial={false}
              animate={{ flexGrow: on ? 5 : 1 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              className="group relative flex min-h-[300px] basis-0 flex-col justify-between overflow-hidden rounded-[28px] p-5 text-ink sm:p-6" style={{ background: m.color }}>
              <img src={`/media/mode-${m.id}.jpg`} alt="" loading="lazy" className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${on ? 'opacity-100' : 'opacity-0 max-lg:opacity-100'}`} />
              <div aria-hidden className={`absolute inset-0 transition-opacity duration-300 ${on ? 'opacity-100' : 'opacity-0 max-lg:opacity-100'}`} style={{ background: `linear-gradient(to top, ${m.color} 6%, color-mix(in srgb, ${m.color} 82%, transparent) 26%, transparent 58%)` }} />
              <span aria-hidden className={`relative font-kanji text-[92px] leading-none transition-opacity ${on ? 'lg:opacity-0' : ''} max-lg:text-bone`}>{m.kanji}</span>
              <div className="relative flex items-end justify-between gap-4">
                <div className={on ? '' : 'lg:[writing-mode:vertical-rl] lg:rotate-180'}>
                  <h3 className={`display whitespace-nowrap ${on ? 'text-[clamp(2.2rem,4.4vw,4.2rem)]' : 'text-[clamp(2.2rem,3vw,2.8rem)]'}`}>{m.name}</h3>
                  <p className={`mt-2 max-w-md text-[17px] font-medium leading-snug ${on ? '' : 'lg:hidden'}`}>{m.line}</p>
                </div>
                <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full bg-ink text-bone transition-transform group-hover:-rotate-45 ${on ? '' : 'lg:hidden'}`}><Icon name="arrow" size={24} /></span>
              </div>
            </motion.a>
          );
        })}
      </div>
    </section>
  );
}
