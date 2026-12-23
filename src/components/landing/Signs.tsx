import { useRef, useState } from 'react';
import { SCHOOLS, POWERS } from '../../data/presets';
import { SignHow } from '../HowTo';
import { Corners, plate, SignGlyph } from '../ui';
import { Clip } from './Clip';

/** Every sign beside the thing it does. Pointing at a row plays its clip. */
export function Signs() {
  const [id, setId] = useState('eclipse');
  const p = POWERS.find((x) => x.id === id)!;
  const stage = useRef<HTMLDivElement>(null);
  return (
    <section id="signs" className="bg-bone px-4 py-24 text-ink sm:px-6 sm:py-32">
      <h2 className="display mb-10 text-balance text-[clamp(2.8rem,7.4vw,7.5rem)]">Fifteen signs to learn</h2>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-10">
        <div ref={stage} className="z-10 self-start max-lg:sticky max-lg:top-2 lg:sticky lg:top-6">
          <div className="relative text-ink">
            <Corners />
            <Clip id={id} className="aspect-video w-full bg-ink object-cover" label={`${p.name} being cast`} />
          </div>
          <div className="mt-4 flex items-start justify-between gap-6 max-lg:hidden">
            <div className="max-w-lg"><SignHow id={p.id} /></div>
            <p className="readout shrink-0 pt-1.5">{SCHOOLS[p.school].label} // {p.type}{p.power ? ` // ${p.power}` : ''}</p>
          </div>
        </div>
        <ul>
          {POWERS.map((x) => {
            const on = x.id === id;
            return (
              <li key={x.id} className="border-t border-ink/20 last:border-b">
                <button type="button" onPointerEnter={(e) => e.pointerType === 'mouse' && setId(x.id)} onFocus={() => setId(x.id)} onClick={() => setId(x.id)} aria-pressed={on}
                  className="flex w-full items-center gap-4 px-2 py-1.5 text-left transition-colors duration-150" style={{ background: on ? plate(x.palette.main) : undefined }}>
                  <SignGlyph id={x.id} className="h-14 w-16 shrink-0" stroke="#0A0A0C" fill={on ? '#ffffff' : '#F4F2EE'} />
                  <span className="min-w-0">
                    <span className="block text-[clamp(1.25rem,2.2vw,1.9rem)] font-semibold leading-tight tracking-[-0.03em]">{x.name}</span>
                  </span>
                  <span aria-hidden className="ml-auto shrink-0 font-kanji text-lg max-sm:hidden">{x.kanji}</span>
                </button>
                {on && <div className="px-2 pb-5 pt-3 lg:hidden"><SignHow id={x.id} /></div>}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
