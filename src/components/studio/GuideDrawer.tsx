/** How to cast, over the webcam. A list of every sign and combo, and one page for each. */
import { motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { combosWith } from '../../data/guide';
import { COMBOS, POWERS, SCHOOLS, STYLES } from '../../data/presets';
import { ComboHow, SignHow, SignPicture } from '../HowTo';
import { Icon, Magnetic, plate, SignGlyph, SPRING } from '../ui';

export interface GuidePage { tab: 'signs' | 'combos'; id: string | null }

interface Props {
  page: GuidePage;
  /** Adds how to slice and aim, which only the quest needs. */
  quest: boolean;
  onPage: (p: GuidePage) => void;
  onPractise: (id: string) => void;
  onClose: () => void;
}

const LISTED = COMBOS.filter((c) => !c.secret);
const nameOf = (id: string) => POWERS.find((p) => p.id === id)!.name;

export function GuideDrawer({ page, quest, onPage, onPractise, onClose }: Props) {
  const { tab, id } = page;
  const list: { id: string }[] = tab === 'signs' ? POWERS : LISTED;
  const at = list.findIndex((x) => x.id === id);
  const item = id ? [...POWERS, ...COMBOS].find((x) => x.id === id) : undefined;
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
  }, [id, tab]);
  const step = (d: number) => onPage({ tab, id: list[(at + d + list.length) % list.length].id });

  return (
    <motion.aside aria-label="How to cast" initial={{ x: 420 }} animate={{ x: 0 }} exit={{ x: 420 }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="glass absolute inset-y-3 right-3 z-20 flex w-[min(390px,calc(100%-24px))] flex-col rounded-[28px] text-bone">
      <div className="flex items-center justify-between p-4 pb-3">
        {item
          ? <button type="button" onClick={() => onPage({ tab, id: null })} className="flex items-center gap-2 rounded-full py-1 pr-3 font-semibold hover:text-dojo"><Icon name="back" />All {tab}</button>
          : <h2 className="display text-3xl">How to cast</h2>}
        <button type="button" onClick={onClose} aria-label="Close guide" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><Icon name="close" /></button>
      </div>

      {!item && (
        <div role="tablist" className="mx-4 flex rounded-full bg-ink p-1">
          {([['signs', `${POWERS.length} signs`], ['combos', `${LISTED.length} combos`]] as const).map(([t, label]) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => onPage({ tab: t, id: null })} className={`relative flex-1 rounded-full py-2 text-sm font-semibold ${tab === t ? 'text-ink' : 'text-ash'}`}>
              {tab === t && <motion.span layoutId="guide-tab" transition={SPRING} className="absolute inset-0 rounded-full bg-dojo" />}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
      )}

      <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto p-4">
        {!item && quest && tab === 'signs' && (
          <div className="mb-3 rounded-2xl bg-bone p-4 text-ink">
            <h3 className="display text-2xl">Slice</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px] leading-snug">
              <li>Pinch your thumb and index finger together. Time slows down.</li>
              <li>Drag a line across what you want to cut.</li>
              <li>Open the pinch. Everything on the line comes apart.</li>
            </ol>
            <p className="mt-3 text-[15px] leading-snug">For the signs below, the ring above your fingers shows where they land. It closes in when it has caught a target. Hold a sign to make it bigger, change your hand to let it go.</p>
            <h3 className="display mt-4 text-2xl">Walk</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] leading-snug">
              <li>Lean toward the camera to walk, lean back to step back. Or use W A S D, with Shift to run.</li>
              <li>Look all the way around: move your hand to the left or right edge of the screen and keep it there, or lean to that side.</li>
              <li>You can also drag the view with the mouse, or hold Q or E. In demo mode, drag with the right button.</li>
              <li>Space jumps. A jump clears Dondaru's shockwave, and a step aside dodges what is thrown.</li>
              <li>If the aim feels off after you move your chair, press C.</li>
            </ul>
          </div>
        )}
        {!item && tab === 'signs' && (
          <ul className="grid grid-cols-3 gap-2">
            {POWERS.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => onPage({ tab, id: p.id })} className="flex w-full flex-col items-center rounded-2xl px-1 pb-2 pt-1 text-center text-[13px] font-semibold leading-tight text-ink transition-transform hover:-translate-y-1" style={{ background: plate(p.palette.main) }}>
                  <SignGlyph id={p.id} className="h-16 w-20" stroke="#0A0A0C" fill="#ffffff" />
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!item && tab === 'combos' && (
          <ul className="flex flex-col gap-1.5">
            {LISTED.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => onPage({ tab, id: c.id })} className="flex w-full items-center justify-between gap-2 rounded-2xl py-1.5 pl-3 pr-2 text-left text-ink transition-transform hover:-translate-x-1" style={{ background: plate(c.palette.main) }}>
                  <span><span className="block font-semibold leading-tight">{c.name}</span><span className="text-[13px]">{c.style && STYLES[c.style].label}</span></span>
                  <span className="flex shrink-0">{c.sequence.map((s, i) => <SignGlyph key={i} id={s} className="h-10 w-11" stroke="#0A0A0C" fill="#ffffff" />)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {item && 'sequence' in item && (
          <>
            <h3 className="display mb-1 text-3xl" style={{ color: plate(item.palette.main) }}>{item.name}</h3>
            <p className="mb-3 text-sm text-ash">{SCHOOLS[item.school].name}, power {item.power}</p>
            <ComboHow id={item.id} onSign={(s) => onPage({ tab: 'signs', id: s })} />
          </>
        )}
        {item && !('sequence' in item) && (
          <>
            <div className="mb-4 rounded-2xl" style={{ background: plate(item.palette.main) }}><SignPicture id={item.id} className="h-44 w-full p-2" /></div>
            <h3 className="display mb-3 text-3xl">{item.name}</h3>
            <SignHow id={item.id} />
            <h4 className="mb-1.5 mt-4 text-[15px] font-semibold">Used in</h4>
            <div className="flex flex-wrap gap-1.5">
              {combosWith(item.id).map((c) => (
                <button key={c.id} type="button" onClick={() => onPage({ tab: 'combos', id: c.id })} title={c.sequence.map(nameOf).join(', then ')} className="rounded-full border border-white/20 px-3 py-1 text-sm hover:border-white">{c.name}</button>
              ))}
            </div>
          </>
        )}
      </div>

      {item && (
        <div className="flex items-center gap-2 border-t border-white/12 p-4">
          <button type="button" onClick={() => step(-1)} aria-label="Previous" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/20 hover:border-white"><Icon name="back" /></button>
          <Magnetic strength={0.12} onClick={() => onPractise(item.id)} className="h-11 flex-1 rounded-full bg-dojo font-semibold text-ink">Practise this</Magnetic>
          <button type="button" onClick={() => step(1)} aria-label="Next" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/20 hover:border-white"><Icon name="arrow" /></button>
        </div>
      )}
    </motion.aside>
  );
}
