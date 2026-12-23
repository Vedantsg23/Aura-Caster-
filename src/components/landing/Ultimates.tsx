import { Fragment, useState } from 'react';
import { COMBOS, POWERS } from '../../data/presets';
import { SignGlyph } from '../ui';
import { Clip } from './Clip';

/** Chains of seals, written as formulas on full-width bands of their own colour. */
export function Ultimates() {
  const [open, setOpen] = useState('u-overdrive');
  return (
    <section id="ultimates" className="bg-ink pt-24 sm:pt-32">
      <div className="mb-12 flex flex-wrap items-end justify-between gap-6 px-4 sm:px-6">
        <h2 className="display text-[clamp(2.8rem,8vw,7.5rem)]">Chain the seals</h2>
        <p className="max-w-xs text-lg leading-snug text-ash">Lock each sign within three seconds of the last and the screen breaks. One more chain is not listed here.</p>
      </div>
      {COMBOS.filter((c) => !c.secret).map((c) => {
        const on = open === c.id;
        return (
          <button key={c.id} type="button" onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(c.id)} onClick={() => setOpen(c.id)} aria-expanded={on}
            className="grid w-full items-center gap-x-8 gap-y-5 px-4 py-6 text-left text-ink sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto_300px]" style={{ background: c.palette.main }}>
            <span className="display text-[clamp(1.9rem,3.7vw,4rem)]">{c.name}</span>
            <span className="flex items-center gap-2">
              {c.sequence.map((id, i) => (
                <Fragment key={i}>
                  {i > 0 && <span className="font-mono text-xl" aria-label="then">→</span>}
                  <span className="grid justify-items-center rounded-2xl bg-ink px-2 pb-2 pt-1 text-bone">
                    <SignGlyph id={id} className="h-16 w-[76px]" stroke="#0A0A0C" fill={c.palette.main} />
                    <span className="readout">{POWERS.find((p) => p.id === id)!.short}</span>
                  </span>
                </Fragment>
              ))}
            </span>
            <span className={`relative block aspect-video overflow-hidden bg-ink max-lg:w-full ${on ? '' : 'max-lg:hidden'}`}>
              {on ? <Clip id={c.id} label={`${c.name} being cast`} className="h-full w-full object-cover" /> : <img src={`/media/${c.id}.jpg`} alt="" loading="lazy" className="h-full w-full object-cover opacity-70" />}
            </span>
          </button>
        );
      })}
    </section>
  );
}
