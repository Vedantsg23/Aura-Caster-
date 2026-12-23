import { motion } from 'framer-motion';
import { useState } from 'react';
import { COMBOS, SCHOOLS, STYLES } from '../../data/presets';
import type { School } from '../../engine/types';
import { ComboHow } from '../HowTo';
import { plate, SignGlyph, SPRING } from '../ui';
import { Clip } from './Clip';

const LISTED = COMBOS.filter((c) => !c.secret);
const TABS: (School | 'ALL')[] = ['ALL', 'VEIL', 'GALE', 'FORGE'];

/** Every chain on a wall of cards. Pointing at one plays it, and opening one shows how to do it. */
export function Ultimates() {
  const [tab, setTab] = useState<School | 'ALL'>('ALL');
  const [hover, setHover] = useState('');
  const [open, setOpen] = useState('u-night');
  return (
    <section id="ultimates" className="bg-ink px-2 pb-24 pt-24 sm:px-3 sm:pt-32">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-6 px-2 sm:px-3">
        <h2 className="display text-balance text-[clamp(2.8rem,7vw,7rem)]">{LISTED.length} ways to end it</h2>
        <p className="max-w-xs text-lg leading-snug text-ash">Chain two or three signs, with four seconds to start each one. One more combo is not on this wall.</p>
      </div>
      <div role="group" aria-label="School" className="mb-4 flex w-fit rounded-full bg-coal p-1 sm:mx-1">
        {TABS.map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)} className={`relative rounded-full px-4 py-2 text-[14px] font-medium sm:px-6 ${tab === t ? 'text-ink' : 'text-ash hover:text-bone'}`}>
            {tab === t && <motion.span layoutId="ult-tab" transition={SPRING} className="absolute inset-0 rounded-full" style={{ background: t === 'ALL' ? '#F4F2EE' : SCHOOLS[t].colors[t === 'VEIL' ? 1 : 0] }} />}
            <span className="relative">{t === 'ALL' ? 'All' : SCHOOLS[t].name.replace('School of the ', '')}</span>
          </button>
        ))}
      </div>
      <ul className="grid grid-flow-dense grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {LISTED.filter((c) => tab === 'ALL' || c.school === tab).map((c) => {
          const on = open === c.id;
          return (
            <li key={c.id} className={`flex flex-col overflow-hidden rounded-[22px] text-ink ${on ? 'sm:col-span-2 sm:row-span-2' : ''}`} style={{ background: plate(c.palette.main) }}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(c.id)} onPointerLeave={() => setHover('')}>
              <button type="button" onClick={() => setOpen(on ? '' : c.id)} aria-expanded={on} className="flex w-full flex-1 flex-col text-left">
                <span className="relative block aspect-video w-full flex-1 overflow-hidden bg-ink">
                  {on || hover === c.id
                    ? <Clip id={c.id} label={`${c.name} being cast`} className="absolute inset-0 h-full w-full object-cover" />
                    : <img src={`/media/${c.id}.jpg`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
                </span>
                <span className="flex w-full items-center justify-between gap-3 p-3 pl-4">
                  <span>
                    <span className={`block font-semibold leading-tight tracking-[-0.03em] ${on ? 'text-3xl' : 'text-xl'}`}>{c.name}</span>
                    {c.style && <span className="text-[14px]">{STYLES[c.style].label}</span>}
                  </span>
                  <span className="flex shrink-0">{c.sequence.map((s, i) => <SignGlyph key={i} id={s} className="h-11 w-12" stroke="#0A0A0C" fill="#ffffff" />)}</span>
                </span>
              </button>
              {on && <div className="px-4 pb-5"><ComboHow id={c.id} /></div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
